import * as THREE from 'three';
import type { CatalogItem, EquippedSetup, SlotType } from '../types/game';
import { getCatalogItem } from '../data/catalog';
import {
  createBoxTexture,
  createMonitorScreenTexture,
  createPlaqueTexture,
  createTvDashboardTexture,
} from './textures';

function mat(
  color: string | number,
  roughness = 0.55,
  metalness = 0.15,
  emissive?: string | number,
  emissiveIntensity = 0,
): THREE.MeshStandardMaterial {
  const params: THREE.MeshStandardMaterialParameters = {
    color,
    roughness,
    metalness,
  };
  if (emissive !== undefined) {
    params.emissive = new THREE.Color(emissive);
    params.emissiveIntensity = emissiveIntensity;
  }
  return new THREE.MeshStandardMaterial(params);
}

function tagSlot(group: THREE.Object3D, slot: string): void {
  group.traverse((child) => {
    child.userData.slotType = slot;
    if ((child as THREE.Mesh).isMesh) {
      child.castShadow = true;
      child.receiveShadow = true;
    }
  });
}

export interface PcBuildResult {
  group: THREE.Group;
  sidePanel: THREE.Object3D;
  fans: THREE.Object3D[];
}

export function buildPcAssembly(
  equipped: EquippedSetup,
  sidePanelOpen: boolean,
  isSoftwareGl: boolean,
): PcBuildResult {
  const caseItem = getCatalogItem(equipped.case);
  const moboItem = getCatalogItem(equipped.motherboard);
  const cpuItem = getCatalogItem(equipped.cpu);
  const ramItem = getCatalogItem(equipped.ram);
  const gpuItem = getCatalogItem(equipped.gpu);
  const storageItem = getCatalogItem(equipped.storage);
  const psuItem = getCatalogItem(equipped.psu_cooling);

  const primary = caseItem?.visual.primaryColor ?? '#1e293b';
  const accent = caseItem?.visual.accentColor ?? '#38bdf8';
  const scale = caseItem?.visual.sizeScale ?? 1.0;
  const hasGlass = caseItem?.visual.glassPanel ?? true;
  const hasRgb = caseItem?.visual.hasRgb ?? false;
  const variant = caseItem?.visual.variant ?? 'glass_tower';

  const group = new THREE.Group();
  const fans: THREE.Object3D[] = [];

  const isCube = variant.includes('cube');
  const isOpenBench = variant.includes('openbench');
  const w = (isCube ? 0.34 : 0.24) * scale;
  const h = (isCube ? 0.38 : 0.48) * scale;
  const d = 0.46 * scale;

  const shellMat = mat(primary, 0.42, 0.35);
  const darkInnerMat = mat('#0f172a', 0.72, 0.2);

  // 1. Base feet (4 feet)
  const footGeo = new THREE.CylinderGeometry(0.018, 0.02, 0.02, 10);
  const footMat = mat('#09090b', 0.85, 0.1);
  [
    [-w * 0.36, 0.01, -d * 0.38],
    [w * 0.36, 0.01, -d * 0.38],
    [-w * 0.36, 0.01, d * 0.38],
    [w * 0.36, 0.01, d * 0.38],
  ].forEach(([fx, fy, fz]) => {
    const foot = new THREE.Mesh(footGeo, footMat);
    foot.position.set(fx, fy, fz);
    group.add(foot);
  });

  // 2. Chassis frame (bottom, top, back, and -X inner wall so +X faces the camera!)
  const bottom = new THREE.Mesh(new THREE.BoxGeometry(w, 0.02, d), shellMat);
  bottom.position.set(0, 0.03, 0);
  group.add(bottom);

  const top = new THREE.Mesh(
    new THREE.BoxGeometry(w, isOpenBench ? 0.01 : 0.022, d),
    isOpenBench ? darkInnerMat : shellMat,
  );
  top.position.set(0, h + 0.02, 0);
  if (!isOpenBench) group.add(top);

  const back = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.018), shellMat);
  back.position.set(0, h / 2 + 0.02, -d / 2 + 0.009);
  if (!isOpenBench) group.add(back);

  // Inner solid wall on -X side (away from camera), leaving +X openable toward viewer!
  const leftInnerPanel = new THREE.Mesh(new THREE.BoxGeometry(0.016, h, d), shellMat);
  leftInnerPanel.position.set(-w / 2 + 0.008, h / 2 + 0.02, 0);
  group.add(leftInnerPanel);

  // PSU Shroud & Unit at bottom (tagged psu_cooling)
  const psuGroup = new THREE.Group();
  const psuShroud = new THREE.Mesh(
    new THREE.BoxGeometry(w - 0.03, 0.095, d - 0.03),
    mat(psuItem?.visual.primaryColor ?? '#0f172a', 0.55, 0.35),
  );
  psuShroud.position.set(0, 0.085, 0);
  const psuBadge = new THREE.Mesh(
    new THREE.BoxGeometry(0.01, 0.045, 0.14),
    mat(
      psuItem?.visual.accentColor ?? '#334155',
      0.3,
      0.4,
      psuItem?.visual.hasRgb ? psuItem.visual.accentColor : undefined,
      psuItem?.visual.hasRgb ? 1.4 : 0,
    ),
  );
  psuBadge.position.set((w - 0.03) / 2 + 0.004, 0.085, -0.08);
  psuGroup.add(psuShroud, psuBadge);
  tagSlot(psuGroup, 'psu_cooling');
  group.add(psuGroup);

  // Front bezel (wood slats for Fractal North, mesh/glass for others)
  if (variant === 'wood_luxury') {
    const bezelBase = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.02), darkInnerMat);
    bezelBase.position.set(0, h / 2 + 0.02, d / 2 - 0.01);
    group.add(bezelBase);
    const slatMat = mat(accent, 0.68, 0.05);
    for (let s = -3; s <= 3; s++) {
      const slat = new THREE.Mesh(new THREE.BoxGeometry(0.012, h - 0.04, 0.014), slatMat);
      slat.position.set(s * (w * 0.12), h / 2 + 0.02, d / 2 + 0.004);
      group.add(slat);
    }
  } else {
    const front = new THREE.Mesh(
      new THREE.BoxGeometry(w, h, 0.022),
      variant === 'fishbowl' || variant === 'fishbowl_xl'
        ? new THREE.MeshPhysicalMaterial({
            color: '#93c5fd',
            transparent: true,
            opacity: isSoftwareGl ? 0.28 : 0.2,
            roughness: 0.1,
            metalness: 0.1,
            depthWrite: false,
          })
        : shellMat,
    );
    front.position.set(0, h / 2 + 0.02, d / 2 - 0.011);
    group.add(front);
  }

  // Front power button + RGB accent strip
  const powerBtn = new THREE.Mesh(
    new THREE.CylinderGeometry(0.009, 0.009, 0.008, 12),
    mat(accent, 0.3, 0.4, hasRgb ? accent : undefined, hasRgb ? 1.4 : 0.4),
  );
  powerBtn.position.set(w * 0.25, h + 0.032, d * 0.35);
  group.add(powerBtn);

  // Front fans (visible behind bezel/glass)
  const fanCount = Math.min(3, Math.max(0, caseItem?.visual.fanCount ?? 2));
  for (let i = 0; i < fanCount; i++) {
    const fanGroup = new THREE.Group();
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.042 * scale, 0.006, 8, 18),
      mat(hasRgb ? accent : '#334155', 0.4, 0.3, hasRgb ? accent : undefined, hasRgb ? 1.5 : 0),
    );
    const blades = new THREE.Mesh(
      new THREE.BoxGeometry(0.068 * scale, 0.012, 0.008),
      mat('#475569', 0.5, 0.2),
    );
    const blades2 = blades.clone();
    blades2.rotation.z = Math.PI / 2;
    fanGroup.add(ring, blades, blades2);
    fanGroup.position.set(0, 0.17 * scale + i * 0.105 * scale, d / 2 - 0.028);
    group.add(fanGroup);
    fans.push(blades, blades2);
  }

  // Motherboard mounted on -X tray facing +X (toward camera)
  const moboGroup = new THREE.Group();
  const moboColor = moboItem?.visual.primaryColor ?? ((cpuItem?.tier ?? 1) <= 2 ? '#166534' : '#1e293b');
  const moboAccent = moboItem?.visual.accentColor ?? '#94a3b8';
  const mobo = new THREE.Mesh(
    new THREE.BoxGeometry(0.018, h * 0.64, d * 0.64),
    mat(moboColor, 0.52, 0.25),
  );
  mobo.position.set(-w / 2 + 0.028, h * 0.56, -0.02);
  moboGroup.add(mobo);

  // Rear I/O VRM heatsink accent on motherboard
  const vrmSink = new THREE.Mesh(
    new THREE.BoxGeometry(0.026, h * 0.22, 0.036),
    mat(moboAccent, 0.32, 0.68, moboItem?.visual.hasRgb ? moboAccent : undefined, moboItem?.visual.hasRgb ? 1.1 : 0),
  );
  vrmSink.position.set(-w / 2 + 0.04, h * 0.72, -0.11);
  moboGroup.add(vrmSink);
  tagSlot(moboGroup, 'motherboard');
  group.add(moboGroup);

  // --- INTERNAL SLOT 1: CPU & Cooler ---
  const cpuGroup = new THREE.Group();
  const cpuVariant = cpuItem?.visual.variant ?? 'stock_tiny';
  const cpuColor = cpuItem?.visual.primaryColor ?? '#38bdf8';
  const cpuAccent = cpuItem?.visual.accentColor ?? '#e2e8f0';

  if (cpuVariant.includes('aio') || cpuVariant === 'custom_loop') {
    const pump = new THREE.Mesh(
      new THREE.CylinderGeometry(0.036, 0.036, 0.044, 16),
      mat('#0f172a', 0.25, 0.6),
    );
    pump.rotation.z = Math.PI / 2;
    const cap = new THREE.Mesh(
      new THREE.CylinderGeometry(0.028, 0.028, 0.01, 16),
      mat(cpuColor, 0.2, 0.4, cpuColor, 1.5),
    );
    cap.rotation.z = Math.PI / 2;
    cap.position.x = 0.024;
    cpuGroup.add(pump, cap);

    const rad = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.026, 0.24), mat('#18181b', 0.5, 0.4));
    rad.position.set(0.04, 0.11, 0.02);
    cpuGroup.add(rad);
  } else if (cpuVariant.includes('tower')) {
    const finStack = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.095, 0.075), mat('#cbd5e1', 0.3, 0.8));
    finStack.position.x = 0.045;
    const fan = new THREE.Mesh(
      new THREE.BoxGeometry(0.08, 0.085, 0.018),
      mat(cpuColor, 0.4, 0.2, cpuVariant.includes('rgb') ? cpuColor : undefined, cpuVariant.includes('rgb') ? 1.1 : 0),
    );
    fan.position.set(0.045, 0, 0.046);
    cpuGroup.add(finStack, fan);
  } else {
    const heatsink = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.036, 12), mat('#cbd5e1', 0.4, 0.75));
    heatsink.rotation.z = Math.PI / 2;
    const fanHub = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.012, 12), mat(cpuAccent, 0.45, 0.2));
    fanHub.rotation.z = Math.PI / 2;
    fanHub.position.x = 0.022;
    cpuGroup.add(heatsink, fanHub);
  }
  cpuGroup.position.set(-w / 2 + 0.052, h * 0.67, -0.05);
  tagSlot(cpuGroup, 'cpu');
  group.add(cpuGroup);

  // --- INTERNAL SLOT 2: RAM Sticks (1, 2, or 4 physical DIMMs!) ---
  const ramGroup = new THREE.Group();
  const stickCount = ramItem?.stats.stickCount ?? 1;
  const ramColor = ramItem?.visual.primaryColor ?? '#22c55e';
  const ramAccent = ramItem?.visual.accentColor ?? '#facc15';
  const ramRgb = ramItem?.visual.hasRgb ?? false;
  for (let r = 0; r < stickCount; r++) {
    const stick = new THREE.Mesh(
      new THREE.BoxGeometry(0.034, 0.105, 0.008),
      mat(ramColor, 0.38, 0.45),
    );
    stick.position.set(0, 0, r * 0.014);
    ramGroup.add(stick);

    const topBar = new THREE.Mesh(
      new THREE.BoxGeometry(0.01, 0.105, 0.007),
      mat(ramAccent, 0.25, 0.3, ramRgb ? ramAccent : undefined, ramRgb ? 1.8 : 0),
    );
    topBar.position.set(0.018, 0, r * 0.014);
    ramGroup.add(topBar);
  }
  ramGroup.position.set(-w / 2 + 0.056, h * 0.67, 0.055);
  tagSlot(ramGroup, 'ram');
  group.add(ramGroup);

  // --- INTERNAL SLOT 3: GPU (graphics card) ---
  const gpuGroup = new THREE.Group();
  const gpuTier = gpuItem?.tier ?? 1;
  const gpuLen = 0.15 + gpuTier * 0.026;
  const gpuThick = 0.03 + (gpuTier >= 4 ? 0.016 : 0);
  const gpuColor = gpuItem?.visual.primaryColor ?? '#334155';
  const gpuAccent = gpuItem?.visual.accentColor ?? '#22c55e';
  const gpuRgb = gpuItem?.visual.hasRgb ?? false;

  const shroud = new THREE.Mesh(
    new THREE.BoxGeometry(0.105, gpuThick, gpuLen),
    mat(gpuColor, 0.35, 0.55),
  );
  gpuGroup.add(shroud);

  const backplate = new THREE.Mesh(
    new THREE.BoxGeometry(0.104, 0.006, gpuLen),
    mat('#64748b', 0.3, 0.72),
  );
  backplate.position.y = gpuThick / 2 + 0.003;
  gpuGroup.add(backplate);

  const gpuStrip = new THREE.Mesh(
    new THREE.BoxGeometry(0.01, 0.01, gpuLen * 0.78),
    mat(gpuAccent, 0.2, 0.3, gpuRgb ? gpuAccent : undefined, gpuRgb ? 1.8 : 0.25),
  );
  gpuStrip.position.set(0.053, gpuThick * 0.15, 0);
  gpuGroup.add(gpuStrip);

  gpuGroup.position.set(-w / 2 + 0.088, h * 0.44, -0.02);
  tagSlot(gpuGroup, 'gpu');
  group.add(gpuGroup);

  // --- INTERNAL SLOT 4: Storage Drive ---
  const storageGroup = new THREE.Group();
  const stVariant = storageItem?.visual.variant ?? 'hdd_35';
  const stColor = storageItem?.visual.primaryColor ?? '#94a3b8';
  const stAccent = storageItem?.visual.accentColor ?? '#f59e0b';
  if (stVariant.includes('nvme')) {
    const m2 = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.024, 0.078), mat(stColor, 0.35, 0.5));
    const badge = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.014, 0.042), mat(stAccent, 0.3, 0.3));
    storageGroup.add(m2, badge);
    storageGroup.position.set(-w / 2 + 0.045, h * 0.54, 0.035);
  } else {
    const drive = new THREE.Mesh(new THREE.BoxGeometry(0.076, 0.024, 0.11), mat(stColor, 0.42, 0.62));
    const label = new THREE.Mesh(new THREE.BoxGeometry(0.054, 0.026, 0.065), mat(stAccent, 0.55, 0.1));
    storageGroup.add(drive, label);
    storageGroup.position.set(0.01, 0.145, 0.08);
  }
  tagSlot(storageGroup, 'storage');
  group.add(storageGroup);

  // --- DETACHABLE SIDE PANEL (+X side facing camera!) ---
  const sidePanel = new THREE.Group();
  sidePanel.position.set(w / 2 - 0.006, h / 2 + 0.02, -d / 2);
  const panelMesh = new THREE.Mesh(
    new THREE.BoxGeometry(0.012, h - 0.02, d - 0.02),
    hasGlass
      ? new THREE.MeshPhysicalMaterial({
          color: '#cbd5e1',
          transparent: true,
          opacity: isSoftwareGl ? 0.32 : 0.24,
          roughness: 0.08,
          metalness: 0.1,
          depthWrite: false,
        })
      : shellMat,
  );
  panelMesh.position.set(0, 0, d / 2);
  sidePanel.add(panelMesh);

  if (hasGlass) {
    const trim = new THREE.Mesh(new THREE.BoxGeometry(0.014, h - 0.01, 0.024), shellMat);
    trim.position.set(0, 0, 0.015);
    sidePanel.add(trim);
  }
  if (sidePanelOpen) {
    // Swing cleanly open backward/outward so internal RAM, GPU, CPU, and Storage are 100% visible!
    sidePanel.rotation.y = Math.PI * 0.62;
    sidePanel.position.x += 0.06;
    sidePanel.position.z -= 0.04;
  }
  group.add(sidePanel);

  // Tag outer case meshes as 'case' without overriding internal slots
  [bottom, top, back, leftInnerPanel, powerBtn, panelMesh].forEach((m) => {
    m.userData.slotType = 'case';
    m.castShadow = true;
    m.receiveShadow = true;
  });

  if (isOpenBench) {
    sidePanel.visible = false;
  }

  return { group, sidePanel, fans };
}

