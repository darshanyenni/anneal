import * as THREE from 'three';

function hash2D(x: number, y: number, seed: number): number {
  const n = Math.sin(x * 127.1 + y * 311.7 + seed * 74.7) * 43758.5453123;
  return n - Math.floor(n);
}

function valueNoise(x: number, y: number, seed: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const u = fx * fx * (3 - 2 * fx);
  const v = fy * fy * (3 - 2 * fy);
  const a = hash2D(ix, iy, seed);
  const b = hash2D(ix + 1, iy, seed);
  const c = hash2D(ix, iy + 1, seed);
  const d = hash2D(ix + 1, iy + 1, seed);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

function fbm(x: number, y: number, seed: number, octaves = 4): number {
  let val = 0;
  let amp = 0.5;
  let freq = 1;
  for (let i = 0; i < octaves; i += 1) {
    val += amp * valueNoise(x * freq, y * freq, seed + i * 19);
    freq *= 2.02;
    amp *= 0.5;
  }
  return val;
}

export function createMilkyWaySkyTexture(): THREE.CanvasTexture {
  const w = 1024;
  const h = 512;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, '#01030A');
  grad.addColorStop(0.45, '#040A1E');
  grad.addColorStop(0.55, '#070E24');
  grad.addColorStop(1, '#02040D');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Diagonal subtle Milky Way dust band
  ctx.save();
  ctx.translate(w * 0.5, h * 0.5);
  ctx.rotate(-0.34);
  const mw = ctx.createRadialGradient(0, 0, 12, 0, 0, w * 0.58);
  mw.addColorStop(0, 'rgba(148, 163, 214, 0.16)');
  mw.addColorStop(0.28, 'rgba(79, 70, 180, 0.11)');
  mw.addColorStop(0.55, 'rgba(30, 58, 138, 0.06)');
  mw.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = mw;
  ctx.scale(1.5, 0.28);
  ctx.beginPath();
  ctx.arc(0, 0, w * 0.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Soft warm cosmic dust cloud pockets
  for (let i = 0; i < 16; i += 1) {
    const px = hash2D(i, 3, 9) * w;
    const py = h * 0.3 + hash2D(i, 7, 15) * h * 0.4;
    const r = 45 + hash2D(i, 11, 21) * 90;
    const g = ctx.createRadialGradient(px, py, 2, px, py, r);
    const warm = i % 4 === 0;
    g.addColorStop(
      0,
      warm ? 'rgba(217, 160, 92, 0.045)' : 'rgba(56, 110, 200, 0.045)'
    );
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(px, py, r, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createGlowSpriteTexture(
  innerRgba: string,
  midRgba: string
): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const g = ctx.createRadialGradient(
    size / 2,
    size / 2,
    4,
    size / 2,
    size / 2,
    size / 2
  );
  g.addColorStop(0, innerRgba);
  g.addColorStop(0.32, midRgba);
  g.addColorStop(0.7, 'rgba(0,0,0,0.03)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export interface PlanetPBRTextures {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  emissiveMap?: THREE.CanvasTexture;
  cloudMap?: THREE.CanvasTexture;
  ringMap?: THREE.CanvasTexture;
}

export function createRoutePlanetTextures(): PlanetPBRTextures {
  const w = 512;
  const h = 256;
  const mapC = document.createElement('canvas');
  const bumpC = document.createElement('canvas');
  const roughC = document.createElement('canvas');
  const emC = document.createElement('canvas');
  const cloudC = document.createElement('canvas');
  [mapC, bumpC, roughC, emC, cloudC].forEach((c) => {
    c.width = w;
    c.height = h;
  });

  const mCtx = mapC.getContext('2d')!;
  const bCtx = bumpC.getContext('2d')!;
  const rCtx = roughC.getContext('2d')!;
  const eCtx = emC.getContext('2d')!;
  const cCtx = cloudC.getContext('2d')!;

  const mImg = mCtx.createImageData(w, h);
  const bImg = bCtx.createImageData(w, h);
  const rImg = rCtx.createImageData(w, h);
  const cImg = cCtx.createImageData(w, h);

  for (let y = 0; y < h; y += 1) {
    const lat = (y / h) * Math.PI;
    const poleFactor = Math.pow(Math.abs(Math.cos(lat)), 3.8);
    for (let x = 0; x < w; x += 1) {
      const idx = (y * w + x) * 4;
      const nx = (x / w) * 6.5;
      const ny = (y / h) * 3.8;
      const elev = fbm(nx, ny, 11, 4);
      const isLand = elev > 0.54;
      const isIce = poleFactor > 0.78;

      if (isIce) {
        mImg.data[idx] = 206;
        mImg.data[idx + 1] = 228;
        mImg.data[idx + 2] = 242;
        bImg.data[idx] = bImg.data[idx + 1] = bImg.data[idx + 2] = 175;
        rImg.data[idx] = rImg.data[idx + 1] = rImg.data[idx + 2] = 190;
      } else if (isLand) {
        const t = (elev - 0.54) / 0.46;
        mImg.data[idx] = Math.round(28 + t * 44);
        mImg.data[idx + 1] = Math.round(78 + t * 52);
        mImg.data[idx + 2] = Math.round(108 + t * 34);
        const bv = Math.round(145 + t * 95);
        bImg.data[idx] = bImg.data[idx + 1] = bImg.data[idx + 2] = bv;
        rImg.data[idx] = rImg.data[idx + 1] = rImg.data[idx + 2] = 215;
      } else {
        const depth = elev / 0.54;
        mImg.data[idx] = Math.round(8 + depth * 22);
        mImg.data[idx + 1] = Math.round(38 + depth * 56);
        mImg.data[idx + 2] = Math.round(88 + depth * 78);
        bImg.data[idx] = bImg.data[idx + 1] = bImg.data[idx + 2] = 60;
        rImg.data[idx] = rImg.data[idx + 1] = rImg.data[idx + 2] = 95;
      }
      mImg.data[idx + 3] = 255;
      bImg.data[idx + 3] = 255;
      rImg.data[idx + 3] = 255;

      // Swirling semi-transparent cloud wisps
      const cl = fbm(nx * 1.45, ny * 1.85, 73, 4);
      const ca = cl > 0.56 ? Math.min(200, Math.round((cl - 0.56) * 520)) : 0;
      cImg.data[idx] = 218;
      cImg.data[idx + 1] = 236;
      cImg.data[idx + 2] = 255;
      cImg.data[idx + 3] = ca;
    }
  }

  mCtx.putImageData(mImg, 0, 0);
  bCtx.putImageData(bImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);
  cCtx.putImageData(cImg, 0, 0);

  // Faint golden-cyan corridor/highway network lines on night-side emissiveMap
  eCtx.fillStyle = '#000000';
  eCtx.fillRect(0, 0, w, h);
  for (let i = 0; i < 24; i += 1) {
    const x1 = hash2D(i, 1, 41) * w;
    const y1 = h * 0.18 + hash2D(i, 2, 41) * h * 0.64;
    const x2 = x1 + (hash2D(i, 3, 41) - 0.5) * 140;
    const y2 = y1 + (hash2D(i, 4, 41) - 0.5) * 65;
    eCtx.strokeStyle = i % 2 === 0 ? 'rgba(56, 189, 248, 0.55)' : 'rgba(251, 191, 36, 0.45)';
    eCtx.lineWidth = 1.1;
    eCtx.beginPath();
    eCtx.moveTo(x1, y1);
    eCtx.quadraticCurveTo((x1 + x2) / 2, (y1 + y2) / 2 - 12, x2, y2);
    eCtx.stroke();

    eCtx.fillStyle = i % 2 === 0 ? '#67E8F9' : '#FDE68A';
    eCtx.beginPath();
    eCtx.arc(x1, y1, 1.8, 0, Math.PI * 2);
    eCtx.fill();
  }

  const map = new THREE.CanvasTexture(mapC);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;

  const bumpMap = new THREE.CanvasTexture(bumpC);
  bumpMap.wrapS = THREE.RepeatWrapping;

  const roughnessMap = new THREE.CanvasTexture(roughC);
  roughnessMap.wrapS = THREE.RepeatWrapping;

  const emissiveMap = new THREE.CanvasTexture(emC);
  emissiveMap.colorSpace = THREE.SRGBColorSpace;
  emissiveMap.wrapS = THREE.RepeatWrapping;

  const cloudMap = new THREE.CanvasTexture(cloudC);
  cloudMap.colorSpace = THREE.SRGBColorSpace;
  cloudMap.wrapS = THREE.RepeatWrapping;

  return { map, bumpMap, roughnessMap, emissiveMap, cloudMap };
}

export function createHubPlanetTextures(): PlanetPBRTextures {
  const w = 512;
  const h = 256;
  const mapC = document.createElement('canvas');
  const bumpC = document.createElement('canvas');
  const roughC = document.createElement('canvas');
  const ringC = document.createElement('canvas');
  [mapC, bumpC, roughC].forEach((c) => {
    c.width = w;
    c.height = h;
  });
  ringC.width = 512;
  ringC.height = 32;

  const mCtx = mapC.getContext('2d')!;
  const bCtx = bumpC.getContext('2d')!;
  const rCtx = roughC.getContext('2d')!;
  const ringCtx = ringC.getContext('2d')!;

  const mImg = mCtx.createImageData(w, h);
  const bImg = bCtx.createImageData(w, h);
  const rImg = rCtx.createImageData(w, h);

  for (let y = 0; y < h; y += 1) {
    const v = y / h;
    const bandBase = Math.sin(v * Math.PI * 12) * 0.5 + 0.5;
    for (let x = 0; x < w; x += 1) {
      const idx = (y * w + x) * 4;
      const turb = fbm((x / w) * 5.2, v * 8.4, 29, 3);
      const t = bandBase * 0.68 + turb * 0.32;
      // Rich indigo, muted violet, steel blue, pale cyan highlights
      mImg.data[idx] = Math.round(44 + t * 88);
      mImg.data[idx + 1] = Math.round(42 + t * 76);
      mImg.data[idx + 2] = Math.round(108 + t * 116);
      mImg.data[idx + 3] = 255;

      const bv = Math.round(110 + t * 70);
      bImg.data[idx] = bImg.data[idx + 1] = bImg.data[idx + 2] = bv;
      bImg.data[idx + 3] = 255;

      const rv = Math.round(150 + (1 - t) * 75);
      rImg.data[idx] = rImg.data[idx + 1] = rImg.data[idx + 2] = rv;
      rImg.data[idx + 3] = 255;
    }
  }
  mCtx.putImageData(mImg, 0, 0);
  bCtx.putImageData(bImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);

  // Radial-striped planetary ring texture
  for (let x = 0; x < 512; x += 1) {
    const r = x / 511;
    const edgeFade = Math.sin(r * Math.PI);
    const gap = r > 0.54 && r < 0.61 ? 0.14 : 1;
    const stripe = (Math.sin(r * 92) * 0.5 + 0.5) * 0.55 + 0.45;
    const alpha = Math.max(0, Math.min(0.82, edgeFade * gap * stripe * 0.78));
    const col =
      r > 0.64
        ? `rgba(103, 232, 249, ${alpha.toFixed(3)})`
        : `rgba(196, 181, 253, ${alpha.toFixed(3)})`;
    ringCtx.fillStyle = col;
    ringCtx.fillRect(x, 0, 1, 32);
  }

  const map = new THREE.CanvasTexture(mapC);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;

  const bumpMap = new THREE.CanvasTexture(bumpC);
  bumpMap.wrapS = THREE.RepeatWrapping;

  const roughnessMap = new THREE.CanvasTexture(roughC);
  roughnessMap.wrapS = THREE.RepeatWrapping;

  const ringMap = new THREE.CanvasTexture(ringC);
  ringMap.colorSpace = THREE.SRGBColorSpace;

  return { map, bumpMap, roughnessMap, ringMap };
}

export function createDockPlanetTextures(): PlanetPBRTextures {
  const w = 512;
  const h = 256;
  const mapC = document.createElement('canvas');
  const bumpC = document.createElement('canvas');
  const roughC = document.createElement('canvas');
  const emC = document.createElement('canvas');
  [mapC, bumpC, roughC, emC].forEach((c) => {
    c.width = w;
    c.height = h;
  });

  const mCtx = mapC.getContext('2d')!;
  const bCtx = bumpC.getContext('2d')!;
  const rCtx = roughC.getContext('2d')!;
  const eCtx = emC.getContext('2d')!;

  const mImg = mCtx.createImageData(w, h);
  const bImg = bCtx.createImageData(w, h);
  const rImg = rCtx.createImageData(w, h);

  for (let y = 0; y < h; y += 1) {
    const lat = (y / h) * Math.PI;
    const pole = Math.pow(Math.abs(Math.cos(lat)), 4.2);
    for (let x = 0; x < w; x += 1) {
      const idx = (y * w + x) * 4;
      const elev = fbm((x / w) * 6, (y / h) * 3.5, 53, 4);
      const isIce = pole > 0.76;
      const isLand = elev > 0.51;

      if (isIce) {
        mImg.data[idx] = 200;
        mImg.data[idx + 1] = 235;
        mImg.data[idx + 2] = 228;
        bImg.data[idx] = bImg.data[idx + 1] = bImg.data[idx + 2] = 170;
        rImg.data[idx] = rImg.data[idx + 1] = rImg.data[idx + 2] = 195;
      } else if (isLand) {
        const t = (elev - 0.51) / 0.49;
        mImg.data[idx] = Math.round(20 + t * 44);
        mImg.data[idx + 1] = Math.round(86 + t * 62);
        mImg.data[idx + 2] = Math.round(78 + t * 30);
        const bv = Math.round(145 + t * 90);
        bImg.data[idx] = bImg.data[idx + 1] = bImg.data[idx + 2] = bv;
        rImg.data[idx] = rImg.data[idx + 1] = rImg.data[idx + 2] = 210;
      } else {
        const d = elev / 0.51;
        mImg.data[idx] = Math.round(6 + d * 18);
        mImg.data[idx + 1] = Math.round(48 + d * 54);
        mImg.data[idx + 2] = Math.round(58 + d * 48);
        bImg.data[idx] = bImg.data[idx + 1] = bImg.data[idx + 2] = 65;
        rImg.data[idx] = rImg.data[idx + 1] = rImg.data[idx + 2] = 100;
      }
      mImg.data[idx + 3] = 255;
      bImg.data[idx + 3] = 255;
      rImg.data[idx + 3] = 255;
    }
  }
  mCtx.putImageData(mImg, 0, 0);
  bCtx.putImageData(bImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);

  // Subtle emerald coordinate grid sheen
  mCtx.strokeStyle = 'rgba(52, 211, 153, 0.14)';
  mCtx.lineWidth = 0.8;
  for (let gx = 0; gx < w; gx += 32) {
    mCtx.beginPath();
    mCtx.moveTo(gx, 0);
    mCtx.lineTo(gx, h);
    mCtx.stroke();
  }
  for (let gy = 0; gy < h; gy += 32) {
    mCtx.beginPath();
    mCtx.moveTo(0, gy);
    mCtx.lineTo(w, gy);
    mCtx.stroke();
  }

  // Warm amber dock-hub lights glowing on the dark terminator night side
  eCtx.fillStyle = '#000000';
  eCtx.fillRect(0, 0, w, h);
  for (let i = 0; i < 42; i += 1) {
    const px = hash2D(i, 5, 88) * w;
    const py = h * 0.18 + hash2D(i, 9, 88) * h * 0.64;
    const r = 1.4 + hash2D(i, 12, 88) * 2.2;
    const g = eCtx.createRadialGradient(px, py, 0.2, px, py, r * 3.2);
    g.addColorStop(0, '#FDE68A');
    g.addColorStop(0.35, 'rgba(245, 158, 11, 0.65)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    eCtx.fillStyle = g;
    eCtx.beginPath();
    eCtx.arc(px, py, r * 3.2, 0, Math.PI * 2);
    eCtx.fill();
  }

  const map = new THREE.CanvasTexture(mapC);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;

  const bumpMap = new THREE.CanvasTexture(bumpC);
  bumpMap.wrapS = THREE.RepeatWrapping;

  const roughnessMap = new THREE.CanvasTexture(roughC);
  roughnessMap.wrapS = THREE.RepeatWrapping;

  const emissiveMap = new THREE.CanvasTexture(emC);
  emissiveMap.colorSpace = THREE.SRGBColorSpace;
  emissiveMap.wrapS = THREE.RepeatWrapping;

  return { map, bumpMap, roughnessMap, emissiveMap };
}
