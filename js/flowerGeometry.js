import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/**
 * Generates high-detail botanical petal CanvasTextures inspired by the uploaded
 * water lily, geranium, daisy, cornflower, and rose reference photographs.
 */
export function createPetalTexture(style = 'rose') {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, size, size);

  const cx = size * 0.5;
  ctx.save();
  ctx.beginPath();

  if (style === 'waterlily') {
    // Pointed, lance-shaped water lily petal
    ctx.moveTo(cx, size * 0.96);
    ctx.bezierCurveTo(cx - 46, size * 0.65, cx - 34, size * 0.25, cx, size * 0.03);
    ctx.bezierCurveTo(cx + 34, size * 0.25, cx + 46, size * 0.65, cx, size * 0.96);
  } else if (style === 'daisy') {
    ctx.moveTo(cx, size * 0.96);
    ctx.bezierCurveTo(cx - 28, size * 0.72, cx - 32, size * 0.22, cx, size * 0.04);
    ctx.bezierCurveTo(cx + 32, size * 0.22, cx + 28, size * 0.72, cx, size * 0.96);
  } else if (style === 'cornflower') {
    // Frilled / jagged cornflower floret silhouette
    ctx.moveTo(cx, size * 0.96);
    ctx.lineTo(cx - 56, size * 0.28);
    ctx.lineTo(cx - 38, size * 0.14);
    ctx.lineTo(cx - 20, size * 0.22);
    ctx.lineTo(cx, size * 0.04);
    ctx.lineTo(cx + 20, size * 0.22);
    ctx.lineTo(cx + 38, size * 0.14);
    ctx.lineTo(cx + 56, size * 0.28);
    ctx.closePath();
  } else {
    // Broad velvety rose / peony / geranium petal
    ctx.moveTo(cx, size * 0.96);
    ctx.bezierCurveTo(cx - 88, size * 0.76, cx - 98, size * 0.18, cx, size * 0.05);
    ctx.bezierCurveTo(cx + 98, size * 0.18, cx + 88, size * 0.76, cx, size * 0.96);
  }
  ctx.closePath();
  ctx.clip();

  const grad = ctx.createLinearGradient(0, size * 0.96, 0, size * 0.04);
  if (style === 'waterlily') {
    grad.addColorStop(0, '#fef3c7');
    grad.addColorStop(0.25, '#ffffff');
    grad.addColorStop(0.82, '#f8fafc');
    grad.addColorStop(1, '#e0e7ff'); // Delicate lavender tip
  } else if (style === 'daisy') {
    grad.addColorStop(0, '#fef3c7');
    grad.addColorStop(0.2, '#ffffff');
    grad.addColorStop(1, '#f8fafc');
  } else if (style === 'cornflower') {
    grad.addColorStop(0, '#1e1b4b');
    grad.addColorStop(0.35, '#4338ca');
    grad.addColorStop(0.75, '#60a5fa');
    grad.addColorStop(1, '#93c5fd');
  } else {
    grad.addColorStop(0, '#bfaab7');
    grad.addColorStop(0.25, '#f2eaef');
    grad.addColorStop(0.8, '#ffffff');
    grad.addColorStop(1, '#fffafc');
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  // Delicate organic veins
  ctx.strokeStyle = style === 'cornflower' ? 'rgba(255,255,255,0.22)' : 'rgba(170, 155, 168, 0.22)';
  ctx.lineWidth = 1.5;
  for (let i = -5; i <= 5; i++) {
    ctx.beginPath();
    ctx.moveTo(cx + i * 3, size * 0.94);
    ctx.quadraticCurveTo(cx + i * 10, size * 0.5, cx + i * 14, size * 0.08);
    ctx.stroke();
  }
  ctx.restore();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createCurvedPetal(length, width, archHeight, cupDepth, baseColor, tipColor) {
  const segsL = 6;
  const segsW = 3;
  const geo = new THREE.PlaneGeometry(width, length, segsW, segsL);
  geo.translate(0, length * 0.5, 0);

  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const c = new THREE.Color();

  for (let i = 0; i < pos.count; i++) {
    const px = pos.getX(i);
    const py = pos.getY(i);
    const tL = py / length;
    const tW = Math.abs(px) / (width * 0.5);

    const arch = Math.sin(tL * Math.PI) * archHeight - tL * tL * archHeight * 0.28;
    const cup = tW * tW * cupDepth * Math.sin(tL * Math.PI);
    pos.setZ(i, arch + cup);

    c.copy(baseColor).lerp(tipColor, tL);
    colors[i * 3] = c.r;
    colors[i * 3 + 1] = c.g;
    colors[i * 3 + 2] = c.b;
  }

  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.rotateX(-Math.PI * 0.5);
  geo.computeVertexNormals();
  return geo;
}

function createCenterDome(radius, height, color) {
  const geo = new THREE.SphereGeometry(radius, 12, 7, 0, Math.PI * 2, 0, Math.PI * 0.55);
  geo.scale(1, height / radius, 1);
  const count = geo.attributes.position.count;
  const colors = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    colors[i * 3] = color.r;
    colors[i * 3 + 1] = color.g;
    colors[i * 3 + 2] = color.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return geo;
}

/** 1. White Water Lily (inspired by photo 1: two tiers of pointed petals + golden stamen crown) */
export function createWaterLilyGeometry() {
  const parts = [];
  const baseC = new THREE.Color(0xfffbeb);
  const tipC = new THREE.Color(0xffffff);

  for (let i = 0; i < 10; i++) {
    const p = createCurvedPetal(0.95, 0.34, 0.14, 0.05, baseC, tipC);
    p.rotateX(-0.14);
    p.translate(0, 0.0 + (i % 2) * 0.012, 0);
    p.rotateY((i / 10) * Math.PI * 2);
    parts.push(p);
  }
  for (let i = 0; i < 8; i++) {
    const p = createCurvedPetal(0.72, 0.28, 0.16, 0.06, baseC, tipC);
    p.rotateX(-0.34);
    p.translate(0, 0.08 + (i % 2) * 0.012, 0);
    p.rotateY((i / 8) * Math.PI * 2 + 0.2);
    parts.push(p);
  }

  parts.push(createCenterDome(0.28, 0.24, new THREE.Color(0xfbbf24)));
  const merged = mergeGeometries(parts, false);
  parts.forEach((p) => p.dispose());
  return merged;
}

/** 2. Red Geranium / Verbena Cluster (inspired by photo 2: rounded umbel of crimson florets) */
export function createGeraniumGeometry() {
  const parts = [];
  const baseC = new THREE.Color(0xdc2626);
  const tipC = new THREE.Color(0xffffff);

  const offsets = [
    [0, 0.24, 0],
    [0.24, 0.14, 0.14],
    [-0.24, 0.14, 0.14],
    [0.22, 0.14, -0.18],
    [-0.22, 0.14, -0.18],
    [0, 0.12, 0.26],
    [0, 0.12, -0.26],
  ];

  for (const [ox, oy, oz] of offsets) {
    for (let i = 0; i < 5; i++) {
      const p = createCurvedPetal(0.26, 0.2, 0.05, 0.02, baseC, tipC);
      p.rotateX(-0.12);
      p.rotateY((i / 5) * Math.PI * 2);
      p.translate(ox, oy, oz);
      parts.push(p);
    }
    const eye = createCenterDome(0.05, 0.04, new THREE.Color(0xfff1f2));
    eye.translate(ox, oy + 0.02, oz);
    parts.push(eye);
  }

  const merged = mergeGeometries(parts, false);
  parts.forEach((p) => p.dispose());
  return merged;
}

/** 3. White & Yellow Daisy (inspired by photo 3) */
export function createDaisyGeometry() {
  const parts = [];
  const baseC = new THREE.Color(0xfff4d6);
  const tipC = new THREE.Color(0xffffff);

  for (let i = 0; i < 18; i++) {
    const p = createCurvedPetal(0.88, 0.22, 0.12, 0.03, baseC, tipC);
    p.rotateX(-0.08 + (i % 2 === 0 ? -0.05 : 0.03));
    p.translate(0, 0.02 + (i % 2) * 0.012, 0);
    p.rotateY((i / 18) * Math.PI * 2);
    parts.push(p);
  }

  parts.push(createCenterDome(0.25, 0.16, new THREE.Color(0xf59e0b)));
  const merged = mergeGeometries(parts, false);
  parts.forEach((p) => p.dispose());
  return merged;
}

/** 4. Blue Cornflower (inspired by photo 3: frilled royal-blue radial florets) */
export function createCornflowerGeometry() {
  const parts = [];
  const baseC = new THREE.Color(0xc7d2fe);
  const tipC = new THREE.Color(0xffffff);

  for (let i = 0; i < 11; i++) {
    const p = createCurvedPetal(0.76, 0.36, 0.14, 0.05, baseC, tipC);
    p.rotateX(-0.22 + (i % 2) * 0.08);
    p.translate(0, 0.02 + (i % 2) * 0.014, 0);
    p.rotateY((i / 11) * Math.PI * 2);
    parts.push(p);
  }

  parts.push(createCenterDome(0.22, 0.2, new THREE.Color(0x312e81)));
  const merged = mergeGeometries(parts, false);
  parts.forEach((p) => p.dispose());
  return merged;
}

/** 5. Purple Wildflower / Lavender Spike */
export function createLavenderGeometry() {
  const parts = [];
  const baseC = new THREE.Color(0xd8b4fe);
  const tipC = new THREE.Color(0xffffff);

  for (let tier = 0; tier < 4; tier++) {
    const y = tier * 0.18;
    for (let i = 0; i < 5; i++) {
      const p = createCurvedPetal(0.28, 0.2, 0.06, 0.03, baseC, tipC);
      p.rotateX(-0.45);
      p.translate(0, y, 0);
      p.rotateY((i / 5) * Math.PI * 2 + tier * 0.6);
      parts.push(p);
    }
  }

  const merged = mergeGeometries(parts, false);
  parts.forEach((p) => p.dispose());
  return merged;
}

/** 6. Pink / Red Rose */
export function createRoseGeometry() {
  const parts = [];
  const tiers = [
    { count: 7, len: 0.72, w: 0.54, tilt: -0.16, y: 0.0, base: 0xd97a98, tip: 0xffffff },
    { count: 5, len: 0.5, w: 0.42, tilt: -0.38, y: 0.12, base: 0xf49ab7, tip: 0xfff8fb },
  ];

  for (const tier of tiers) {
    const baseC = new THREE.Color(tier.base);
    const tipC = new THREE.Color(tier.tip);
    for (let i = 0; i < tier.count; i++) {
      const p = createCurvedPetal(tier.len, tier.w, 0.1, 0.06, baseC, tipC);
      p.rotateX(tier.tilt);
      p.translate(0, tier.y + (i % 2) * 0.015, 0);
      p.rotateY((i / tier.count) * Math.PI * 2 + tier.y * 4.0);
      parts.push(p);
    }
  }

  parts.push(createCenterDome(0.24, 0.22, new THREE.Color(0xffd6e7)));
  const merged = mergeGeometries(parts, false);
  parts.forEach((p) => p.dispose());
  return merged;
}

/** 7. Peony */
export function createPeonyGeometry() {
  const parts = [];
  const tiers = [
    { count: 8, len: 0.78, w: 0.58, tilt: -0.1, y: 0.0, base: 0xe38ba8, tip: 0xffffff },
    { count: 6, len: 0.56, w: 0.48, tilt: -0.28, y: 0.1, base: 0xf7b2ca, tip: 0xfff8fb },
  ];

  for (const tier of tiers) {
    const baseC = new THREE.Color(tier.base);
    const tipC = new THREE.Color(tier.tip);
    for (let i = 0; i < tier.count; i++) {
      const p = createCurvedPetal(tier.len, tier.w, 0.12, 0.07, baseC, tipC);
      p.rotateX(tier.tilt);
      p.translate(0, tier.y + (i % 2) * 0.014, 0);
      p.rotateY((i / tier.count) * Math.PI * 2 + tier.y * 3.5);
      parts.push(p);
    }
  }

  parts.push(createCenterDome(0.22, 0.18, new THREE.Color(0xfde047)));
  const merged = mergeGeometries(parts, false);
  parts.forEach((p) => p.dispose());
  return merged;
}

/** 8. Flower Bud (half-closed bloom for natural blooming stage variety) */
export function createFlowerBudGeometry() {
  const parts = [];
  const baseC = new THREE.Color(0x2d7a47);
  const tipC = new THREE.Color(0xffffff);
  for (let i = 0; i < 5; i++) {
    const p = createCurvedPetal(0.46, 0.28, 0.12, 0.08, baseC, tipC);
    p.rotateX(-0.78);
    p.translate(0, 0.02 + (i % 2) * 0.01, 0);
    p.rotateY((i / 5) * Math.PI * 2);
    parts.push(p);
  }
  const merged = mergeGeometries(parts, false);
  parts.forEach((p) => p.dispose());
  return merged;
}

export function createSingleFallingPetalGeometry() {
  return createCurvedPetal(0.36, 0.28, 0.07, 0.05, new THREE.Color(0xeadce4), new THREE.Color(0xffffff));
}

export function createStemGeometry() {
  const parts = [];
  const stem = new THREE.CylinderGeometry(0.026, 0.04, 1.0, 5, 1);
  stem.translate(0, 0.5, 0);

  const stemPosCount = stem.attributes.position.count;
  const stemColors = new Float32Array(stemPosCount * 3);
  const sc = new THREE.Color(0x1f6b3e);
  for (let i = 0; i < stemPosCount; i++) {
    stemColors[i * 3] = sc.r;
    stemColors[i * 3 + 1] = sc.g;
    stemColors[i * 3 + 2] = sc.b;
  }
  stem.setAttribute('color', new THREE.BufferAttribute(stemColors, 3));
  parts.push(stem);

  const leafC1 = new THREE.Color(0x174d2c);
  const leafC2 = new THREE.Color(0x368c54);
  for (let i = 0; i < 2; i++) {
    const leaf = createCurvedPetal(0.48, 0.22, 0.08, 0.03, leafC1, leafC2);
    leaf.rotateX(0.48);
    leaf.rotateY(i * Math.PI + 0.45);
    leaf.translate(0, 0.32 + i * 0.26, 0);
    parts.push(leaf);
  }

  const merged = mergeGeometries(parts, false);
  parts.forEach((p) => p.dispose());
  return merged;
}

/**
 * Realistic branching tree trunk + limbs for surrounding garden trees.
 */
export function createTreeTrunkGeometry() {
  const parts = [];
  const trunk = new THREE.CylinderGeometry(0.16, 0.34, 3.2, 7, 1);
  trunk.translate(0, 1.6, 0);
  parts.push(trunk);

  const branches = [
    { rx: 0.48, ry: 0.4, len: 1.8, y: 2.4 },
    { rx: 0.52, ry: 2.5, len: 1.7, y: 2.5 },
    { rx: 0.45, ry: 4.5, len: 1.9, y: 2.3 },
  ];
  for (const b of branches) {
    const br = new THREE.CylinderGeometry(0.06, 0.14, b.len, 5, 1);
    br.translate(0, b.len * 0.5, 0);
    br.rotateX(b.rx);
    br.rotateY(b.ry);
    br.translate(0, b.y, 0);
    parts.push(br);
  }

  const merged = mergeGeometries(parts, false);
  parts.forEach((p) => p.dispose());
  return merged;
}

/**
 * Organic multi-lobed leafy tree canopy geometry.
 */
export function createTreeCanopyGeometry() {
  const parts = [];
  const blobs = [
    [0, 4.1, 0, 1.85, 1.45, 1.85],
    [1.1, 3.6, 0.6, 1.35, 1.15, 1.35],
    [-1.1, 3.7, 0.5, 1.4, 1.2, 1.4],
    [0.2, 3.5, -1.1, 1.35, 1.1, 1.35],
    [0, 4.9, 0.2, 1.25, 1.05, 1.25],
  ];
  for (const [x, y, z, sx, sy, sz] of blobs) {
    const s = new THREE.IcosahedronGeometry(1.0, 2);
    s.scale(sx, sy, sz);
    s.translate(x, y, z);
    parts.push(s);
  }
  const merged = mergeGeometries(parts, false);
  parts.forEach((p) => p.dispose());
  return merged;
}

/**
 * Crisp pixel-art butterfly wing texture (32x32 grid with NearestFilter)
 * for tiny, colourful pixel-style butterflies.
 */
export function createPixelButterflyTexture() {
  const size = 32;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, size, size);

  // 16x28 half-wing pixel-art bitmap (0=empty, 1=dark outline, 2=mid wing, 3=bright inner, 4=white sparkle)
  const rows = [
    '0000000000000000',
    '0000000011110000',
    '0000001122221100',
    '0000112233322210',
    '0001223333332210',
    '0012233433332221',
    '0122333332222121',
    '0123333222211221',
    '0123322221122210',
    '0122222112222100',
    '0122211222211000',
    '0111122221100000',
    '0012222211000000',
    '0122332221100000',
    '0123343222100000',
    '0123333221000000',
    '0122332211000000',
    '0012222110000000',
    '0012221100000000',
    '0001111000000000',
  ];

  const palette = {
    '1': 'rgba(28, 18, 38, 0.92)',
    '2': 'rgba(235, 230, 245, 0.94)',
    '3': 'rgba(255, 255, 255, 0.98)',
    '4': 'rgba(255, 252, 220, 1.0)',
  };

  for (let y = 0; y < rows.length; y++) {
    const row = rows[y];
    for (let x = 0; x < row.length; x++) {
      const ch = row[x];
      if (ch === '0') continue;
      ctx.fillStyle = palette[ch];
      ctx.fillRect(x * 2, y * 1.5 + 1, 2, 1.6);
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Realistic patterned butterfly wing texture.
 */
export function createButterflyWingTexture() {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, size, size);

  ctx.save();
  ctx.beginPath();
  ctx.moveTo(4, 124);
  ctx.bezierCurveTo(56, 16, 224, 14, 236, 82);
  ctx.bezierCurveTo(240, 124, 168, 138, 118, 136);
  ctx.bezierCurveTo(176, 146, 198, 196, 142, 234);
  ctx.bezierCurveTo(96, 250, 24, 212, 4, 146);
  ctx.closePath();
  ctx.clip();

  const grad = ctx.createRadialGradient(24, 128, 8, 115, 128, 200);
  grad.addColorStop(0, 'rgba(255, 255, 255, 0.98)');
  grad.addColorStop(0.55, 'rgba(245, 242, 255, 0.94)');
  grad.addColorStop(0.84, 'rgba(65, 55, 75, 0.92)');
  grad.addColorStop(1, 'rgba(25, 20, 32, 0.95)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  ctx.strokeStyle = 'rgba(22, 16, 28, 0.72)';
  ctx.lineWidth = 3.2;
  const veins = [
    [6, 124, 212, 54],
    [6, 126, 224, 88],
    [6, 130, 198, 118],
    [6, 136, 164, 168],
    [6, 140, 138, 212],
    [6, 144, 84, 226],
  ];
  for (const [x0, y0, x1, y1] of veins) {
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.quadraticCurveTo((x0 + x1) * 0.45, (y0 + y1) * 0.48, x1, y1);
    ctx.stroke();
  }

  ctx.fillStyle = 'rgba(255, 250, 245, 0.88)';
  const spots = [
    [214, 62, 5],
    [220, 82, 5.5],
    [212, 102, 4.5],
    [172, 174, 4.5],
    [156, 198, 5],
    [134, 218, 4.5],
    [104, 226, 4],
  ];
  for (const [sx, sy, sr] of spots) {
    ctx.beginPath();
    ctx.arc(sx, sy, sr, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Luminous veined butterfly wing texture with glowing inner cells and pearl wingtip spots
 * for colourful, glowing butterflies throughout all garden, sky, and portrait scenes.
 */
export function createGlowingButterflyWingTexture() {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, size, size);

  ctx.save();
  ctx.beginPath();
  ctx.moveTo(4, 122);
  ctx.bezierCurveTo(54, 14, 228, 12, 240, 82);
  ctx.bezierCurveTo(244, 124, 168, 138, 118, 136);
  ctx.bezierCurveTo(178, 148, 202, 198, 144, 236);
  ctx.bezierCurveTo(96, 252, 24, 214, 4, 146);
  ctx.closePath();
  ctx.clip();

  const grad = ctx.createRadialGradient(34, 128, 6, 116, 128, 206);
  grad.addColorStop(0.0, 'rgba(255, 255, 255, 1.0)');
  grad.addColorStop(0.42, 'rgba(252, 248, 255, 0.96)');
  grad.addColorStop(0.76, 'rgba(218, 208, 240, 0.90)');
  grad.addColorStop(0.90, 'rgba(54, 38, 76, 0.92)');
  grad.addColorStop(1.0, 'rgba(22, 14, 34, 0.96)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  // Subtle luminous inner wing cells
  const cellGlow = ctx.createRadialGradient(132, 92, 6, 132, 92, 76);
  cellGlow.addColorStop(0, 'rgba(255, 255, 255, 0.55)');
  cellGlow.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = cellGlow;
  ctx.fillRect(0, 0, size, size);

  // Delicate contrasting veins
  ctx.strokeStyle = 'rgba(34, 22, 48, 0.62)';
  ctx.lineWidth = 2.8;
  const veins = [
    [6, 122, 214, 52],
    [6, 125, 228, 88],
    [6, 130, 198, 118],
    [6, 136, 166, 170],
    [6, 140, 140, 214],
    [6, 144, 86, 228],
  ];
  for (const [x0, y0, x1, y1] of veins) {
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.quadraticCurveTo((x0 + x1) * 0.45, (y0 + y1) * 0.48, x1, y1);
    ctx.stroke();
  }

  // Luminous pearl-gold stardust spots along outer margin
  ctx.fillStyle = 'rgba(255, 253, 240, 0.96)';
  const spots = [
    [216, 62, 6],
    [224, 84, 6.5],
    [212, 104, 5],
    [174, 176, 5],
    [156, 200, 5.5],
    [134, 220, 5],
    [102, 228, 4.5],
  ];
  for (const [sx, sy, sr] of spots) {
    ctx.beginPath();
    ctx.arc(sx, sy, sr, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