export function buildMonitorModel(
  item: CatalogItem | undefined,
  isWorking: boolean,
  qualityScore: number,
): THREE.Group {
  const group = new THREE.Group();
  const primary = item?.visual.primaryColor ?? '#1e293b';
  const accent = item?.visual.accentColor ?? '#38bdf8';
  const scale = item?.visual.sizeScale ?? 1.0;
  const variant = item?.visual.variant ?? 'flat_slim';
  const hasRgb = item?.visual.hasRgb ?? false;

  const bodyMat = mat(primary, 0.45, 0.35);
  const standMat = mat('#18181b', 0.35, 0.65);
  const screenTex = createMonitorScreenTexture(accent, isWorking, qualityScore);
  const screenMat = new THREE.MeshStandardMaterial({
    map: screenTex,
    emissive: new THREE.Color('#ffffff'),
    emissiveMap: screenTex,
    emissiveIntensity: 0.65,
    roughness: 0.22,
    metalness: 0.05,
  });

  if (variant === 'crt') {
    const base = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.04, 0.26), bodyMat);
    base.position.y = 0.02;
    const frontBox = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.32, 0.18), bodyMat);
    frontBox.position.set(0, 0.2, 0.04);
    const rearCone = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.22, 0.18), bodyMat);
    rearCone.position.set(0, 0.2, -0.12);
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.29, 0.24), screenMat);
    screen.position.set(0, 0.2, 0.132);
    group.add(base, frontBox, rearCone, screen);
  } else {
    const isUltrawide = variant === 'ultrawide' || variant === 'super_ultrawide';
    const width = (isUltrawide ? 0.66 : 0.48) * scale;
    const height = (isUltrawide ? 0.29 : 0.3) * scale;

    // Stand base & neck
    const base = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.016, 0.16), standMat);
    base.position.set(0, 0.008, -0.02);
    const neck = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.22, 0.035), standMat);
    neck.position.set(0, 0.12, -0.06);
    group.add(base, neck);

    if (item?.visual.curved) {
      // 3-segment curved display for authentic curved silhouette
      const segW = width / 3;
      for (let s = -1; s <= 1; s++) {
        const seg = new THREE.Group();
        const frame = new THREE.Mesh(new THREE.BoxGeometry(segW + 0.006, height, 0.022), bodyMat);
        const scr = new THREE.Mesh(new THREE.PlaneGeometry(segW - 0.004, height - 0.022), screenMat);
        scr.position.z = 0.012;
        seg.add(frame, scr);
        seg.position.set(s * (segW * 0.96), 0.19 + height * 0.35, Math.abs(s) * 0.045 - 0.02);
        seg.rotation.y = -s * 0.18;
        group.add(seg);
      }
    } else {
      const bezel = new THREE.Mesh(new THREE.BoxGeometry(width, height, 0.024), bodyMat);
      bezel.position.set(0, 0.19 + height * 0.35, -0.03);
      const scr = new THREE.Mesh(new THREE.PlaneGeometry(width - 0.022, height - 0.022), screenMat);
      scr.position.set(0, 0.19 + height * 0.35, -0.017);
      group.add(bezel, scr);
    }

    if (hasRgb) {
      const glow = new THREE.Mesh(
        new THREE.BoxGeometry(width * 0.7, 0.014, 0.014),
        mat(accent, 0.2, 0.2, accent, 1.8),
      );
      glow.position.set(0, 0.24, -0.055);
      group.add(glow);
    }
  }

  tagSlot(group, 'monitor');
  return group;
}

