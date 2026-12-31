function randomRange(min, max) {
  return min + Math.random() * (max - min);
}

/**
 * Adaptive 3-tier sampler for Binduuuuuuuuuu's complete uncropped photograph (`targetCount` ~ 45,000).
 *  - Tier 1 (~44%): Ultra-fine petals on her face, eyebrows, bindi, eyes, jhumka earring, nose, and smile.
 *  - Tier 2 (~30%): Fine petals on flowing dark hair, neck/necklace, shoulders, pink saree folds & gold border, and black blouse details.
 *  - Tier 3 (~26%): Fuller petals across the saree/blouse fabric, arm, and soft backdrop wall.
 */
function sampleFullImageToPetals(sourceCanvas, targetCount) {
  const w = sourceCanvas.width;
  const h = sourceCanvas.height;
  const ctx = sourceCanvas.getContext('2d');
  const imgData = ctx.getImageData(0, 0, w, h).data;

  const coreFaceIndices = [];
  const detailIndices = [];
  const generalIndices = [];

  for (let py = 0; py < h; py++) {
    const ny = py / h;
    for (let px = 0; px < w; px++) {
      const nx = px / w;
      const pIdx = py * w + px;
      const dataIdx = pIdx * 4;

      const r = imgData[dataIdx];
      const g = imgData[dataIdx + 1];
      const b = imgData[dataIdx + 2];
      const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;

      // Neighbor contrast check so saree gold embroidery, necklace, jhumka, and hair strands stay crisp
      let edgeDiff = 0;
      if (px + 1 < w && py + 1 < h) {
        const rightIdx = (py * w + (px + 1)) * 4;
        const downIdx = ((py + 1) * w + px) * 4;
        const lumR = (0.299 * imgData[rightIdx] + 0.587 * imgData[rightIdx + 1] + 0.114 * imgData[rightIdx + 2]) / 255;
        const lumD = (0.299 * imgData[downIdx] + 0.587 * imgData[downIdx + 1] + 0.114 * imgData[downIdx + 2]) / 255;
        edgeDiff = Math.abs(lum - lumR) + Math.abs(lum - lumD);
      }

      const isFaceCore = ny > 0.055 && ny < 0.455 && nx > 0.425 && nx < 0.675;

      const isHairAndNeck =
        (ny <= 0.52 && nx > 0.39 && nx < 0.72) ||
        (ny >= 0.44 && ny < 0.99 && nx > 0.52 && nx < 0.70) ||
        (ny >= 0.44 && ny < 0.62 && nx > 0.42 && nx < 0.58);

      const isSareeAndOutfitDetail =
        (ny >= 0.52 && nx > 0.30 && nx < 0.89 && (edgeDiff > 0.055 || r - g > 10)) ||
        (edgeDiff > 0.10 && nx > 0.25 && nx < 0.92);

      if (isFaceCore) {
        coreFaceIndices.push(pIdx);
      } else if (isHairAndNeck || isSareeAndOutfitDetail) {
        detailIndices.push(pIdx);
      } else {
        generalIndices.push(pIdx);
      }
    }
  }

  const targets = [];
  // Normalize 1280x720 (16:9) full composition to world height 14.0 (width ~ 24.89, tx ~ -12.44..+12.44, ty ~ 8.2..22.2)
  const worldScale = 14.0 / h;
  const centerY = 15.2;

  const coreBudget = Math.round(targetCount * 0.44);
  const detailBudget = Math.round(targetCount * 0.30);
  const generalBudget = targetCount - coreBudget - detailBudget;

  function pushPool(pool, count, tier) {
    if (pool.length === 0 || count <= 0) return;
    const step = pool.length / count;
    const jitter = tier === 1 ? 0.045 : tier === 2 ? 0.095 : 0.17;
    const zSpread = tier === 1 ? 0.035 : tier === 2 ? 0.075 : 0.13;

    for (let i = 0; i < count; i++) {
      const poolPos = Math.min(
        pool.length - 1,
        Math.floor(i * step + randomRange(0, Math.max(1, step * 0.55)))
      );
      const pIdx = pool[poolPos];
      const px = pIdx % w;
      const py = Math.floor(pIdx / w);
      const dataIdx = pIdx * 4;

      const r = imgData[dataIdx] / 255;
      const g = imgData[dataIdx + 1] / 255;
      const b = imgData[dataIdx + 2] / 255;
      const lum = 0.299 * r + 0.587 * g + 0.114 * b;

      const nx = px / w;
      const ny = py / h;

      const tx = (px - w * 0.5 + randomRange(-jitter, jitter)) * worldScale;
      const ty = (h * 0.5 - py + randomRange(-jitter, jitter)) * worldScale + centerY;
      const tz = randomRange(-zSpread, zSpread);

      const size =
        tier === 1
          ? randomRange(0.082, 0.118)
          : tier === 2
            ? randomRange(0.118, 0.162)
            : randomRange(0.185, 0.255);

      const isHighlight =
        (ny > 0.135 && ny < 0.25 && nx > 0.50 && nx < 0.665) || // Eyes, eyebrows & bindi highlights
        (ny > 0.365 && ny < 0.425 && nx > 0.515 && nx < 0.615) || // Smile catchlight
        (ny > 0.255 && ny < 0.365 && nx > 0.435 && nx < 0.475) || // Jhumka earring glint
        (ny > 0.44 && ny < 0.65 && nx > 0.44 && nx < 0.56 && lum > 0.52) || // Thin necklace shimmer
        (ny > 0.54 && ny < 0.99 && nx > 0.32 && nx < 0.50 && lum > 0.44); // Saree gold border shimmer

      targets.push({ tx, ty, tz, r, g, b, isEye: isHighlight ? 1.0 : 0.0, size });
    }
  }

  pushPool(coreFaceIndices, coreBudget, 1);
  pushPool(detailIndices, detailBudget, 2);
  pushPool(generalIndices, generalBudget, 3);
  return targets;
}

