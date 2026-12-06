import * as THREE from 'three';

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

export function createWoodFloorTexture(maxAnisotropy: number): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const [canvas, ctx] = makeCanvas(512, 512);
  const [bCanvas, bCtx] = makeCanvas(512, 512);

  ctx.fillStyle = '#5c402c';
  ctx.fillRect(0, 0, 512, 512);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, 512, 512);

  const planks = 8;
  const plankH = 512 / planks;
  for (let i = 0; i < planks; i++) {
    const y = i * plankH;
    const tone = (i % 3) * 10 - 10;
    ctx.fillStyle = `rgb(${96 + tone}, ${66 + Math.round(tone * 0.7)}, ${45 + Math.round(tone * 0.5)})`;
    ctx.fillRect(0, y + 2, 512, plankH - 3);

    // Subtle grain streaks
    ctx.strokeStyle = 'rgba(40, 24, 14, 0.22)';
    ctx.lineWidth = 1.2;
    for (let g = 0; g < 12; g++) {
      const gy = y + 5 + (g * (plankH - 8)) / 12;
      ctx.beginPath();
      ctx.moveTo(0, gy);
      ctx.bezierCurveTo(170, gy + ((g % 2) * 3 - 1.5), 340, gy - ((g % 2) * 3 - 1.5), 512, gy);
      ctx.stroke();
    }

    // Plank seam
    ctx.fillStyle = '#2d1c11';
    ctx.fillRect(0, y, 512, 2);
    bCtx.fillStyle = '#202020';
    bCtx.fillRect(0, y, 512, 3);

    const jointX = ((i * 193 + 80) % 420) + 40;
    ctx.fillRect(jointX, y, 2, plankH);
    bCtx.fillRect(jointX, y, 2, plankH);
  }

  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(4, 4);
  map.anisotropy = maxAnisotropy;

  const bumpMap = new THREE.CanvasTexture(bCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(4, 4);
  bumpMap.anisotropy = maxAnisotropy;

  return { map, bumpMap };
}

export function createMonitorScreenTexture(
  accentHex = '#38bdf8',
  isWorking = false,
  qualityScore = 20,
): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(512, 288);

  // Dark NLE video editor / studio desktop wallpaper
  const grad = ctx.createLinearGradient(0, 0, 512, 288);
  grad.addColorStop(0, '#0b1120');
  grad.addColorStop(1, '#111827');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 288);

  // Top bar
  ctx.fillStyle = '#1e293b';
  ctx.fillRect(0, 0, 512, 22);
  ctx.fillStyle = accentHex;
  ctx.fillRect(10, 6, 48, 10);

  // Preview viewport
  ctx.fillStyle = '#020617';
  ctx.fillRect(16, 32, 310, 150);
  const pGrad = ctx.createLinearGradient(16, 32, 326, 182);
  pGrad.addColorStop(0, accentHex + '55');
  pGrad.addColorStop(1, '#f59e0b44');
  ctx.fillStyle = pGrad;
  ctx.fillRect(24, 40, 294, 134);

  // Play triangle or waveform
  ctx.fillStyle = '#f8fafc';
  ctx.beginPath();
  ctx.moveTo(160, 90);
  ctx.lineTo(160, 124);
  ctx.lineTo(188, 107);
  ctx.closePath();
  ctx.fill();

  // Right panel (color wheels / audio meters)
  ctx.fillStyle = '#1e293b';
  ctx.fillRect(336, 32, 160, 150);
  for (let i = 0; i < 6; i++) {
    ctx.fillStyle = i % 2 === 0 ? accentHex : '#f59e0b';
    const w = 35 + ((qualityScore + i * 19) % 95);
    ctx.fillRect(348, 48 + i * 21, w, 10);
  }

  // Bottom Timeline tracks
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(16, 192, 480, 82);
  const trackColors = [accentHex, '#10b981', '#f59e0b'];
  for (let t = 0; t < 3; t++) {
    ctx.fillStyle = trackColors[t];
    for (let c = 0; c < 4; c++) {
      const cx = 28 + c * 115 + (t * 14);
      const cw = 82 + ((c * 17) % 24);
      ctx.fillRect(cx, 202 + t * 22, cw, 14);
    }
  }

  // Playhead
  ctx.fillStyle = '#ef4444';
  ctx.fillRect(isWorking ? 290 : 185, 190, 3, 86);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createTvDashboardTexture(subs: number, totalViews: number): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(512, 288);
  ctx.fillStyle = '#090d16';
  ctx.fillRect(0, 0, 512, 288);

  // Red YouTube accent header
  ctx.fillStyle = '#dc2626';
  ctx.fillRect(24, 24, 62, 40);
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.moveTo(48, 34);
  ctx.lineTo(48, 54);
  ctx.lineTo(66, 44);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 38px sans-serif';
  ctx.fillText(subs.toLocaleString('en-US'), 105, 56);
  ctx.fillStyle = '#94a3b8';
  ctx.font = '18px sans-serif';
  ctx.fillText(`TOTAL VIEWS: ${totalViews.toLocaleString('en-US')}`, 24, 96);

  // Analytics line graph
  ctx.strokeStyle = '#22d3ee';
  ctx.lineWidth = 4;
  ctx.beginPath();
  const points = [230, 215, 220, 190, 175, 185, 145, 125, 132, 108];
  points.forEach((py, idx) => {
    const px = 28 + idx * 50;
    if (idx === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  });
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createBoxTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = '#b98956';
  ctx.fillRect(0, 0, 256, 256);

  // Cardboard grain
  ctx.fillStyle = 'rgba(70, 42, 18, 0.12)';
  for (let i = 0; i < 60; i++) {
    ctx.fillRect((i * 43) % 256, (i * 29) % 256, 14, 2);
  }

  // Packing tape strip
  ctx.fillStyle = '#d6b687';
  ctx.fillRect(108, 0, 40, 256);

  // Shipping label
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(28, 42, 68, 54);
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(36, 52, 52, 6);
  ctx.fillRect(36, 64, 38, 4);
  ctx.fillRect(36, 74, 46, 12);

  // Orange smile-like delivery stripe
  ctx.strokeStyle = '#f59e0b';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.arc(185, 180, 28, 0.25, Math.PI - 0.25);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function createPlaqueTexture(variant: string): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 192);
  const bg =
    variant === 'plaque_gold'
      ? '#d97706'
      : variant === 'plaque_diamond'
        ? '#0891b2'
        : '#94a3b8';
  const hi =
    variant === 'plaque_gold'
      ? '#fde68a'
      : variant === 'plaque_diamond'
        ? '#cffafe'
        : '#f1f5f9';

  const grad = ctx.createLinearGradient(0, 0, 256, 192);
  grad.addColorStop(0, bg);
  grad.addColorStop(0.5, hi);
  grad.addColorStop(1, bg);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 192);

  // Play emblem
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(78, 46, 100, 68);
  ctx.fillStyle = hi;
  ctx.beginPath();
  ctx.moveTo(118, 62);
  ctx.lineTo(118, 98);
  ctx.lineTo(148, 80);
  ctx.closePath();
  ctx.fill();

  // Engraved plate
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(68, 134, 120, 22);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