export function buildWallTvModel(
  item: CatalogItem | undefined,
  subs: number,
  totalViews: number,
): THREE.Group {
  const group = new THREE.Group();
  if (!item) return group;

  const scale = item.visual.sizeScale ?? 1.0;
  const w = 1.05 * scale;
  const h = 0.6 * scale;
  const accent = item.visual.accentColor;

  const frame = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.035), mat(item.visual.primaryColor, 0.3, 0.5));
  const mount = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.14, 0.04), mat('#09090b', 0.6, 0.4));
  mount.position.z = -0.03;

  const tvTex = createTvDashboardTexture(subs, totalViews);
  const screen = new THREE.Mesh(
    new THREE.PlaneGeometry(w - 0.04, h - 0.04),
    new THREE.MeshStandardMaterial({
      map: tvTex,
      emissive: new THREE.Color('#ffffff'),
      emissiveMap: tvTex,
      emissiveIntensity: 0.55,
      roughness: 0.25,
    }),
  );
  screen.position.z = 0.019;
  group.add(mount, frame, screen);

  if (item.visual.hasRgb) {
    const ambilight = new THREE.Mesh(
      new THREE.BoxGeometry(w + 0.03, h + 0.03, 0.01),
      mat(accent, 0.4, 0.1, accent, 1.4),
    );
    ambilight.position.z = -0.02;
    group.add(ambilight);
  }

  tagSlot(group, 'tv');
  return group;
}