export async function loadPortraitPetals(targetCount = 45000) {
  return new Promise((resolve) => {
    if (!window.PORTRAIT_DATA_URL) {
      resolve([]);
      return;
    }
    const img = new Image();
    img.onload = () => {
      const c = document.createElement('canvas');
      c.width = img.width;
      c.height = img.height;
      const ctx = c.getContext('2d');
      ctx.drawImage(img, 0, 0, img.width, img.height);
      resolve(sampleFullImageToPetals(c, targetCount));
    };
    img.onerror = () => resolve([]);
    img.src = window.PORTRAIT_DATA_URL;
  });
}

/**
 * Synchronously samples "Happy New Year" / "Binduuuuuuuuuu ❤️" into `targetCount` (3,500)
 * 3D positions in flowing, legible cursive calligraphy.
 */
export function buildButterflyGreetingTargets(targetCount = 3500) {
  const w = 1560;
  const h = 470;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, w, h);

  ctx.textBaseline = 'middle';
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = '#ffffff';
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  const hasAlexBrush =
    document.fonts &&
    (document.fonts.check('122px "Alex Brush"') || document.fonts.check('128px "Alex Brush"'));

  // Line 1: Happy New Year
  if (hasAlexBrush) {
    if ('letterSpacing' in ctx) ctx.letterSpacing = '4px';
    ctx.font = '122px "Alex Brush", cursive';
    ctx.lineWidth = 4.6;
  } else {
    ctx.font = 'italic 700 94px Georgia, "Times New Roman", serif';
    ctx.lineWidth = 3.8;
  }
  ctx.strokeText('Happy New Year', w * 0.5, h * 0.28);
  ctx.fillText('Happy New Year', w * 0.5, h * 0.28);

  // Line 2: Binduuuuuuuuuu ❤️ (gentle tracking keeps every cursive stroke crisp and legible)
  const line2Text = 'Binduuuuuuuuuu';
  if (hasAlexBrush) {
    if ('letterSpacing' in ctx) ctx.letterSpacing = '3.5px';
    ctx.font = '128px "Alex Brush", cursive';
    ctx.lineWidth = 4.8;
  } else {
    ctx.font = 'italic 700 96px Georgia, "Times New Roman", serif';
    ctx.lineWidth = 4.0;
  }

  const textW = ctx.measureText(line2Text).width;
  const heartGap = 36;
  const heartHalfW = 46;
  const totalLine2W = textW + heartGap + heartHalfW * 2;
  const textCenterX = w * 0.5 - (heartGap + heartHalfW * 2) * 0.5;
  const hx = w * 0.5 + totalLine2W * 0.5 - heartHalfW;
  const hy = h * 0.70;

  ctx.strokeText(line2Text, textCenterX, hy);
  ctx.fillText(line2Text, textCenterX, hy);
  if ('letterSpacing' in ctx) ctx.letterSpacing = '0px';

  // Bold crimson heart beside Binduuuuuuuuuu
  ctx.fillStyle = '#ff2244';
  ctx.beginPath();
  ctx.moveTo(hx, hy + 34);
  ctx.bezierCurveTo(hx - 46, hy + 3, hx - 48, hy - 34, hx - 20, hy - 38);
  ctx.bezierCurveTo(hx - 4, hy - 38, hx, hy - 22, hx, hy - 16);
  ctx.bezierCurveTo(hx, hy - 22, hx + 4, hy - 38, hx + 20, hy - 38);
  ctx.bezierCurveTo(hx + 48, hy - 34, hx + 46, hy + 3, hx, hy + 34);
  ctx.fill();

  const data = ctx.getImageData(0, 0, w, h).data;
  const pixels = [];
  for (let y = 0; y < h; y += 2) {
    for (let x = 0; x < w; x += 2) {
      const idx = (y * w + x) * 4;
      if (data[idx + 3] > 90) {
        const isHeart = data[idx + 1] < 80;
        pixels.push({ x, y, isHeart });
      }
    }
  }

  const targets = [];
  if (pixels.length === 0) return targets;

  const worldScale = 0.0255;
  const step = pixels.length / targetCount;
  for (let i = 0; i < targetCount; i++) {
    const p = pixels[Math.min(pixels.length - 1, Math.floor(i * step))];
    targets.push({
      x: (p.x - w * 0.5) * worldScale,
      y: (h * 0.5 - p.y) * worldScale + 17.6,
      z: 1.8,
      isHeart: p.isHeart,
    });
  }
  return targets;
}

export async function loadButterflyGreetingTargets(targetCount = 3500) {
  if (document.fonts) {
    await Promise.race([
      Promise.all([
        document.fonts.load('122px "Alex Brush"'),
        document.fonts.load('128px "Alex Brush"'),
        document.fonts.load('48px "Allura"'),
        document.fonts.ready,
      ]),
      new Promise((r) => setTimeout(r, 4500)),
    ]);
  }
  return buildButterflyGreetingTargets(targetCount);
}
