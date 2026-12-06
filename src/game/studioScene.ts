import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import type { DeliveryOrder, GameState, SlotType } from '../types/game';
import { getCatalogItem, getStudioLevelInfo } from '../data/catalog';
import { computeSetupMetrics } from './economy';
import { createWoodFloorTexture } from './textures';
import {
  buildAccessoryModel,
  buildCameraModel,
  buildChairModel,
  buildDecorModel,
  buildDeliveryBoxModel,
  buildDeskModel,
  buildGreenScreenModel,
  buildHeadsetModel,
  buildKeyboardModel,
  buildMicModel,
  buildMonitorModel,
  buildMouseModel,
  buildPcAssembly,
  buildPlayerCharacter,
  buildSpeakersModel,
  buildStudioLightsModel,
  buildWallTvModel,
  type DeliveryBoxRig,
  type PcBuildResult,
  type PlayerRig,
} from './models3d';
import { createConfettiSystem3D, type ConfettiPreset } from './confettiSystem';

export interface StudioSceneCallbacks {
  onSelectSlot: (slot: SlotType) => void;
  onUnboxOrder: (orderId: string) => void;
  onNearbyBoxChange: (orderId: string | null) => void;
  onNearDeskChange: (nearDesk: boolean) => void;
  onHoverHintChange: (hint: { labelAr: string; slot?: SlotType; orderId?: string } | null) => void;
}

export interface StudioSceneController {
  syncState: (state: GameState) => void;
  setMode: (mode: 'title' | 'playing' | 'paused') => void;
  setWorkingAtDesk: (working: boolean) => void;
  setJoystickInput: (dx: number, dz: number) => void;
  focusCameraOnPc: (focus: boolean) => void;
  triggerUnboxAnimation: (orderId: string) => void;
  triggerConfetti: (preset?: ConfettiPreset) => void;
  moveToPositionAndAction: (targetX: number, targetZ: number) => void;
  dispose: () => void;
}

// Reusable scratch objects (zero per-frame allocations)
const _vec3 = new THREE.Vector3();
const _targetVec = new THREE.Vector3();
const _mouse = new THREE.Vector2();

function detectSoftwareGl(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return false;
  }
}