export function buildKeyboardModel(item: CatalogItem | undefined): THREE.Group {
  const group = new THREE.Group();
  const primary = item?.visual.primaryColor ?? '#d6cfc2';
  const accent = item?.visual.accentColor ?? '#38bdf8';
  const hasRgb = item?.visual.hasRgb ?? false;
  const compact = item?.visual.variant?.includes('compact') || item?.visual.variant?.includes('tkl');
  const w = compact ? 0.34 : 0.42;

  const base = new THREE.Mesh(new THREE.BoxGeometry(w, 0.018, 0.14), mat(primary, 0.4, 0.3));
  base.position.set(0, 0.014, 0);
  group.add(base);

  // Keycap rows
  const keyMat = mat(
    hasRgb ? '#18181b' : primary,
    0.55,
    0.1,
    hasRgb ? accent : undefined,
    hasRgb ? 0.45 : 0,
  );
  for (let row = 0; row < 4; row++) {
    const keyStrip = new THREE.Mesh(new THREE.BoxGeometry(w - 0.03, 0.01, 0.022), keyMat);
    keyStrip.position.set(0, 0.026, -0.045 + row * 0.03);
    group.add(keyStrip);
  }

  if (hasRgb) {
    const underglow = new THREE.Mesh(
      new THREE.BoxGeometry(w + 0.006, 0.006, 0.145),
      mat(accent, 0.2, 0.2, accent, 1.6),
    );
    underglow.position.set(0, 0.008, 0);
    group.add(underglow);
  }

  tagSlot(group, 'keyboard');
  return group;
}

export function buildMouseModel(item: CatalogItem | undefined): THREE.Group {
  const group = new THREE.Group();
  const primary = item?.visual.primaryColor ?? '#d6cfc2';
  const accent = item?.visual.accentColor ?? '#38bdf8';
  const hasRgb = item?.visual.hasRgb ?? false;

  const body = new THREE.Mesh(new THREE.BoxGeometry(0.062, 0.028, 0.108), mat(primary, 0.4, 0.2));
  body.position.y = 0.016;
  const hump = new THREE.Mesh(new THREE.SphereGeometry(0.031, 10, 8), mat(primary, 0.4, 0.2));
  hump.scale.set(1, 0.55, 1.5);
  hump.position.set(0, 0.022, 0.005);
  const wheel = new THREE.Mesh(
    new THREE.CylinderGeometry(0.008, 0.008, 0.01, 10),
    mat(accent, 0.3, 0.4, hasRgb ? accent : undefined, hasRgb ? 1.5 : 0),
  );
  wheel.rotation.z = Math.PI / 2;
  wheel.position.set(0, 0.028, -0.03);

  group.add(body, hump, wheel);
  tagSlot(group, 'mouse');
  return group;
}

export function buildMicModel(item: CatalogItem | undefined): THREE.Group {
  const group = new THREE.Group();
  const primary = item?.visual.primaryColor ?? '#374151';
  const accent = item?.visual.accentColor ?? '#f59e0b';
  const variant = item?.visual.variant ?? 'stick_cheap';
  const hasRgb = item?.visual.hasRgb ?? false;

  if (variant.includes('boom_arm')) {
    const clamp = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.04, 0.05), mat('#09090b', 0.5, 0.6));
    clamp.position.y = 0.02;
    const arm1 = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.32, 0.022), mat('#18181b', 0.4, 0.7));
    arm1.position.set(0.03, 0.17, 0);
    arm1.rotation.z = -0.25;
    const arm2 = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.28, 0.02), mat('#18181b', 0.4, 0.7));
    arm2.position.set(0.16, 0.28, 0.08);
    arm2.rotation.z = 1.05;
    arm2.rotation.y = -0.35;

    const micBody = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.13, 12), mat(primary, 0.35, 0.5));
    micBody.rotation.z = Math.PI / 2.2;
    micBody.position.set(0.28, 0.24, 0.15);

    const windscreen = new THREE.Mesh(
      new THREE.SphereGeometry(0.032, 10, 10),
      mat('#111827', 0.9, 0.05),
    );
    windscreen.position.set(0.34, 0.23, 0.15);

    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.042, 0.004, 8, 16),
      mat(accent, 0.3, 0.5, hasRgb ? accent : undefined, hasRgb ? 1.4 : 0),
    );
    ring.position.set(0.39, 0.23, 0.15);
    ring.rotation.y = Math.PI / 2;

    group.add(clamp, arm1, arm2, micBody, windscreen, ring);
  } else {
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.055, 0.016, 14), mat('#18181b', 0.5, 0.5));
    base.position.y = 0.008;
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.14, 8), mat('#475569', 0.4, 0.7));
    stem.position.y = 0.08;
    const capsule = new THREE.Mesh(
      new THREE.CylinderGeometry(0.024, 0.022, 0.1, 12),
      mat(primary, 0.4, 0.5),
    );
    capsule.position.y = 0.17;
    const grille = new THREE.Mesh(
      new THREE.SphereGeometry(0.025, 10, 10),
      mat(accent, 0.3, 0.4, hasRgb ? accent : undefined, hasRgb ? 1.5 : 0),
    );
    grille.position.y = 0.22;
    group.add(base, stem, capsule, grille);
  }

  tagSlot(group, 'mic');
  return group;
}

export function buildCameraModel(item: CatalogItem | undefined): THREE.Group {
  const group = new THREE.Group();
  const primary = item?.visual.primaryColor ?? '#18181b';
  const accent = item?.visual.accentColor ?? '#38bdf8';
  const variant = item?.visual.variant ?? 'webcam_bar';

  if (variant === 'mirrorless' || variant === 'cinema_rig') {
    const tripodPole = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.012, 0.22, 8), mat('#1e293b', 0.4, 0.7));
    tripodPole.position.y = 0.11;
    const tripodBase = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.09, 0.015, 12), mat('#09090b', 0.5, 0.5));
    tripodBase.position.y = 0.008;
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.075, 0.055), mat(primary, 0.45, 0.4));
    body.position.set(0, 0.25, 0);
    const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.03, 0.065, 16), mat('#09090b', 0.25, 0.65));
    lens.rotation.x = Math.PI / 2;
    lens.position.set(0, 0.25, 0.055);
    const glass = new THREE.Mesh(
      new THREE.CylinderGeometry(0.022, 0.022, 0.006, 16),
      mat('#0284c7', 0.05, 0.9, accent, 0.45),
    );
    glass.rotation.x = Math.PI / 2;
    glass.position.set(0, 0.25, 0.088);
    group.add(tripodBase, tripodPole, body, lens, glass);
  } else {
    const clip = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.02, 0.04), mat('#18181b', 0.6, 0.3));
    clip.position.y = 0.01;
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.032, 0.032), mat(primary, 0.4, 0.3));
    bar.position.y = 0.034;
    const lens = new THREE.Mesh(
      new THREE.CylinderGeometry(0.012, 0.012, 0.01, 12),
      mat(accent, 0.15, 0.8, accent, 0.5),
    );
    lens.rotation.x = Math.PI / 2;
    lens.position.set(0, 0.034, 0.018);
    group.add(clip, bar, lens);
  }

  tagSlot(group, 'camera');
  return group;
}

export function buildHeadsetModel(item: CatalogItem | undefined): THREE.Group {
  const group = new THREE.Group();
  const primary = item?.visual.primaryColor ?? '#18181b';
  const accent = item?.visual.accentColor ?? '#ef4444';

  // Headset stand
  const standBase = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.06, 0.012, 14), mat('#0f172a', 0.4, 0.5));
  standBase.position.y = 0.006;
  const standPost = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.24, 10), mat('#334155', 0.3, 0.7));
  standPost.position.y = 0.125;

  // Headphones resting on stand
  const band = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.012, 8, 16, Math.PI), mat(primary, 0.45, 0.2));
  band.position.y = 0.18;
  const cupL = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.024, 14), mat(primary, 0.5, 0.2));
  cupL.rotation.z = Math.PI / 2;
  cupL.position.set(-0.072, 0.15, 0);
  const cupR = cupL.clone();
  cupR.position.x = 0.072;

  const ringL = new THREE.Mesh(new THREE.TorusGeometry(0.028, 0.004, 6, 14), mat(accent, 0.3, 0.4));
  ringL.rotation.y = Math.PI / 2;
  ringL.position.set(-0.085, 0.15, 0);
  const ringR = ringL.clone();
  ringR.position.x = 0.085;

  group.add(standBase, standPost, band, cupL, cupR, ringL, ringR);
  tagSlot(group, 'headset');
  return group;
}

export function buildSpeakersModel(item: CatalogItem | undefined): THREE.Group {
  const group = new THREE.Group();
  const primary = item?.visual.primaryColor ?? '#18181b';
  const accent = item?.visual.accentColor ?? '#f8fafc';
  const scale = item?.visual.sizeScale ?? 1.0;

  const makeBox = (x: number) => {
    const spk = new THREE.Group();
    const cab = new THREE.Mesh(
      new THREE.BoxGeometry(0.12 * scale, 0.19 * scale, 0.13 * scale),
      mat(primary, 0.45, 0.25),
    );
    cab.position.y = 0.095 * scale;
    const woofer = new THREE.Mesh(
      new THREE.CylinderGeometry(0.038 * scale, 0.038 * scale, 0.01, 14),
      mat(accent, 0.35, 0.3),
    );
    woofer.rotation.x = Math.PI / 2;
    woofer.position.set(0, 0.068 * scale, 0.066 * scale);
    const tweeter = new THREE.Mesh(
      new THREE.CylinderGeometry(0.018 * scale, 0.018 * scale, 0.01, 12),
      mat('#334155', 0.3, 0.6),
    );
    tweeter.rotation.x = Math.PI / 2;
    tweeter.position.set(0, 0.145 * scale, 0.066 * scale);
    spk.add(cab, woofer, tweeter);
    spk.position.x = x;
    return spk;
  };

  group.add(makeBox(-0.56), makeBox(0.56));
  tagSlot(group, 'speakers');
  return group;
}

export function buildStudioLightsModel(item: CatalogItem | undefined): THREE.Group {
  const group = new THREE.Group();
  const primary = item?.visual.primaryColor ?? '#18181b';
  const accent = item?.visual.accentColor ?? '#fef08a';
  const variant = item?.visual.variant ?? 'lamp';

  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.075, 0.016, 14), mat('#0f172a', 0.5, 0.5));
  base.position.y = 0.008;
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.014, 0.48, 10), mat('#334155', 0.4, 0.7));
  pole.position.y = 0.24;
  group.add(base, pole);

  if (variant === 'ring') {
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.13, 0.018, 10, 24),
      mat(accent, 0.2, 0.1, accent, 1.8),
    );
    ring.position.y = 0.55;
    group.add(ring);
  } else if (variant === 'keylight' || variant === 'dual_keylight' || variant === 'panel_small') {
    const panel = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.16, 0.025), mat(primary, 0.4, 0.4));
    panel.position.set(0, 0.54, 0);
    panel.rotation.x = 0.2;
    const diffuser = new THREE.Mesh(
      new THREE.PlaneGeometry(0.21, 0.13),
      mat('#ffffff', 0.1, 0.0, accent, 1.9),
    );
    diffuser.position.set(0, 0.54, 0.015);
    diffuser.rotation.x = 0.2;
    group.add(panel, diffuser);
  } else {
    const shade = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.11, 12), mat(primary, 0.5, 0.4));
    shade.position.set(0.05, 0.46, 0.04);
    shade.rotation.z = -0.6;
    const bulb = new THREE.Mesh(
      new THREE.SphereGeometry(0.032, 10, 10),
      mat(accent, 0.1, 0, accent, 1.7),
    );
    bulb.position.set(0.08, 0.42, 0.05);
    group.add(shade, bulb);
  }

  tagSlot(group, 'lights');
  return group;
}

export function buildChairModel(item: CatalogItem | undefined): THREE.Group {
  const group = new THREE.Group();
  const primary = item?.visual.primaryColor ?? '#92400e';
  const accent = item?.visual.accentColor ?? '#ef4444';
  const variant = item?.visual.variant ?? 'wood';

  if (variant === 'wood') {
    const woodMat = mat(primary, 0.72, 0.05);
    const seat = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.04, 0.44), woodMat);
    seat.position.y = 0.45;
    const back = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.42, 0.04), woodMat);
    back.position.set(0, 0.68, 0.2);
    group.add(seat, back);

    [
      [-0.18, 0.22, -0.18],
      [0.18, 0.22, -0.18],
      [-0.18, 0.22, 0.18],
      [0.18, 0.22, 0.18],
    ].forEach(([lx, ly, lz]) => {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.44, 0.04), woodMat);
      leg.position.set(lx, ly, lz);
      group.add(leg);
    });
  } else {
    const seatMat = mat(primary, 0.52, 0.15);
    const accMat = mat(accent, 0.4, 0.35);
    const metalMat = mat('#18181b', 0.3, 0.75);

    // 5-star wheel base
    for (let i = 0; i < 5; i++) {
      const angle = (i * Math.PI * 2) / 5;
      const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.03, 0.26), metalMat);
      spoke.position.set(Math.sin(angle) * 0.13, 0.05, Math.cos(angle) * 0.13);
      spoke.rotation.y = angle;
      group.add(spoke);
    }

    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.035, 0.36, 12), metalMat);
    stem.position.y = 0.23;
    const seat = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.08, 0.48), seatMat);
    seat.position.y = 0.44;
    const backrestH = variant.includes('racing') || variant.includes('ergo') ? 0.68 : 0.48;
    const back = new THREE.Mesh(new THREE.BoxGeometry(0.46, backrestH, 0.09), seatMat);
    back.position.set(0, 0.48 + backrestH / 2, 0.21);
    back.rotation.x = 0.08;

    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.18, backrestH * 0.8, 0.095), accMat);
    stripe.position.copy(back.position);
    stripe.rotation.copy(back.rotation);

    const armL = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.18, 0.28), metalMat);
    armL.position.set(-0.27, 0.55, 0.03);
    const armR = armL.clone();
    armR.position.x = 0.27;

    group.add(stem, seat, back, stripe, armL, armR);
  }

  tagSlot(group, 'chair');
  return group;
}