export function createStudioScene(
  container: HTMLElement,
  callbacks: StudioSceneCallbacks,
): StudioSceneController {
  const isSoftwareGl = detectSoftwareGl();

  const renderer = new THREE.WebGLRenderer({
    antialias: !isSoftwareGl,
    powerPreference: 'high-performance',
  });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;
  renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
  renderer.shadowMap.enabled = !isSoftwareGl;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);

  container.innerHTML = '';
  container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#090d16');
  scene.fog = new THREE.FogExp2('#090d16', 0.028);

  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  pmrem.dispose();

  const width = container.clientWidth || window.innerWidth;
  const height = container.clientHeight || window.innerHeight;
  const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 60);
  const defaultCamPos = new THREE.Vector3(width / height < 0.75 ? 6.5 : 4.9, width / height < 0.75 ? 8.6 : 6.8, width / height < 0.75 ? 7.6 : 5.6);
  const defaultCamTarget = new THREE.Vector3(0, 0.75, -0.4);
  camera.position.copy(defaultCamPos);

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = !isSoftwareGl;
  controls.dampingFactor = 0.07;
  controls.target.copy(defaultCamTarget);
  controls.minPolarAngle = 0.45;
  controls.maxPolarAngle = 1.18;
  controls.minDistance = 3.2;
  controls.maxDistance = 12.5;
  controls.enablePan = false;

  // --- Lighting Rig ---
  const hemiLight = new THREE.HemisphereLight('#bfd9ff', '#3a2c24', 0.75);
  scene.add(hemiLight);

  const keyLight = new THREE.DirectionalLight('#fff1dc', 1.45);
  keyLight.position.set(5.5, 8.5, 4.5);
  keyLight.castShadow = !isSoftwareGl;
  keyLight.shadow.mapSize.set(1024, 1024);
  keyLight.shadow.camera.left = -6;
  keyLight.shadow.camera.right = 6;
  keyLight.shadow.camera.top = 6;
  keyLight.shadow.camera.bottom = -6;
  keyLight.shadow.camera.near = 1;
  keyLight.shadow.camera.far = 22;
  keyLight.shadow.bias = -0.0005;
  keyLight.shadow.normalBias = 0.02;
  scene.add(keyLight);

  const rgbStripLight = new THREE.PointLight('#38bdf8', 1.2, 7.5, 2);
  rgbStripLight.position.set(0, 1.9, -2.1);
  scene.add(rgbStripLight);

  const deskAccentLight = new THREE.PointLight('#f59e0b', 0.65, 5.5, 2);
  deskAccentLight.position.set(-0.8, 1.7, -1.2);
  scene.add(deskAccentLight);

  // --- Groups ---
  const roomGroup = new THREE.Group();
  const deskGroup = new THREE.Group();
  const slotsRoot = new THREE.Group();
  const boxesRoot = new THREE.Group();
  const confetti = createConfettiSystem3D(180);
  scene.add(roomGroup, deskGroup, slotsRoot, boxesRoot, confetti.mesh);

  const maxAniso = renderer.capabilities.getMaxAnisotropy();
  const woodTex = createWoodFloorTexture(maxAniso);

  let windowSkyMat: THREE.MeshBasicMaterial | null = null;
  let rgbStripMeshMat: THREE.MeshStandardMaterial | null = null;
  let currentStudioLevel = 0;

  // --- Build Studio Room based on level ---
  function rebuildRoom(studioLevel: 1 | 2 | 3) {
    if (currentStudioLevel === studioLevel) return;
    currentStudioLevel = studioLevel;
    roomGroup.clear();
    deskGroup.clear();

    const info = getStudioLevelInfo(studioLevel);
    const rw = info.roomWidth;
    const rd = info.roomDepth;
    const wallH = 3.4;

    // Floor
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(rw, rd),
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: woodTex.map,
        bumpMap: woodTex.bumpMap,
        bumpScale: 0.015,
        roughness: 0.72,
        metalness: 0.05,
      }),
    );
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    roomGroup.add(floor);

    // Center rug under desk/chair (Y offset 0.02 to prevent Z-fighting)
    const rug = new THREE.Mesh(
      new THREE.BoxGeometry(3.4, 0.02, 2.3),
      new THREE.MeshStandardMaterial({
        color: studioLevel === 1 ? '#334155' : studioLevel === 2 ? '#1e293b' : '#18181b',
        roughness: 0.92,
      }),
    );
    rug.position.set(0, 0.012, -0.75);
    rug.receiveShadow = true;
    roomGroup.add(rug);

    const wallColor = studioLevel === 1 ? '#1e293b' : studioLevel === 2 ? '#111827' : '#0f172a';
    const wallMat = new THREE.MeshStandardMaterial({ color: wallColor, roughness: 0.85 });

    // Back wall
    const backWall = new THREE.Mesh(new THREE.BoxGeometry(rw, wallH, 0.16), wallMat);
    backWall.position.set(0, wallH / 2, -rd / 2 - 0.08);
    backWall.receiveShadow = true;
    roomGroup.add(backWall);

    // Left wall (with window opening visual)
    const leftWall = new THREE.Mesh(new THREE.BoxGeometry(0.16, wallH, rd), wallMat);
    leftWall.position.set(-rw / 2 - 0.08, wallH / 2, 0);
    leftWall.receiveShadow = true;
    roomGroup.add(leftWall);

    // Window frame & Day/Night Sky Pane on left wall
    const winFrame = new THREE.Mesh(
      new THREE.BoxGeometry(0.08, 1.45, 1.85),
      new THREE.MeshStandardMaterial({ color: '#09090b', roughness: 0.5, metalness: 0.3 }),
    );
    winFrame.position.set(-rw / 2 + 0.02, 1.85, -0.4);
    roomGroup.add(winFrame);

    windowSkyMat = new THREE.MeshBasicMaterial({ color: '#7dd3fc' });
    const winGlass = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 1.3), windowSkyMat);
    winGlass.rotation.y = Math.PI / 2;
    winGlass.position.set(-rw / 2 + 0.07, 1.85, -0.4);
    roomGroup.add(winGlass);

    // Right cutaway wall (lower height on front half so camera sees clearly)
    const rightWall = new THREE.Mesh(new THREE.BoxGeometry(0.16, wallH, rd * 0.55), wallMat);
    rightWall.position.set(rw / 2 + 0.08, wallH / 2, -rd * 0.22);
    rightWall.receiveShadow = true;
    roomGroup.add(rightWall);

    // Studio Door (right-front area where delivery boxes arrive)
    const doorFrame = new THREE.Mesh(
      new THREE.BoxGeometry(0.12, 2.25, 1.15),
      new THREE.MeshStandardMaterial({ color: '#475569', roughness: 0.6 }),
    );
    doorFrame.position.set(rw / 2 - 0.02, 1.125, rd * 0.28);
    const doorPanel = new THREE.Mesh(
      new THREE.BoxGeometry(0.08, 2.15, 0.98),
      new THREE.MeshStandardMaterial({ color: '#78350f', roughness: 0.7 }),
    );
    doorPanel.position.set(rw / 2 - 0.04, 1.075, rd * 0.28);
    const handle = new THREE.Mesh(
      new THREE.SphereGeometry(0.04, 8, 8),
      new THREE.MeshStandardMaterial({ color: '#fbbf24', metalness: 0.8, roughness: 0.2 }),
    );
    handle.position.set(rw / 2 - 0.1, 1.05, rd * 0.28 - 0.36);
    roomGroup.add(doorFrame, doorPanel, handle);

    // RGB LED Light Strip along back wall
    rgbStripMeshMat = new THREE.MeshStandardMaterial({
      color: '#38bdf8',
      emissive: new THREE.Color('#38bdf8'),
      emissiveIntensity: 1.5,
      roughness: 0.2,
    });
    const rgbStrip = new THREE.Mesh(new THREE.BoxGeometry(rw * 0.72, 0.04, 0.04), rgbStripMeshMat);
    rgbStrip.position.set(0, 2.65, -rd / 2 + 0.03);
    roomGroup.add(rgbStrip);

    // Wall shelf on back-left
    const shelf = new THREE.Mesh(
      new THREE.BoxGeometry(1.4, 0.05, 0.34),
      new THREE.MeshStandardMaterial({ color: '#78350f', roughness: 0.65 }),
    );
    shelf.position.set(-rw * 0.27, 1.45, -rd / 2 + 0.18);
    shelf.castShadow = true;
    roomGroup.add(shelf);

    // Backdrop / Green screen for Level 2+
    if (studioLevel >= 2) {
      const greenScreenStand = new THREE.Mesh(
        new THREE.BoxGeometry(2.1, 2.3, 0.04),
        new THREE.MeshStandardMaterial({ color: '#16a34a', roughness: 0.85 }),
      );
      greenScreenStand.position.set(-rw * 0.32, 1.15, 1.45);
      greenScreenStand.rotation.y = Math.PI / 3;
      greenScreenStand.castShadow = true;
      roomGroup.add(greenScreenStand);

      // Acoustic foam panels on back wall
      const foamMat = new THREE.MeshStandardMaterial({ color: '#09090b', roughness: 0.95 });
      for (let i = 0; i < 6; i++) {
        const panel = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.42, 0.04), foamMat);
        panel.position.set(1.5 + (i % 3) * 0.48, 1.5 + Math.floor(i / 3) * 0.48, -rd / 2 + 0.03);
        roomGroup.add(panel);
      }
    }

    // Level 3: Second Editing Desk on the left/front-left!
    if (info.hasSecondDesk) {
      const secondDesk = buildDeskModel(undefined, studioLevel);
      secondDesk.scale.set(0.66, 1, 0.82);
      secondDesk.position.set(-3.35, 0, 0.65);
      secondDesk.rotation.y = Math.PI / 2;
      deskGroup.add(secondDesk);

      // Decorative secondary editing monitor on second desk
      const secMon = buildMonitorModel(getCatalogItem('mon_27_2k'), true, 88);
      secMon.position.set(-3.45, 0.77, 0.65);
      secMon.rotation.y = Math.PI / 2;
      deskGroup.add(secMon);
    }
  }

  // --- Player Character ---
  const playerRig: PlayerRig = buildPlayerCharacter();
  playerRig.root.position.set(-1.35, 0, 0.95);
  scene.add(playerRig.root);

  // Soft contact shadow disc under player
  const contactShadow = new THREE.Mesh(
    new THREE.CircleGeometry(0.32, 18),
    new THREE.MeshBasicMaterial({ color: '#000000', transparent: true, opacity: 0.38, depthWrite: false }),
  );
  contactShadow.rotation.x = -Math.PI / 2;
  contactShadow.position.set(-1.35, 0.02, 0.95);
  scene.add(contactShadow);

  // --- Slot Management ---
  const slotGroups = new Map<SlotType, THREE.Group>();
  const swapPopTimers = new Map<SlotType, number>();
  let pcBuild: PcBuildResult | null = null;
  let lastEquippedSignature = '';
  let lastSidePanelOpen = false;
  let lastWorking = false;

  function syncDeskSlots(state: GameState) {
    const info = getStudioLevelInfo(state.studioLevel);
    const rd = info.roomDepth;
    const metrics = computeSetupMetrics(state.equipped, state.brokenSlots, state.studioLevel);
    const sig = JSON.stringify(state.equipped) + '|' + state.studioLevel + '|' + state.subscribers;

    if (sig === lastEquippedSignature && lastSidePanelOpen === state.pcSidePanelOpen && lastWorking === isWorkingAtDesk) {
      return;
    }

    // Detect which slots changed for pop animation
    const changedSlots = new Set<SlotType>();
    if (lastEquippedSignature) {
      const prevEquipped = JSON.parse(lastEquippedSignature.split('|')[0]) as Record<SlotType, string>;
      (Object.keys(state.equipped) as SlotType[]).forEach((slot) => {
        if (prevEquipped[slot] !== state.equipped[slot]) {
          changedSlots.add(slot);
          swapPopTimers.set(slot, 1.0);
        }
      });
    }

    lastEquippedSignature = sig;
    lastSidePanelOpen = state.pcSidePanelOpen;
    lastWorking = isWorkingAtDesk;

    slotsRoot.clear();
    slotGroups.clear();

    const addSlotGroup = (slot: SlotType, obj: THREE.Group, x: number, y: number, z: number, rotY = 0) => {
      obj.position.set(x, y, z);
      obj.rotation.y = rotY;
      slotsRoot.add(obj);
      slotGroups.set(slot, obj);
    };

    // 0. Main Desk
    const mainDesk = buildDeskModel(getCatalogItem(state.equipped.desk), state.studioLevel);
    addSlotGroup('desk', mainDesk, 0, 0, -1.35);

    // 1. PC Assembly (Case + Motherboard + CPU + RAM + GPU + Storage + PSU/Cooling)
    pcBuild = buildPcAssembly(state.equipped, state.pcSidePanelOpen, isSoftwareGl);
    addSlotGroup('case', pcBuild.group, 0.88, 0.77, -1.35, 0.14);

    // 2. Monitor
    const monItem = getCatalogItem(state.equipped.monitor);
    const monGroup = buildMonitorModel(monItem, isWorkingAtDesk, metrics.videoQualityScore);
    addSlotGroup('monitor', monGroup, -0.05, 0.77, -1.56);

    // 3. Wall TV
    const tvItem = getCatalogItem(state.equipped.tv);
    if (tvItem) {
      const tvGroup = buildWallTvModel(tvItem, state.subscribers, state.totalViews);
      addSlotGroup('tv', tvGroup, 0, 2.02, -rd / 2 + 0.06);
    }

    // 4. Mousepad + Keyboard + Mouse
    const padGroup = buildAccessoryModel(getCatalogItem(state.equipped.mousepad), 'mousepad');
    addSlotGroup('mousepad', padGroup, 0.05, 0.77, -1.11);

    const kbGroup = buildKeyboardModel(getCatalogItem(state.equipped.keyboard));
    addSlotGroup('keyboard', kbGroup, -0.06, 0.776, -1.11);

    const mouseGroup = buildMouseModel(getCatalogItem(state.equipped.mouse));
    addSlotGroup('mouse', mouseGroup, 0.3, 0.776, -1.11);

    // 6. Mic
    const micGroup = buildMicModel(getCatalogItem(state.equipped.mic));
    addSlotGroup('mic', micGroup, -0.52, 0.77, -1.24, 0.28);

    // 7. Camera
    const camItem = getCatalogItem(state.equipped.camera);
    const camGroup = buildCameraModel(camItem);
    const isTripodCam = camItem?.visual.variant === 'mirrorless' || camItem?.visual.variant === 'cinema_rig';
    if (isTripodCam) {
      addSlotGroup('camera', camGroup, 0.36, 0.77, -1.52, -0.15);
    } else {
      addSlotGroup('camera', camGroup, -0.05, 1.21, -1.57);
    }

    // 8. Headset
    const headGroup = buildHeadsetModel(getCatalogItem(state.equipped.headset));
    addSlotGroup('headset', headGroup, -0.92, 0.77, -1.12, 0.3);

    // 9. Speakers
    const spkGroup = buildSpeakersModel(getCatalogItem(state.equipped.speakers));
    addSlotGroup('speakers', spkGroup, -0.05, 0.77, -1.52);

    // 10. Studio Lights
    const lightsItem = getCatalogItem(state.equipped.lights);
    const lightGroup = buildStudioLightsModel(lightsItem);
    addSlotGroup('lights', lightGroup, -0.78, 0.77, -1.56, 0.45);
    if (lightsItem?.visual.variant === 'dual_keylight') {
      const lightRight = buildStudioLightsModel(lightsItem);
      lightRight.position.set(0.62, 0.77, -1.58);
      lightRight.rotation.y = -0.45;
      slotsRoot.add(lightRight);
    }

    // 11. Chair
    const chairGroup = buildChairModel(getCatalogItem(state.equipped.chair));
    addSlotGroup('chair', chairGroup, -0.05, 0.01, -0.52);

    // 12. Decor
    const decorItem = getCatalogItem(state.equipped.decor);
    if (decorItem) {
      const decorGroup = buildDecorModel(decorItem);
      if (decorItem.visual.variant === 'plant') {
        addSlotGroup('decor', decorGroup, -info.roomWidth * 0.27, 1.48, -rd / 2 + 0.18);
      } else {
        addSlotGroup('decor', decorGroup, -info.roomWidth * 0.27, 2.05, -rd / 2 + 0.06);
      }
    }

    // 13. Green Screen & Pro Creator Accessories
    const gsItem = getCatalogItem(state.equipped.greenscreen);
    if (gsItem) {
      addSlotGroup('greenscreen', buildGreenScreenModel(gsItem), -1.6, 0.01, -1.85, 0.45);
    }

    const sdItem = getCatalogItem(state.equipped.stream_deck);
    if (sdItem) {
      addSlotGroup('stream_deck', buildAccessoryModel(sdItem, 'stream_deck'), -0.4, 0.77, -1.03);
    }

    const tabItem = getCatalogItem(state.equipped.drawing_tablet);
    if (tabItem) {
      addSlotGroup('drawing_tablet', buildAccessoryModel(tabItem, 'drawing_tablet'), -0.74, 0.77, -1.06, 0.12);
    }

    const capItem = getCatalogItem(state.equipped.capture_card);
    if (capItem) {
      addSlotGroup('capture_card', buildAccessoryModel(capItem, 'capture_card'), 0.62, 0.77, -1.24);
    }

    const tpItem = getCatalogItem(state.equipped.teleprompter);
    if (tpItem) {
      addSlotGroup('teleprompter', buildAccessoryModel(tpItem, 'teleprompter'), 0.36, 0.77, -1.39, -0.15);
    }

    const upsItem = getCatalogItem(state.equipped.ups);
    if (upsItem) {
      addSlotGroup('ups', buildAccessoryModel(upsItem, 'ups'), 1.06, 0.01, -1.16);
    }

    const routerItem = getCatalogItem(state.equipped.router);
    if (routerItem) {
      addSlotGroup('router', buildAccessoryModel(routerItem, 'router'), -info.roomWidth * 0.27 + 0.36, 1.48, -rd / 2 + 0.18);
    }
  }

  // --- Delivery Boxes ---
  const boxRigs = new Map<string, { rig: DeliveryBoxRig; order: DeliveryOrder; unboxTimer: number; spawnScale: number }>();

  function syncDeliveryBoxes(orders: DeliveryOrder[]) {
    const delivered = orders.filter((o) => o.status === 'delivered');
    const deliveredIds = new Set(delivered.map((o) => o.id));

    // Remove boxes no longer delivered (unless actively animating unboxing)
    for (const [id, entry] of boxRigs.entries()) {
      if (!deliveredIds.has(id) && entry.unboxTimer <= 0) {
        boxesRoot.remove(entry.rig.root);
        boxRigs.delete(id);
      }
    }

    // Add newly delivered boxes
    const info = getStudioLevelInfo((currentStudioLevel || 1) as 1 | 2 | 3);
    delivered.forEach((order, idx) => {
      if (!boxRigs.has(order.id)) {
        const rig = buildDeliveryBoxModel(order.id, maxAniso);
        const bx = Math.min(info.roomWidth / 2 - 0.75, 1.85 + (idx % 2) * 0.7);
        const bz = Math.min(info.roomDepth / 2 - 0.75, 1.25 + Math.floor(idx / 2) * 0.7);
        rig.root.position.set(bx, 0, bz);
        boxesRoot.add(rig.root);
        boxRigs.set(order.id, { rig, order, unboxTimer: 0, spawnScale: 0.1 });
      }
    });
  }

  // --- Input & Movement ---
  const keysPressed = new Set<string>();
  let joyX = 0;
  let joyZ = 0;
  let isWorkingAtDesk = false;
  let sceneMode: 'title' | 'playing' | 'paused' = 'title';
  let currentState: GameState | null = null;
  let pcFocusMode = false;
  let lastNearbyBoxId: string | null = null;
  let lastNearDesk = false;
  let moveTarget: { x: number; z: number } | null = null;

  const onKeyDown = (e: KeyboardEvent) => {
    if (
      document.activeElement &&
      (document.activeElement.tagName === 'INPUT' || document.activeElement.tagName === 'TEXTAREA')
    ) {
      return;
    }
    keysPressed.add(e.code);
    if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) {
      moveTarget = null;
      if (isWorkingAtDesk) {
        isWorkingAtDesk = false;
      }
    }
  };
  const onKeyUp = (e: KeyboardEvent) => {
    keysPressed.delete(e.code);
  };
  const onBlur = () => {
    keysPressed.clear();
  };

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', onBlur);

  // --- Raycasting (click & hover on desk items and delivery boxes) ---
  const raycaster = new THREE.Raycaster();
  let pointerDownPos = { x: 0, y: 0 };

  const onPointerDown = (e: PointerEvent) => {
    pointerDownPos = { x: e.clientX, y: e.clientY };
  };

  const onPointerUp = (e: PointerEvent) => {
    const dist = Math.hypot(e.clientX - pointerDownPos.x, e.clientY - pointerDownPos.y);
    if (dist > 8 || sceneMode !== 'playing') return;

    const rect = renderer.domElement.getBoundingClientRect();
    _mouse.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    _mouse.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

    raycaster.setFromCamera(_mouse, camera);
    const targets: THREE.Object3D[] = [boxesRoot, slotsRoot];
    const hits = raycaster.intersectObjects(targets, true);
    if (hits.length > 0) {
      const hitObj = hits[0].object;
      if (hitObj.userData.orderId) {
        callbacks.onUnboxOrder(String(hitObj.userData.orderId));
        return;
      }
      if (hitObj.userData.slotType) {
        callbacks.onSelectSlot(hitObj.userData.slotType as SlotType);
        return;
      }
    }
  };

  let lastHoverCheck = 0;
  const onPointerMove = (e: PointerEvent) => {
    if (sceneMode !== 'playing') return;
    const now = performance.now();
    if (now - lastHoverCheck < 70) return;
    lastHoverCheck = now;

    const rect = renderer.domElement.getBoundingClientRect();
    _mouse.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    _mouse.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(_mouse, camera);

    const hits = raycaster.intersectObjects([boxesRoot, slotsRoot], true);
    if (hits.length > 0) {
      const obj = hits[0].object;
      if (obj.userData.orderId) {
        renderer.domElement.style.cursor = 'pointer';
        callbacks.onHoverHintChange({ labelAr: 'طرد جاهز للفتح', orderId: String(obj.userData.orderId) });
        return;
      }
      if (obj.userData.slotType) {
        renderer.domElement.style.cursor = 'pointer';
        callbacks.onHoverHintChange({ labelAr: obj.userData.slotType, slot: obj.userData.slotType as SlotType });
        return;
      }
    }
    renderer.domElement.style.cursor = 'grab';
    callbacks.onHoverHintChange(null);
  };

  renderer.domElement.addEventListener('pointerdown', onPointerDown);
  renderer.domElement.addEventListener('pointerup', onPointerUp);
  renderer.domElement.addEventListener('pointermove', onPointerMove);

  const onResize = () => {
    const w = container.clientWidth || window.innerWidth;
    const h = container.clientHeight || window.innerHeight;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h);
  };
  window.addEventListener('resize', onResize);

  // --- Animation Loop with Software-WebGL Pacing ---
  let frameId = 0;
  let disposed = false;
  let lastTime = performance.now();
  let elapsed = 0;
  let walkPhase = 0;

  function afterDraw(cb: () => void) {
    if (disposed) return;
    const gl = renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync?.(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (disposed) return;
      const status = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
      if (status === gl.UNSIGNALED) {
        frameId = window.setTimeout(poll, 6);
      } else {
        if (sync) gl.deleteSync(sync);
        frameId = window.setTimeout(cb, 80);
      }
    };
    frameId = window.setTimeout(poll, 6);
  }

  function updateDayNightLighting(timeOfDay: number) {
    // 0.25 morning, 0.5 noon, 0.75 evening, 0.95 night
    const daylight = Math.max(0, Math.sin(timeOfDay * Math.PI));
    keyLight.intensity = 0.45 + daylight * 1.15;
    hemiLight.intensity = 0.4 + daylight * 0.45;
    if (windowSkyMat) {
      if (daylight > 0.6) windowSkyMat.color.set('#7dd3fc');
      else if (daylight > 0.25) windowSkyMat.color.set('#fdba74');
      else windowSkyMat.color.set('#1e1b4b');
    }
    const hue = (elapsed * 0.08) % 1;
    rgbStripLight.color.setHSL(hue, 0.85, 0.58);
    if (rgbStripMeshMat) {
      rgbStripMeshMat.color.setHSL(hue, 0.85, 0.58);
      rgbStripMeshMat.emissive.setHSL(hue, 0.85, 0.52);
    }
  }

  function tick() {
    if (disposed) return;
    const now = performance.now();
    const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
    lastTime = now;
    elapsed += dt;

    // Spin PC case fans
    if (pcBuild) {
      for (const fan of pcBuild.fans) {
        fan.rotation.z += dt * 11;
      }
    }

    // Animate swap-in pop scaling
    for (const [slot, t] of swapPopTimers.entries()) {
      const grp = slotGroups.get(slot);
      if (grp) {
        const nextT = Math.max(0, t - dt * 3.5);
        const bounce = 1 + Math.sin(nextT * Math.PI) * 0.22;
        grp.scale.setScalar(bounce);
        if (nextT <= 0) {
          grp.scale.setScalar(1);
          swapPopTimers.delete(slot);
        } else {
          swapPopTimers.set(slot, nextT);
        }
      }
    }

    // Animate delivery boxes (spawn bounce + unboxing lid)
    for (const [id, entry] of boxRigs.entries()) {
      if (entry.spawnScale < 1) {
        entry.spawnScale = THREE.MathUtils.damp(entry.spawnScale, 1, 10, dt);
        entry.rig.root.scale.setScalar(entry.spawnScale);
      }
      if (entry.unboxTimer > 0) {
        entry.unboxTimer -= dt;
        const progress = 1 - Math.max(0, entry.unboxTimer) / 0.55;
        entry.rig.leftFlap.rotation.z = progress * 2.1;
        entry.rig.rightFlap.rotation.z = -progress * 2.1;
        entry.rig.root.position.y = Math.sin(progress * Math.PI) * 0.25;
        entry.rig.root.scale.setScalar(1 - progress * 0.45);
        if (entry.unboxTimer <= 0) {
          boxesRoot.remove(entry.rig.root);
          boxRigs.delete(id);
        }
      }
    }

    // Step 3D celebration confetti particles
    confetti.update(dt);

    // Day/night & RGB ambience
    const timeOfDay = currentState ? (currentState.timeOfDay + elapsed * 0.004) % 1 : 0.35;
    updateDayNightLighting(timeOfDay);

    // Player movement / sitting
    if (sceneMode === 'playing') {
      const info = getStudioLevelInfo(currentState?.studioLevel ?? 1);
      const halfW = info.roomWidth / 2 - 0.55;
      const halfD = info.roomDepth / 2 - 0.55;

      if (isWorkingAtDesk) {
        // Move to chair smoothly & sit
        playerRig.root.position.x = THREE.MathUtils.damp(playerRig.root.position.x, -0.05, 8, dt);
        playerRig.root.position.z = THREE.MathUtils.damp(playerRig.root.position.z, -0.55, 8, dt);
        playerRig.root.position.y = THREE.MathUtils.damp(playerRig.root.position.y, -0.14, 8, dt);
        playerRig.root.rotation.y = Math.PI; // Face desk (-Z)
        // Sitting leg bend + typing arms
        playerRig.leftLeg.rotation.x = -1.25;
        playerRig.rightLeg.rotation.x = -1.25;
        playerRig.leftArm.rotation.x = -0.95 + Math.sin(elapsed * 14) * 0.1;
        playerRig.rightArm.rotation.x = -0.95 + Math.cos(elapsed * 14) * 0.1;
        playerRig.head.rotation.x = 0.1;
      } else {
        playerRig.root.position.y = THREE.MathUtils.damp(playerRig.root.position.y, 0, 10, dt);

        let vx = joyX;
        let vz = joyZ;
        if (keysPressed.has('KeyA') || keysPressed.has('ArrowLeft')) vx -= 1;
        if (keysPressed.has('KeyD') || keysPressed.has('ArrowRight')) vx += 1;
        if (keysPressed.has('KeyW') || keysPressed.has('ArrowUp')) vz -= 1;
        if (keysPressed.has('KeyS') || keysPressed.has('ArrowDown')) vz += 1;

        if (moveTarget && vx === 0 && vz === 0) {
          const dx = moveTarget.x - playerRig.root.position.x;
          const dz = moveTarget.z - playerRig.root.position.z;
          const dist = Math.hypot(dx, dz);
          if (dist > 0.18) {
            vx = dx / dist;
            vz = dz / dist;
          } else {
            moveTarget = null;
          }
        }

        const mag = Math.hypot(vx, vz);
        if (mag > 0.05) {
          const nx = vx / Math.max(1, mag);
          const nz = vz / Math.max(1, mag);
          const speed = 2.75;
          let nextX = THREE.MathUtils.clamp(playerRig.root.position.x + nx * speed * dt, -halfW, halfW);
          let nextZ = THREE.MathUtils.clamp(playerRig.root.position.z + nz * speed * dt, -halfD, halfD);

          // Prevent walking straight through main desk hitbox
          if (nextX > -1.45 && nextX < 1.45 && nextZ < -0.65 && nextZ > -2.0) {
            if (Math.abs(playerRig.root.position.z - -0.65) < 0.25) {
              nextZ = -0.65;
            } else {
              nextX = playerRig.root.position.x;
            }
          }

          playerRig.root.position.x = nextX;
          playerRig.root.position.z = nextZ;
          const targetAngle = Math.atan2(nx, nz);
          playerRig.root.rotation.y = targetAngle;

          walkPhase += dt * 11;
          playerRig.leftLeg.rotation.x = Math.sin(walkPhase) * 0.55;
          playerRig.rightLeg.rotation.x = -Math.sin(walkPhase) * 0.55;
          playerRig.leftArm.rotation.x = -Math.sin(walkPhase) * 0.45;
          playerRig.rightArm.rotation.x = Math.sin(walkPhase) * 0.45;
          playerRig.head.rotation.x = 0;
        } else {
          playerRig.leftLeg.rotation.x = THREE.MathUtils.damp(playerRig.leftLeg.rotation.x, 0, 10, dt);
          playerRig.rightLeg.rotation.x = THREE.MathUtils.damp(playerRig.rightLeg.rotation.x, 0, 10, dt);
          playerRig.leftArm.rotation.x = THREE.MathUtils.damp(playerRig.leftArm.rotation.x, 0, 10, dt);
          playerRig.rightArm.rotation.x = THREE.MathUtils.damp(playerRig.rightArm.rotation.x, 0, 10, dt);
        }
      }

      contactShadow.position.set(playerRig.root.position.x, 0.02, playerRig.root.position.z);

      // Proximity checks for delivery box & desk
      let nearestBox: string | null = null;
      let minBoxDist = 1.45;
      for (const [id, entry] of boxRigs.entries()) {
        if (entry.unboxTimer > 0) continue;
        const d = Math.hypot(
          playerRig.root.position.x - entry.rig.root.position.x,
          playerRig.root.position.z - entry.rig.root.position.z,
        );
        if (d < minBoxDist) {
          minBoxDist = d;
          nearestBox = id;
        }
      }
      if (nearestBox !== lastNearbyBoxId) {
        lastNearbyBoxId = nearestBox;
        callbacks.onNearbyBoxChange(nearestBox);
      }

      const distToDesk = Math.hypot(playerRig.root.position.x - 0, playerRig.root.position.z - -0.65);
      const nearDesk = distToDesk < 1.35;
      if (nearDesk !== lastNearDesk) {
        lastNearDesk = nearDesk;
        callbacks.onNearDeskChange(nearDesk);
      }
    }

    // Camera choreography
    if (sceneMode === 'title') {
      _vec3.set(
        Math.sin(elapsed * 0.25) * 1.2 + defaultCamPos.x,
        defaultCamPos.y,
        Math.cos(elapsed * 0.25) * 0.8 + defaultCamPos.z,
      );
      camera.position.lerp(_vec3, 0.04);
      camera.lookAt(defaultCamTarget);
    } else if (pcFocusMode) {
      _vec3.set(2.05, 1.48, -0.42);
      _targetVec.set(0.88, 1.0, -1.35);
      camera.position.lerp(_vec3, 1 - Math.exp(-9 * dt));
      controls.target.lerp(_targetVec, 1 - Math.exp(-9 * dt));
      controls.update();
    } else {
      controls.target.lerp(defaultCamTarget, 1 - Math.exp(-5 * dt));
      controls.update();
    }

    renderer.render(scene, camera);

    if (isSoftwareGl) {
      afterDraw(tick);
    } else {
      frameId = requestAnimationFrame(tick);
    }
  }

  // Pre-warm shaders on GPU devices
  if (!isSoftwareGl) {
    renderer.compile(scene, camera);
  }
  tick();

  return {
    syncState(state: GameState) {
      currentState = state;
      rebuildRoom(state.studioLevel);
      syncDeskSlots(state);
      syncDeliveryBoxes(state.orders);
    },
    setMode(mode: 'title' | 'playing' | 'paused') {
      sceneMode = mode;
      if (mode === 'playing') {
        controls.enabled = true;
        camera.position.copy(defaultCamPos);
        controls.target.copy(defaultCamTarget);
        controls.update();
      } else {
        controls.enabled = false;
      }
    },
    setWorkingAtDesk(working: boolean) {
      isWorkingAtDesk = working;
      if (currentState) syncDeskSlots(currentState);
    },
    setJoystickInput(dx: number, dz: number) {
      joyX = dx;
      joyZ = dz;
      if (Math.abs(dx) > 0.1 || Math.abs(dz) > 0.1) {
        isWorkingAtDesk = false;
        moveTarget = null;
      }
    },
    focusCameraOnPc(focus: boolean) {
      pcFocusMode = focus;
      controls.minDistance = focus ? 1.15 : 3.2;
      if (focus) {
        camera.position.set(2.05, 1.48, -0.42);
        controls.target.set(0.88, 1.0, -1.35);
        controls.update();
      } else {
        camera.position.copy(defaultCamPos);
        controls.target.copy(defaultCamTarget);
        controls.update();
      }
    },
    triggerUnboxAnimation(orderId: string) {
      const entry = boxRigs.get(orderId);
      if (entry) {
        entry.unboxTimer = 0.55;
      }
    },
    triggerConfetti(preset: ConfettiPreset = 'upload') {
      confetti.trigger(preset);
    },
    moveToPositionAndAction(targetX: number, targetZ: number) {
      isWorkingAtDesk = false;
      moveTarget = { x: targetX, z: targetZ };
    },
    dispose() {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
      window.removeEventListener('resize', onResize);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      confetti.dispose();
      controls.dispose();
      renderer.dispose();
    },
  };
}