export function buildDecorModel(item: CatalogItem | undefined): THREE.Group {
  const group = new THREE.Group();
  if (!item) return group;
  const variant = item.visual.variant;

  if (variant === 'plant') {
    const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.08, 0.16, 12), mat('#d97706', 0.7, 0.05));
    pot.position.y = 0.08;
    const cactus = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.065, 0.22, 10), mat('#22c55e', 0.75, 0.05));
    cactus.position.y = 0.24;
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.11, 8), mat('#16a34a', 0.75, 0.05));
    arm.position.set(0.06, 0.25, 0);
    arm.rotation.z = -0.6;
    group.add(pot, cactus, arm);
  } else if (variant.startsWith('plaque_')) {
    const tex = createPlaqueTexture(variant);
    const plaque = new THREE.Mesh(
      new THREE.BoxGeometry(0.54, 0.4, 0.03),
      new THREE.MeshStandardMaterial({ map: tex, roughness: 0.22, metalness: 0.82 }),
    );
    group.add(plaque);
  } else if (variant === 'nanoleaf') {
    const hexColors = ['#06b6d4', '#ec4899', '#f59e0b', '#38bdf8', '#a855f7'];
    for (let i = 0; i < 5; i++) {
      const hex = new THREE.Mesh(
        new THREE.CylinderGeometry(0.14, 0.14, 0.025, 6),
        mat(hexColors[i], 0.2, 0.1, hexColors[i], 1.4),
      );
      hex.rotation.x = Math.PI / 2;
      hex.position.set((i % 3) * 0.24 - 0.24, Math.floor(i / 3) * 0.22, 0);
      group.add(hex);
    }
  } else if (variant === 'neon_sign') {
    const backing = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.3, 0.02), mat('#09090b', 0.6, 0.3));
    const tube = new THREE.Mesh(
      new THREE.TorusGeometry(0.09, 0.015, 8, 20),
      mat('#ef4444', 0.1, 0, '#ef4444', 2.0),
    );
    tube.position.z = 0.02;
    group.add(backing, tube);
  } else if (variant === 'monstera') {
    const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.1, 0.2, 14), mat('#f8fafc', 0.55, 0.05));
    pot.position.y = 0.1;
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.022, 0.22, 8), mat('#15803d', 0.7, 0.05));
    stem.position.y = 0.26;
    group.add(pot, stem);
    const leafMat = mat('#16a34a', 0.65, 0.05);
    for (let i = 0; i < 6; i++) {
      const angle = (i * Math.PI * 2) / 6;
      const leaf = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.015, 0.12), leafMat);
      leaf.position.set(Math.cos(angle) * 0.12, 0.34 + (i % 2) * 0.08, Math.sin(angle) * 0.12);
      leaf.rotation.y = -angle;
      leaf.rotation.z = 0.38;
      group.add(leaf);
    }
  } else if (variant === 'couch') {
    const fabricMat = mat(item.visual.primaryColor || '#334155', 0.85, 0.05);
    const cushionMat = mat(item.visual.accentColor || '#64748b', 0.8, 0.05);
    const base = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.14, 0.34), fabricMat);
    base.position.y = 0.09;
    const back = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.28, 0.1), fabricMat);
    back.position.set(0, 0.24, -0.12);
    const armL = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.2, 0.34), fabricMat);
    armL.position.set(-0.32, 0.18, 0);
    const armR = armL.clone();
    armR.position.x = 0.32;
    const c1 = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.06, 0.24), cushionMat);
    c1.position.set(-0.14, 0.18, 0.02);
    const c2 = c1.clone();
    c2.position.x = 0.14;
    group.add(base, back, armL, armR, c1, c2);
  } else if (variant === 'figurines') {
    const shelf = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.035, 0.18), mat('#1e293b', 0.45, 0.3));
    const caseGlass = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.28, 0.15), mat('#93c5fd', 0.15, 0.2));
    caseGlass.position.y = 0.15;
    const fig1 = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.045, 0.16, 10), mat(item.visual.accentColor || '#f59e0b', 0.3, 0.6));
    fig1.position.set(-0.14, 0.1, 0);
    const fig2 = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.18, 0.07), mat('#38bdf8', 0.3, 0.4));
    fig2.position.set(0.02, 0.11, 0);
    const fig3 = new THREE.Mesh(new THREE.SphereGeometry(0.055, 10, 10), mat('#ec4899', 0.3, 0.4));
    fig3.position.set(0.16, 0.09, 0);
    group.add(shelf, fig1, fig2, fig3);
  } else {
    const frame = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.72, 0.025), mat('#0f172a', 0.4, 0.4));
    const art = new THREE.Mesh(new THREE.BoxGeometry(0.47, 0.64, 0.03), mat(item.visual.primaryColor, 0.5, 0.2));
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.12, 0.034), mat(item.visual.accentColor, 0.4, 0.3));
    group.add(frame, art, stripe);
  }

  tagSlot(group, 'decor');
  return group;
}

export interface PlayerRig {
  root: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  head: THREE.Group;
  torso: THREE.Group;
}

export function buildPlayerCharacter(): PlayerRig {
  const root = new THREE.Group();

  const skinMat = mat('#eab696', 0.65, 0.05);
  const hoodieMat = mat('#2563eb', 0.7, 0.05);
  const pantsMat = mat('#1e293b', 0.8, 0.05);
  const shoeMat = mat('#f8fafc', 0.55, 0.1);
  const hairMat = mat('#1c1917', 0.8, 0.05);

  const torso = new THREE.Group();
  torso.position.y = 0.92;
  const chest = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.54, 0.24), hoodieMat);
  const hood = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.12, 0.28), hoodieMat);
  hood.position.set(0, 0.24, -0.02);
  torso.add(chest, hood);
  root.add(torso);

  // Head
  const head = new THREE.Group();
  head.position.set(0, 1.38, 0);
  const skull = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.3, 0.28), skinMat);
  const hair = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.12, 0.3), hairMat);
  hair.position.set(0, 0.14, -0.01);
  const eyeL = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.04, 0.02), hairMat);
  eyeL.position.set(-0.07, 0.02, 0.142);
  const eyeR = eyeL.clone();
  eyeR.position.x = 0.07;
  // Creator headphones on head
  const hpBand = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.018, 8, 14, Math.PI), mat('#09090b', 0.4, 0.4));
  hpBand.position.y = 0.04;
  hpBand.rotation.y = Math.PI / 2;
  head.add(skull, hair, eyeL, eyeR, hpBand);
  root.add(head);

  // Arms
  const makeArm = (x: number) => {
    const arm = new THREE.Group();
    arm.position.set(x, 1.14, 0);
    const sleeve = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.38, 0.14), hoodieMat);
    sleeve.position.y = -0.18;
    const hand = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 0.1), skinMat);
    hand.position.y = -0.4;
    arm.add(sleeve, hand);
    return arm;
  };
  const leftArm = makeArm(-0.3);
  const rightArm = makeArm(0.3);
  root.add(leftArm, rightArm);

  // Legs
  const makeLeg = (x: number) => {
    const leg = new THREE.Group();
    leg.position.set(x, 0.64, 0);
    const thigh = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.52, 0.18), pantsMat);
    thigh.position.y = -0.26;
    const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.11, 0.26), shoeMat);
    shoe.position.set(0, -0.57, 0.03);
    leg.add(thigh, shoe);
    return leg;
  };
  const leftLeg = makeLeg(-0.11);
  const rightLeg = makeLeg(0.11);
  root.add(leftLeg, rightLeg);

  root.traverse((c) => {
    if ((c as THREE.Mesh).isMesh) {
      c.castShadow = true;
      c.receiveShadow = true;
    }
  });

  return { root, leftArm, rightArm, leftLeg, rightLeg, head, torso };
}

export interface DeliveryBoxRig {
  root: THREE.Group;
  leftFlap: THREE.Group;
  rightFlap: THREE.Group;
}

export function buildDeliveryBoxModel(orderId: string, maxAnisotropy: number): DeliveryBoxRig {
  const root = new THREE.Group();
  const boxTex = createBoxTexture(maxAnisotropy);
  const cardMat = new THREE.MeshStandardMaterial({ map: boxTex, roughness: 0.78, metalness: 0.04 });

  const body = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.42, 0.52), cardMat);
  body.position.y = 0.21;
  root.add(body);

  const leftFlap = new THREE.Group();
  leftFlap.position.set(-0.26, 0.42, 0);
  const flapMeshL = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.018, 0.5), cardMat);
  flapMeshL.position.x = 0.13;
  leftFlap.add(flapMeshL);

  const rightFlap = new THREE.Group();
  rightFlap.position.set(0.26, 0.42, 0);
  const flapMeshR = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.018, 0.5), cardMat);
  flapMeshR.position.x = -0.13;
  rightFlap.add(flapMeshR);

  root.add(body, leftFlap, rightFlap);
  root.traverse((c) => {
    c.userData.orderId = orderId;
    if ((c as THREE.Mesh).isMesh) {
      c.castShadow = true;
      c.receiveShadow = true;
    }
  });

  return { root, leftFlap, rightFlap };
}

export function buildDeskModel(item: CatalogItem | undefined, studioLevel: 1 | 2 | 3): THREE.Group {
  const group = new THREE.Group();
  const variant = item?.visual.variant ?? 'wood_basic';
  const primary = item?.visual.primaryColor ?? (studioLevel === 1 ? '#7c5338' : '#18181b');
  const accent = item?.visual.accentColor ?? '#0f172a';
  const hasRgb = item?.visual.hasRgb ?? false;

  const deskW = variant === 'creator_wide' || variant === 'walnut_dual' ? 2.75 : variant === 'l_shape' ? 2.65 : 2.5;
  const deskD = variant === 'creator_wide' ? 1.04 : 0.96;

  const topMat = mat(
    primary,
    variant.includes('wood') || variant.includes('walnut') ? 0.52 : 0.38,
    variant.includes('rgb') ? 0.35 : 0.08,
  );
  const legMat = mat(accent, 0.38, 0.65);

  const top = new THREE.Mesh(new THREE.BoxGeometry(deskW, 0.055, deskD), topMat);
  top.position.y = 0.74;
  group.add(top);

  if (variant === 'l_shape') {
    const wing = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.055, 1.05), topMat);
    wing.position.set(-deskW / 2 + 0.425, 0.74, deskD / 2 + 0.5);
    group.add(wing);
    const wingLeg = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.72, 0.06), legMat);
    wingLeg.position.set(-deskW / 2 + 0.08, 0.36, deskD / 2 + 0.95);
    group.add(wingLeg);
  }

  if (variant === 'walnut_dual') {
    const riser = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.03, 0.24), mat('#27272a', 0.4, 0.4));
    riser.position.set(-0.05, 0.82, -0.22);
    group.add(riser);
  }

  if (hasRgb) {
    const ledStrip = new THREE.Mesh(
      new THREE.BoxGeometry(deskW - 0.1, 0.02, 0.02),
      mat(accent, 0.2, 0.2, accent, 1.5),
    );
    ledStrip.position.set(0, 0.75, -deskD / 2 + 0.01);
    group.add(ledStrip);
  }

  [
    [-deskW / 2 + 0.08, 0.36, -deskD / 2 + 0.08],
    [deskW / 2 - 0.08, 0.36, -deskD / 2 + 0.08],
    [-deskW / 2 + 0.08, 0.36, deskD / 2 - 0.08],
    [deskW / 2 - 0.08, 0.36, deskD / 2 - 0.08],
  ].forEach(([lx, ly, lz]) => {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.72, 0.06), legMat);
    leg.position.set(lx, ly, lz);
    group.add(leg);
  });

  tagSlot(group, 'desk');
  return group;
}

export function buildGreenScreenModel(item: CatalogItem | undefined): THREE.Group {
  const group = new THREE.Group();
  if (!item) return group;
  const variant = item.visual.variant;
  const greenMat = mat(item.visual.primaryColor || '#16a34a', 0.85, 0.02);
  const frameMat = mat(item.visual.accentColor || '#18181b', 0.4, 0.6);

  if (variant === 'gs_disc') {
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.62, 0.03, 24), greenMat);
    disc.rotation.x = Math.PI / 2;
    disc.position.y = 1.1;
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.025, 1.1, 8), frameMat);
    pole.position.y = 0.55;
    group.add(pole, disc);
  } else if (variant === 'gs_wall') {
    const housing = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.1, 0.12), frameMat);
    housing.position.y = 2.45;
    const cloth = new THREE.Mesh(new THREE.BoxGeometry(2.3, 2.35, 0.03), greenMat);
    cloth.position.y = 1.25;
    group.add(housing, cloth);
  } else {
    const base = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.08, 0.18), frameMat);
    base.position.y = 0.04;
    const screen = new THREE.Mesh(new THREE.BoxGeometry(1.42, 1.95, 0.03), greenMat);
    screen.position.y = 1.05;
    group.add(base, screen);
  }

  tagSlot(group, 'greenscreen');
  return group;
}

export function buildAccessoryModel(item: CatalogItem | undefined, slot: SlotType): THREE.Group {
  const group = new THREE.Group();
  if (!item) return group;
  const primary = item.visual.primaryColor;
  const accent = item.visual.accentColor;
  const hasRgb = item.visual.hasRgb ?? false;

  if (slot === 'mousepad') {
    const padW = item.tier >= 5 ? 0.86 : 0.74;
    const pad = new THREE.Mesh(new THREE.BoxGeometry(padW, 0.006, 0.36), mat(primary, 0.9, 0.02));
    pad.position.y = 0.003;
    group.add(pad);
    if (hasRgb) {
      const trim = new THREE.Mesh(
        new THREE.BoxGeometry(padW + 0.008, 0.004, 0.368),
        mat(accent, 0.25, 0.2, accent, 1.4),
      );
      trim.position.y = 0.001;
      group.add(trim);
    }
  } else if (slot === 'stream_deck') {
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.04, 0.09), mat(primary, 0.4, 0.3));
    body.position.y = 0.025;
    body.rotation.x = 0.38;
    group.add(body);
    for (let r = 0; r < 2; r++) {
      for (let c = 0; c < 4; c++) {
        const key = new THREE.Mesh(
          new THREE.BoxGeometry(0.02, 0.008, 0.02),
          mat(accent, 0.2, 0.1, accent, 1.2),
        );
        key.position.set(-0.04 + c * 0.027, 0.044 - r * 0.008, -0.015 + r * 0.028);
        key.rotation.x = 0.38;
        group.add(key);
      }
    }
  } else if (slot === 'drawing_tablet') {
    const slate = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.016, 0.21), mat(primary, 0.35, 0.35));
    slate.position.y = 0.01;
    const screen = new THREE.Mesh(
      new THREE.PlaneGeometry(0.26, 0.16),
      mat('#0f172a', 0.18, 0.2, accent, 0.35),
    );
    screen.rotation.x = -Math.PI / 2;
    screen.position.y = 0.019;
    const pen = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.004, 0.14, 8), mat(accent, 0.4, 0.5));
    pen.rotation.z = Math.PI / 2;
    pen.position.set(0.02, 0.024, 0.09);
    group.add(slate, screen, pen);
  } else if (slot === 'capture_card') {
    const box = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.028, 0.08), mat(primary, 0.35, 0.55));
    box.position.y = 0.014;
    const stripe = new THREE.Mesh(
      new THREE.BoxGeometry(0.09, 0.008, 0.008),
      mat(accent, 0.2, 0.2, accent, 1.5),
    );
    stripe.position.set(0, 0.02, 0.041);
    group.add(box, stripe);
  } else if (slot === 'teleprompter') {
    const hood = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.12, 0.11), mat(primary, 0.5, 0.2));
    hood.position.y = 0.14;
    const glass = new THREE.Mesh(
      new THREE.PlaneGeometry(0.14, 0.1),
      mat('#93c5fd', 0.1, 0.8, accent, 0.35),
    );
    glass.position.set(0, 0.14, 0.056);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.015, 0.1, 8), mat('#18181b', 0.4, 0.6));
    pole.position.y = 0.05;
    group.add(pole, hood, glass);
  } else if (slot === 'ups') {
    const tower = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.24, 0.32), mat(primary, 0.45, 0.3));
    tower.position.y = 0.12;
    const status = new THREE.Mesh(
      new THREE.BoxGeometry(0.06, 0.025, 0.01),
      mat(accent, 0.2, 0.2, accent, 1.5),
    );
    status.position.set(0, 0.19, 0.162);
    group.add(tower, status);
  } else if (slot === 'router') {
    const base = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.036, 0.14), mat(primary, 0.4, 0.3));
    base.position.y = 0.018;
    const led = new THREE.Mesh(
      new THREE.BoxGeometry(0.16, 0.008, 0.008),
      mat(accent, 0.2, 0.2, accent, 1.5),
    );
    led.position.set(0, 0.022, 0.072);
    group.add(base, led);
    [-0.08, -0.03, 0.03, 0.08].forEach((ax) => {
      const ant = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.008, 0.13, 8), mat(primary, 0.45, 0.3));
      ant.position.set(ax, 0.095, -0.05);
      ant.rotation.x = -0.15;
      group.add(ant);
    });
  }

  tagSlot(group, slot);
  return group;
}

export function buildPreviewModel(item: CatalogItem, isSoftwareGl = false): THREE.Group {
  let obj: THREE.Group;
  switch (item.category) {
    case 'case':
      obj = buildPcAssembly(
        {
          case: item.id,
          motherboard: 'mobo_b450_ddr4',
          cpu: 'cpu_i5_2500k',
          ram: 'ram_16gb_ddr4',
          gpu: 'gpu_rtx3060',
          storage: 'storage_ssd_1tb',
          psu_cooling: 'psu_corsair_650w',
          monitor: 'mon_27_2k',
          tv: '',
          camera: 'cam_logi_c920',
          mic: 'mic_fifine_a6v',
          headset: 'head_hyperx_cloud2',
          speakers: 'spk_logi_z200',
          keyboard: 'kb_rk61_rgb',
          mouse: 'mouse_g203',
          mousepad: 'pad_steelseries',
          lights: 'light_ring_10',
          chair: 'chair_office_mesh',
          desk: 'desk_black_minimal',
          greenscreen: '',
          teleprompter: '',
          capture_card: '',
          stream_deck: '',
          drawing_tablet: '',
          ups: '',
          router: 'router_vdsl_25mbps',
          decor: 'decor_cactus',
        },
        true,
        isSoftwareGl,
      ).group;
      break;
    case 'motherboard': {
      obj = new THREE.Group();
      const board = new THREE.Mesh(
        new THREE.BoxGeometry(0.32, 0.38, 0.02),
        mat(item.visual.primaryColor, 0.45, 0.3),
      );
      const socket = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.09, 0.028), mat('#94a3b8', 0.3, 0.75));
      socket.position.set(-0.03, 0.05, 0.01);
      const heatsink = new THREE.Mesh(
        new THREE.BoxGeometry(0.045, 0.16, 0.04),
        mat(item.visual.accentColor, 0.3, 0.6, item.visual.hasRgb ? item.visual.accentColor : undefined, item.visual.hasRgb ? 1.2 : 0),
      );
      heatsink.position.set(-0.12, 0.07, 0.018);
      obj.add(board, socket, heatsink);
      break;
    }
    case 'cpu': {
      obj = new THREE.Group();
      const pcb = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.24, 0.015), mat('#15803d', 0.5, 0.2));
      const ihs = new THREE.Mesh(
        new THREE.BoxGeometry(0.18, 0.18, 0.025),
        mat('#cbd5e1', 0.25, 0.85),
      );
      ihs.position.z = 0.015;
      const badge = new THREE.Mesh(
        new THREE.BoxGeometry(0.1, 0.05, 0.008),
        mat(item.visual.primaryColor, 0.3, 0.4, item.visual.accentColor, 0.6),
      );
      badge.position.z = 0.028;
      obj.add(pcb, ihs, badge);
      break;
    }
    case 'ram': {
      obj = new THREE.Group();
      const count = item.stats.stickCount ?? 1;
      for (let i = 0; i < count; i++) {
        const stick = new THREE.Mesh(
          new THREE.BoxGeometry(0.024, 0.22, 0.075),
          mat(item.visual.primaryColor, 0.35, 0.45),
        );
        stick.position.x = (i - (count - 1) / 2) * 0.045;
        const bar = new THREE.Mesh(
          new THREE.BoxGeometry(0.026, 0.222, 0.016),
          mat(item.visual.accentColor, 0.2, 0.3, item.visual.hasRgb ? item.visual.accentColor : undefined, item.visual.hasRgb ? 1.6 : 0),
        );
        bar.position.set(stick.position.x, 0, 0.042);
        obj.add(stick, bar);
      }
      break;
    }
    case 'gpu': {
      obj = new THREE.Group();
      const shroud = new THREE.Mesh(
        new THREE.BoxGeometry(0.42, 0.1, 0.16),
        mat(item.visual.primaryColor, 0.35, 0.55),
      );
      const fan1 = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.02, 14), mat('#0f172a', 0.4, 0.5));
      fan1.rotation.x = Math.PI / 2;
      fan1.position.set(-0.09, 0, 0.08);
      const fan2 = fan1.clone();
      fan2.position.x = 0.09;
      const strip = new THREE.Mesh(
        new THREE.BoxGeometry(0.32, 0.018, 0.02),
        mat(item.visual.accentColor, 0.2, 0.2, item.visual.hasRgb ? item.visual.accentColor : undefined, item.visual.hasRgb ? 1.5 : 0.3),
      );
      strip.position.set(0, 0.045, 0.082);
      obj.add(shroud, fan1, fan2, strip);
      break;
    }
    case 'storage': {
      obj = new THREE.Group();
      const drive = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.04, 0.34), mat(item.visual.primaryColor, 0.35, 0.55));
      const label = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.044, 0.2), mat(item.visual.accentColor, 0.5, 0.2));
      obj.add(drive, label);
      break;
    }
    case 'psu_cooling': {
      obj = new THREE.Group();
      const psu = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.16, 0.26), mat(item.visual.primaryColor, 0.4, 0.45));
      const grill = new THREE.Mesh(new THREE.TorusGeometry(0.09, 0.01, 8, 20), mat(item.visual.accentColor, 0.3, 0.5));
      grill.rotation.x = Math.PI / 2;
      grill.position.y = 0.082;
      obj.add(psu, grill);
      break;
    }
    case 'monitor':
      obj = buildMonitorModel(item, true, 90);
      break;
    case 'tv':
      obj = buildWallTvModel(item, 150000, 3200000);
      break;
    case 'keyboard':
      obj = buildKeyboardModel(item);
      break;
    case 'mouse':
      obj = buildMouseModel(item);
      obj.scale.setScalar(2.4);
      break;
    case 'mic':
      obj = buildMicModel(item);
      break;
    case 'camera':
      obj = buildCameraModel(item);
      obj.scale.setScalar(1.8);
      break;
    case 'headset':
      obj = buildHeadsetModel(item);
      break;
    case 'speakers':
      obj = buildSpeakersModel(item);
      obj.scale.setScalar(0.75);
      break;
    case 'lights':
      obj = buildStudioLightsModel(item);
      break;
    case 'chair':
      obj = buildChairModel(item);
      obj.rotation.y = Math.PI;
      obj.scale.setScalar(0.7);
      break;
    case 'desk':
      obj = buildDeskModel(item, 2);
      obj.scale.setScalar(0.32);
      break;
    case 'greenscreen':
      obj = buildGreenScreenModel(item);
      obj.scale.setScalar(0.38);
      break;
    case 'decor':
      obj = buildDecorModel(item);
      break;
    default:
      obj = buildAccessoryModel(item, item.category);
      obj.scale.setScalar(1.5);
      break;
  }

  const box = new THREE.Box3().setFromObject(obj);
  const center = new THREE.Vector3();
  const size = new THREE.Vector3();
  box.getCenter(center);
  box.getSize(size);
  const maxDim = Math.max(0.2, size.x, size.y, size.z);
  const normScale = 1.15 / maxDim;
  const wrapper = new THREE.Group();
  obj.position.sub(center);
  wrapper.add(obj);
  wrapper.scale.setScalar(normScale);
  return wrapper;
}
