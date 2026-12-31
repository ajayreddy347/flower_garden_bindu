import * as THREE from 'three';

import {
  createPetalTexture,
  createWaterLilyGeometry,
  createGeraniumGeometry,
  createDaisyGeometry,
  createCornflowerGeometry,
  createLavenderGeometry,
  createRoseGeometry,
  createPeonyGeometry,
  createFlowerBudGeometry,
  createSingleFallingPetalGeometry,
  createStemGeometry,
  createTreeTrunkGeometry,
  createTreeCanopyGeometry,
  createPixelButterflyTexture,
  createGlowingButterflyWingTexture,
} from './flowerGeometry.js';
import {
  loadPortraitPetals,
  buildButterflyGreetingTargets,
  loadButterflyGreetingTargets,
} from './portrait.js';
import { RomanticAudioEngine } from './audio.js';

const FINALE_MESSAGE = 'every flower led me to you';
const PORTRAIT_COUNT = 45000;
const HEART_TOTAL = 4400;
const FALLING_PETAL_COUNT = 520;
const TEXT_PETAL_COUNT = 140;
const TOTAL_FALLING_PETALS = FALLING_PETAL_COUNT + TEXT_PETAL_COUNT;
const TREE_COUNT = 95;
const GREETING_BUTTERFLIES = 3500;
const SHOW_BUTTERFLIES = 520;

// Natural botanical floral colors
const MEADOW_PALETTE = [
  0xfff9ee, // Ivory cream
  0xf9a8d4, // Blush pink
  0xe11d48, // Crimson rose/geranium
  0xfb7185, // Coral peony
  0xfde047, // Buttercup yellow
  0x3b82f6, // Cornflower blue
  0xa855f7, // Lavender violet
  0xf43f5e, // Deep red
];

// Luminous jewel & floral palette for glowing butterflies
const BUTTERFLY_PALETTE = [
  0xf472b6, // Luminous rose pink
  0xc084fc, // Amethyst lavender
  0x22d3ee, // Morpho cyan
  0x60a5fa, // Sky sapphire
  0xfacc15, // Sunbeam gold
  0xfb923c, // Monarch tangerine
  0xfda4af, // Blush coral
  0x34d399, // Emerald aqua
  0xfde68a, // Champagne ivory
];

function clamp(v, min, max) {
  return v < min ? min : v > max ? max : v;
}

function smoothstep(edge0, edge1, x) {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

function easeInOutCubic(t) {
  const x = clamp(t, 0, 1);
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

function randomRange(min, max) {
  return min + Math.random() * (max - min);
}

function heartPoint(t, scaleHeart = 1.05, radial = 1.0) {
  const rawX = 16 * Math.pow(Math.sin(t), 3);
  const rawZ = -(
    13 * Math.cos(t) -
    5 * Math.cos(2 * t) -
    2 * Math.cos(3 * t) -
    Math.cos(4 * t)
  );
  return {
    x: rawX * scaleHeart * radial,
    z: rawZ * scaleHeart * radial,
  };
}

/**
 * Computes minimum normalized distance to the heart boundary so trees
 * are placed strictly outside the heart shape.
 */
function isOutsideHeart(px, pz, scaleHeart = 1.05, margin = 2.6) {
  let minDist = Infinity;
  const samples = 64;
  for (let i = 0; i < samples; i++) {
    const t = (i / samples) * Math.PI * 2;
    const pt = heartPoint(t, scaleHeart, 1.0);
    const d = Math.hypot(px - pt.x, pz - pt.z);
    if (d < minDist) minDist = d;
  }
  const nx = px / (16 * scaleHeart);
  const nz = -pz / (15 * scaleHeart);
  const eq = Math.pow(nx * nx + nz * nz - 1, 3) - nx * nx * nz * nz * nz;
  const insideTest = eq <= 0.08;

  return !insideTest && minDist >= margin;
}

/**
 * Realistic butterfly wingbeat:
 *  - Cruise flight: asymmetric snappy downstroke, airy upstroke, and brief gliding pauses with wings spread.
 *  - Landing flare / takeoff burst: brisk energetic wingbeats while braking to land or lifting off.
 *  - Resting: organic basking rhythm folding wings slowly upward (+1.12 rad) and opening gently (+0.30 rad).
 */
function naturalWingFlap(t, speed, phase, state = 'flight') {
  if (state === 'rest') {
    const bask = Math.pow(0.5 + 0.5 * Math.sin(t * 1.1 + phase), 1.7);
    return 0.30 + 0.82 * bask;
  }
  const speedMul = state === 'takeoff' ? 1.35 : state === 'flare' ? 1.24 : 1.0;
  const theta = t * speed * speedMul + phase;
  const glideGate =
    state === 'flight'
      ? smoothstep(-0.62, 0.28, Math.sin(t * 0.85 + phase * 1.9))
      : 1.0;
  const rawBeat = (Math.sin(theta) + 0.26 * Math.sin(theta * 2.0) + 0.14) * 0.76;
  const glideAngle = 0.36 + 0.06 * Math.sin(t * 2.1 + phase);
  return glideAngle * (1.0 - glideGate) + rawBeat * (0.28 + 0.72 * glideGate);
}

class FlowerGardenApp {
  constructor() {
    this.canvas = document.getElementById('garden-canvas');
    this.finaleEl = document.getElementById('finale-text');
    this.finaleBackdropEl = document.getElementById('finale-backdrop');
    this.finaleRevealStarted = false;
    this.finaleAnchorsReady = false;
    this.finaleScreenAnchors = [];
    this.projTemp = new THREE.Vector3();
    this.rayDirTemp = new THREE.Vector3();

    this.width = window.innerWidth;
    this.height = window.innerHeight;
    this.dpr = Math.min(window.devicePixelRatio || 1, 1.75);

    this._initRenderer();
    this._initScene();
    this._initLights();
    this._initStarfield();
    this._initGardenFlowers();
    this._initSurroundingTrees();
    this._initFallingPetals();
    this._initButterflies();
    this._initGreetingSparkles();
    this._initFinaleSparkles();
    this._initPetalSystem();
    this._buildFinaleText();
    this._initAudio();

    const params = new URLSearchParams(window.location.search);
    this.elapsed = parseFloat(params.get('t') || '0') || 0;
    this.clock = new THREE.Clock();

    window.__GARDEN_DEBUG__ = {
      getTime: () => this.elapsed,
      setTime: (t) => {
        this.elapsed = t;
      },
      getFPS: () => this.currentFPS || 60,
    };
    this.frameCounter = 0;
    this.fpsTimer = 0;
    this.currentFPS = 60;

    window.addEventListener('resize', () => this._onResize());
    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(() => {
        this._measureFinaleLetterAnchors();
      });
    }
    this._animate();
  }

  _initRenderer() {
    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(this.dpr);
    this.renderer.setSize(this.width, this.height);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x03050c);
    this.scene.fog = new THREE.FogExp2(0x040712, 0.0085);

    this.camera = new THREE.PerspectiveCamera(48, this.width / this.height, 0.1, 220);
    this.camera.position.set(0, 52, 3);
    this.camera.lookAt(0, 0, 0);
  }

  _initScene() {
    this.camTarget = new THREE.Vector3(0, 0, 0);
    this.gardenGroup = new THREE.Group();
    this.scene.add(this.gardenGroup);

    const groundGeo = new THREE.CircleGeometry(65, 64);
    groundGeo.rotateX(-Math.PI * 0.5);
    const groundMat = new THREE.MeshStandardMaterial({
      color: 0x07100c,
      roughness: 0.96,
      metalness: 0.0,
    });
    const ground = new THREE.Mesh(groundGeo, groundMat);
    ground.position.y = -0.05;
    this.gardenGroup.add(ground);
  }

  _initLights() {
    const hemi = new THREE.HemisphereLight(0xb8d4ff, 0x1e2e24, 1.05);
    this.scene.add(hemi);

    const dir = new THREE.DirectionalLight(0xfff1e0, 1.2);
    dir.position.set(16, 34, 20);
    this.scene.add(dir);

    const rim = new THREE.DirectionalLight(0xf9a8d4, 0.35);
    rim.position.set(-18, 14, -16);
    this.scene.add(rim);
  }

  _initStarfield() {
    const count = 1600;
    const positions = new Float32Array(count * 3);
    const seeds = new Float32Array(count);

    for (let i = 0; i < count; i++) {
      const r = randomRange(52, 115);
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(randomRange(-0.2, 1.0));
      positions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      positions[i * 3 + 1] = r * Math.cos(phi) + 8;
      positions[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
      seeds[i] = Math.random() * 100;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 1));

    this.starUniforms = {
      uTime: { value: 0 },
      uAlpha: { value: 0.25 },
      uPixelRatio: { value: this.dpr },
    };

    const mat = new THREE.ShaderMaterial({
      uniforms: this.starUniforms,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: `
        attribute float aSeed;
        uniform float uTime;
        uniform float uPixelRatio;
        varying float vTwinkle;
        void main() {
          vTwinkle = 0.45 + 0.55 * sin(uTime * 1.8 + aSeed);
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_PointSize = (1.5 + vTwinkle * 1.3) * uPixelRatio * (55.0 / -mv.z);
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: `
        uniform float uAlpha;
        varying float vTwinkle;
        void main() {
          float d = length(gl_PointCoord - 0.5);
          if (d > 0.5) discard;
          float a = smoothstep(0.5, 0.05, d) * vTwinkle * uAlpha;
          gl_FragColor = vec4(0.88, 0.93, 1.0, a);
        }
      `,
    });

    this.stars = new THREE.Points(geo, mat);
    this.scene.add(this.stars);
  }

  _initGardenFlowers() {
    this.flowerUniforms = {
      uTime: { value: 0 },
      uFade: { value: 1.0 },
    };

    this.petalTextures = {
      waterlily: createPetalTexture('waterlily'),
      daisy: createPetalTexture('daisy'),
      cornflower: createPetalTexture('cornflower'),
      rose: createPetalTexture('rose'),
    };

    const makeFlowerMaterial = (tex) => {
      const mat = new THREE.MeshStandardMaterial({
        map: tex,
        vertexColors: true,
        roughness: 0.62,
        metalness: 0.02,
        alphaTest: 0.14,
        side: THREE.DoubleSide,
        transparent: true,
      });
      mat.onBeforeCompile = (shader) => {
        shader.uniforms.uTime = this.flowerUniforms.uTime;
        shader.uniforms.uFade = this.flowerUniforms.uFade;
        shader.vertexShader =
          `
          attribute float aSeed;
          uniform float uTime;
          varying float vTwinkle;
        ` + shader.vertexShader;

        shader.vertexShader = shader.vertexShader.replace(
          '#include <begin_vertex>',
          `
          #include <begin_vertex>
          float sway = sin(uTime * 1.35 + aSeed * 6.2831) * 0.08 * position.y;
          transformed.x += sway;
          vTwinkle = 0.85 + 0.15 * sin(uTime * 3.0 + aSeed * 19.0);
        `
        );

        shader.fragmentShader =
          `
          uniform float uFade;
          varying float vTwinkle;
        ` + shader.fragmentShader;

        shader.fragmentShader = shader.fragmentShader.replace(
          '#include <dithering_fragment>',
          `
          gl_FragColor.rgb *= (0.9 + 0.15 * vTwinkle);
          gl_FragColor.a *= uFade;
          if (gl_FragColor.a < 0.02) discard;
          #include <dithering_fragment>
        `
        );
      };
      return mat;
    };

    // 8 distinct botanical species + buds
    const speciesConfigs = [
      { key: 'waterlily', geo: createWaterLilyGeometry(), tex: this.petalTextures.waterlily, max: 600 },
      { key: 'daisy', geo: createDaisyGeometry(), tex: this.petalTextures.daisy, max: 900 },
      { key: 'geranium', geo: createGeraniumGeometry(), tex: this.petalTextures.rose, max: 650 },
      { key: 'cornflower', geo: createCornflowerGeometry(), tex: this.petalTextures.cornflower, max: 650 },
      { key: 'lavender', geo: createLavenderGeometry(), tex: this.petalTextures.rose, max: 550 },
      { key: 'rose', geo: createRoseGeometry(), tex: this.petalTextures.rose, max: 650 },
      { key: 'peony', geo: createPeonyGeometry(), tex: this.petalTextures.rose, max: 550 },
      { key: 'bud', geo: createFlowerBudGeometry(), tex: this.petalTextures.rose, max: 400 },
    ];

    const meshes = speciesConfigs.map((cfg) => ({
      ...cfg,
      mesh: new THREE.InstancedMesh(cfg.geo, makeFlowerMaterial(cfg.tex), cfg.max),
      seeds: new Float32Array(cfg.max),
      count: 0,
    }));

    const stemMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.78,
      side: THREE.DoubleSide,
      transparent: true,
    });
    stemMat.onBeforeCompile = (shader) => {
      shader.uniforms.uFade = this.flowerUniforms.uFade;
      shader.fragmentShader = `uniform float uFade;\n` + shader.fragmentShader;
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <dithering_fragment>',
        `
        gl_FragColor.a *= uFade;
        if (gl_FragColor.a < 0.02) discard;
        #include <dithering_fragment>
      `
      );
    };
    const stemMesh = new THREE.InstancedMesh(createStemGeometry(), stemMat, HEART_TOTAL);

    const dummy = new THREE.Object3D();
    const color = new THREE.Color();
    this.flowerOrigins = [];

    for (let i = 0; i < HEART_TOTAL; i++) {
      const isBorder = i < 660;
      const t = isBorder
        ? (i / 660) * Math.PI * 2 + randomRange(-0.04, 0.04)
        : Math.random() * Math.PI * 2;
      const radial = isBorder ? randomRange(0.95, 1.03) : Math.sqrt(Math.random()) * 0.94;
      const pt = heartPoint(t, 1.05, radial);
      const x = pt.x + randomRange(-0.45, 0.45);
      const z = pt.z + randomRange(-0.45, 0.45);
      const h = isBorder ? randomRange(0.9, 1.65) : randomRange(0.85, 2.65);
      const fScale = isBorder ? randomRange(0.5, 0.78) : randomRange(0.42, 0.85);
      const seed = Math.random();

      dummy.position.set(x, 0, z);
      dummy.rotation.set(randomRange(-0.06, 0.06), randomRange(0, Math.PI * 2), randomRange(-0.06, 0.06));
      dummy.scale.set(fScale * 1.1, h, fScale * 1.1);
      dummy.updateMatrix();
      stemMesh.setMatrixAt(i, dummy.matrix);

      dummy.position.set(x, h, z);
      dummy.rotation.set(randomRange(-0.22, 0.22), randomRange(0, Math.PI * 2), randomRange(-0.22, 0.22));
      dummy.scale.setScalar(fScale);
      dummy.updateMatrix();

      let spIdx;
      if (isBorder) {
        spIdx = i % 3 === 0 ? 0 : 1;
        color.setHex(0xffffff);
      } else {
        spIdx = i % meshes.length;
        const key = meshes[spIdx].key;
        if (key === 'waterlily') color.setHex(0xffffff);
        else if (key === 'daisy') color.setHex(Math.random() < 0.7 ? 0xffffff : 0xfef08a);
        else if (key === 'geranium') color.setHex(Math.random() < 0.8 ? 0xef4444 : 0xf43f5e);
        else if (key === 'cornflower') color.setHex(Math.random() < 0.8 ? 0x3b82f6 : 0x6366f1);
        else if (key === 'lavender') color.setHex(Math.random() < 0.75 ? 0xa855f7 : 0xc084fc);
        else if (key === 'rose') color.setHex(Math.random() < 0.5 ? 0xf43f5e : 0xf472b6);
        else if (key === 'peony') color.setHex(Math.random() < 0.5 ? 0xf9a8d4 : 0xfb7185);
        else color.setHex(MEADOW_PALETTE[i % MEADOW_PALETTE.length]);
      }

      this.flowerOrigins.push({ x, y: h, z, color: color.clone() });

      let target = meshes[spIdx];
      if (target.count >= target.max) {
        target = meshes.find((m) => m.count < m.max) || target;
      }
      if (target.count < target.max) {
        target.mesh.setMatrixAt(target.count, dummy.matrix);
        target.mesh.setColorAt(target.count, color);
        target.seeds[target.count] = seed;
        target.count++;
      }
    }

    stemMesh.frustumCulled = false;
    stemMesh.instanceMatrix.needsUpdate = true;
    this.gardenGroup.add(stemMesh);

    for (const m of meshes) {
      m.geo.setAttribute('aSeed', new THREE.InstancedBufferAttribute(m.seeds, 1));
      m.mesh.count = m.count;
      m.mesh.frustumCulled = false;
      m.mesh.instanceMatrix.needsUpdate = true;
      if (m.mesh.instanceColor) m.mesh.instanceColor.needsUpdate = true;
      this.gardenGroup.add(m.mesh);
    }
  }

  _initSurroundingTrees() {
    const trunkMat = new THREE.MeshStandardMaterial({
      color: 0x3d2817,
      roughness: 0.92,
      transparent: true,
    });
    const canopyMat = new THREE.MeshStandardMaterial({
      vertexColors: false,
      roughness: 0.85,
      transparent: true,
    });

    for (const mat of [trunkMat, canopyMat]) {
      mat.onBeforeCompile = (shader) => {
        shader.uniforms.uFade = this.flowerUniforms.uFade;
        shader.fragmentShader = `uniform float uFade;\n` + shader.fragmentShader;
        shader.fragmentShader = shader.fragmentShader.replace(
          '#include <dithering_fragment>',
          `
          gl_FragColor.a *= uFade;
          if (gl_FragColor.a < 0.02) discard;
          #include <dithering_fragment>
        `
        );
      };
    }

    const trunkMesh = new THREE.InstancedMesh(createTreeTrunkGeometry(), trunkMat, TREE_COUNT);
    const canopyMesh = new THREE.InstancedMesh(createTreeCanopyGeometry(), canopyMat, TREE_COUNT);

    const dummy = new THREE.Object3D();
    const foliageColors = [0x144528, 0x1b5e36, 0x226b3e, 0x113820];
    const col = new THREE.Color();

    let placed = 0;
    let attempts = 0;
    while (placed < TREE_COUNT && attempts < 2000) {
      attempts++;
      const angle = Math.random() * Math.PI * 2;
      const dist = randomRange(17.5, 44.0);
      const x = Math.cos(angle) * dist;
      const z = Math.sin(angle) * dist;

      if (!isOutsideHeart(x, z, 1.05, 3.0)) continue;

      const scaleH = randomRange(0.95, 2.25);
      const scaleW = randomRange(0.85, 1.55);

      dummy.position.set(x, 0, z);
      dummy.rotation.set(randomRange(-0.04, 0.04), randomRange(0, Math.PI * 2), randomRange(-0.04, 0.04));
      dummy.scale.set(scaleW, scaleH, scaleW);
      dummy.updateMatrix();

      trunkMesh.setMatrixAt(placed, dummy.matrix);
      canopyMesh.setMatrixAt(placed, dummy.matrix);

      col.setHex(foliageColors[placed % foliageColors.length]);
      canopyMesh.setColorAt(placed, col);
      placed++;
    }

    trunkMesh.count = placed;
    canopyMesh.count = placed;
    trunkMesh.frustumCulled = false;
    canopyMesh.frustumCulled = false;
    trunkMesh.instanceMatrix.needsUpdate = true;
    canopyMesh.instanceMatrix.needsUpdate = true;
    if (canopyMesh.instanceColor) canopyMesh.instanceColor.needsUpdate = true;

    this.gardenGroup.add(trunkMesh, canopyMesh);
  }

  _initFallingPetals() {
    const geo = createSingleFallingPetalGeometry();
    const mat = new THREE.MeshStandardMaterial({
      map: this.petalTextures.rose,
      vertexColors: true,
      roughness: 0.58,
      alphaTest: 0.12,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.92,
    });

    this.fallingPetalMat = mat;
    this.fallingPetalMesh = new THREE.InstancedMesh(geo, mat, TOTAL_FALLING_PETALS);
    this.fallingPetalMesh.frustumCulled = false;

    this.fallingPetals = [];
    const color = new THREE.Color();
    this.petalDummy = new THREE.Object3D();

    for (let i = 0; i < FALLING_PETAL_COUNT; i++) {
      const origin = this.flowerOrigins[Math.floor(Math.random() * this.flowerOrigins.length)];
      color.copy(origin.color);
      this.fallingPetalMesh.setColorAt(i, color);

      this.fallingPetals.push({
        ox: origin.x,
        oy: origin.y + randomRange(0.4, 4.5),
        oz: origin.z,
        fallSpeed: randomRange(0.32, 0.72),
        swayAmp: randomRange(0.35, 1.15),
        swayFreq: randomRange(0.9, 1.8),
        spinX: randomRange(0.8, 2.2),
        spinY: randomRange(0.6, 1.8),
        spinZ: randomRange(0.5, 1.6),
        phase: randomRange(0, Math.PI * 2),
        scale: randomRange(0.55, 1.25),
      });
    }

    const textPetalPalette = [0xf9a8d4, 0xffffff, 0xfb7185, 0xd8b4fe, 0xfde68a];
    this.textPetals = [];
    for (let i = 0; i < TEXT_PETAL_COUNT; i++) {
      color.setHex(textPetalPalette[i % textPetalPalette.length]);
      this.fallingPetalMesh.setColorAt(FALLING_PETAL_COUNT + i, color);

      this.textPetals.push({
        rx: randomRange(-10.5, 10.5),
        ryOffset: randomRange(-2.5, 2.8),
        rz: randomRange(1.8, 5.2),
        fallSpeed: randomRange(0.28, 0.62),
        driftSide: randomRange(-1.6, 1.6),
        swayAmp: randomRange(0.35, 0.95),
        swayFreq: randomRange(0.8, 1.6),
        spinX: randomRange(0.7, 1.9),
        spinY: randomRange(0.5, 1.5),
        spinZ: randomRange(0.4, 1.4),
        phase: randomRange(0, Math.PI * 2),
        scale: randomRange(0.38, 0.88),
      });
    }

    if (this.fallingPetalMesh.instanceColor) {
      this.fallingPetalMesh.instanceColor.needsUpdate = true;
    }
    this.scene.add(this.fallingPetalMesh);
  }

  _initButterflies() {
    this.bDummy = new THREE.Object3D();
    this.bWingDummy = new THREE.Object3D();
    this.bTempMat = new THREE.Matrix4();

    // 1. Crisp 3D calligraphy greeting butterflies (3,500) forming "Happy New Year / Binduuuuuuuuuu ❤️"
    const pixelTex = createPixelButterflyTexture();
    const greetRightGeo = new THREE.PlaneGeometry(0.46, 0.56);
    greetRightGeo.rotateX(-Math.PI * 0.5);
    greetRightGeo.translate(0.23, 0, 0);

    const greetLeftGeo = new THREE.PlaneGeometry(0.46, 0.56);
    greetLeftGeo.rotateX(-Math.PI * 0.5);
    greetLeftGeo.scale(-1, 1, 1);
    greetLeftGeo.translate(-0.23, 0, 0);

    const greetMat = new THREE.MeshBasicMaterial({
      map: pixelTex,
      alphaTest: 0.12,
      transparent: true,
      opacity: 0.97,
      side: THREE.DoubleSide,
    });

    this.greetingRightMesh = new THREE.InstancedMesh(greetRightGeo, greetMat, GREETING_BUTTERFLIES);
    this.greetingLeftMesh = new THREE.InstancedMesh(greetLeftGeo, greetMat, GREETING_BUTTERFLIES);
    this.greetingRightMesh.frustumCulled = false;
    this.greetingLeftMesh.frustumCulled = false;
    this.scene.add(this.greetingRightMesh, this.greetingLeftMesh);

    const syncTargets = buildButterflyGreetingTargets(GREETING_BUTTERFLIES);
    const heartColor = new THREE.Color(0xf43f5e);
    const col = new THREE.Color();

    this.greetingLetters = [];
    for (let i = 0; i < GREETING_BUTTERFLIES; i++) {
      col.setHex(BUTTERFLY_PALETTE[i % BUTTERFLY_PALETTE.length]);
      const gt = syncTargets.length > 0 ? syncTargets[i % syncTargets.length] : null;
      if (gt && gt.isHeart) {
        this.greetingRightMesh.setColorAt(i, heartColor);
        this.greetingLeftMesh.setColorAt(i, heartColor);
      } else {
        this.greetingRightMesh.setColorAt(i, col);
        this.greetingLeftMesh.setColorAt(i, col);
      }

      const homeFlower = this.flowerOrigins[Math.floor(Math.random() * this.flowerOrigins.length)];
      this.greetingLetters.push({
        homeFlower,
        origColor: col.clone(),
        isHeart: gt ? gt.isHeart : false,
        gx: gt ? gt.x : randomRange(-11, 11),
        gy: gt ? gt.y : randomRange(13, 21),
        gz: gt ? gt.z : 1.8,
        scatterVx: randomRange(-6.2, 6.2),
        scatterVy: randomRange(5.0, 12.5),
        scatterVz: randomRange(-4.0, 4.0),
        angle: randomRange(0, Math.PI * 2),
        flapSpeed: randomRange(8.0, 13.0),
        phase: randomRange(0, Math.PI * 2),
        letterScale: randomRange(0.22, 0.285),
      });
    }
    if (this.greetingRightMesh.instanceColor) this.greetingRightMesh.instanceColor.needsUpdate = true;
    if (this.greetingLeftMesh.instanceColor) this.greetingLeftMesh.instanceColor.needsUpdate = true;

    // 2. Colourful glowing butterflies (340) across ALL scenes, transitions, portrait & text perches
    const glowWingTex = createGlowingButterflyWingTexture();
    const showRightGeo = new THREE.PlaneGeometry(0.48, 0.58);
    showRightGeo.rotateX(-Math.PI * 0.5);
    showRightGeo.translate(0.24, 0, 0);

    const showLeftGeo = new THREE.PlaneGeometry(0.48, 0.58);
    showLeftGeo.rotateX(-Math.PI * 0.5);
    showLeftGeo.scale(-1, 1, 1);
    showLeftGeo.translate(-0.24, 0, 0);

    this.butterflyGlowUniforms = {
      uTime: { value: 0 },
    };

    const showMat = new THREE.MeshBasicMaterial({
      map: glowWingTex,
      alphaTest: 0.08,
      transparent: true,
      opacity: 0.96,
      side: THREE.DoubleSide,
    });
    showMat.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = this.butterflyGlowUniforms.uTime;
      shader.vertexShader =
        `
        attribute float aGlowSeed;
        uniform float uTime;
        varying float vShimmer;
      ` + shader.vertexShader;
      shader.vertexShader = shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
        #include <begin_vertex>
        vShimmer = 0.72 + 0.28 * sin(uTime * 4.2 + aGlowSeed * 6.2831);
      `
      );
      shader.fragmentShader =
        `
        varying float vShimmer;
      ` + shader.fragmentShader;
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <tonemapping_fragment>',
        `
        float coreBoost = smoothstep(0.95, 0.15, vMapUv.x);
        outgoingLight *= (1.14 + 0.24 * vShimmer + 0.20 * coreBoost);
        #include <tonemapping_fragment>
      `
      );
    };

    const glowSeeds = new Float32Array(SHOW_BUTTERFLIES);
    for (let i = 0; i < SHOW_BUTTERFLIES; i++) glowSeeds[i] = Math.random();
    showRightGeo.setAttribute('aGlowSeed', new THREE.InstancedBufferAttribute(glowSeeds, 1));
    showLeftGeo.setAttribute('aGlowSeed', new THREE.InstancedBufferAttribute(glowSeeds, 1));

    this.showRightMesh = new THREE.InstancedMesh(showRightGeo, showMat, SHOW_BUTTERFLIES);
    this.showLeftMesh = new THREE.InstancedMesh(showLeftGeo, showMat, SHOW_BUTTERFLIES);
    this.showRightMesh.frustumCulled = false;
    this.showLeftMesh.frustumCulled = false;
    this.scene.add(this.showRightMesh, this.showLeftMesh);

    // 3. Soft additive fairy-glow aura points trailing each glowing butterfly
    const auraPositions = new Float32Array(SHOW_BUTTERFLIES * 3);
    const auraColors = new Float32Array(SHOW_BUTTERFLIES * 3);
    const auraSizes = new Float32Array(SHOW_BUTTERFLIES);
    const auraSeeds = new Float32Array(SHOW_BUTTERFLIES);

    const auraGeo = new THREE.BufferGeometry();
    auraGeo.setAttribute('position', new THREE.BufferAttribute(auraPositions, 3));
    auraGeo.setAttribute('aColor', new THREE.BufferAttribute(auraColors, 3));
    auraGeo.setAttribute('aSize', new THREE.BufferAttribute(auraSizes, 1));
    auraGeo.setAttribute('aSeed', new THREE.BufferAttribute(auraSeeds, 1));

    this.butterflyAuraUniforms = {
      uTime: { value: 0 },
      uPixelRatio: { value: this.dpr },
    };

    const auraMat = new THREE.ShaderMaterial({
      uniforms: this.butterflyAuraUniforms,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: `
        attribute vec3 aColor;
        attribute float aSize;
        attribute float aSeed;
        uniform float uTime;
        uniform float uPixelRatio;
        varying vec3 vColor;
        varying float vPulse;
        void main() {
          vColor = aColor;
          vPulse = 0.65 + 0.35 * sin(uTime * 4.5 + aSeed);
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_PointSize = clamp(aSize * vPulse * uPixelRatio * (180.0 / max(1.0, -mv.z)), 4.0, 42.0);
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: `
        varying vec3 vColor;
        varying float vPulse;
        void main() {
          float d = length(gl_PointCoord - 0.5);
          if (d > 0.5) discard;
          float halo = pow(smoothstep(0.5, 0.0, d), 2.2) * 0.42 * vPulse;
          gl_FragColor = vec4(vColor, halo);
        }
      `,
    });

    this.butterflyAuraPoints = new THREE.Points(auraGeo, auraMat);
    this.butterflyAuraPoints.frustumCulled = false;
    this.scene.add(this.butterflyAuraPoints);

    // Safe landing perches specifically on Binduuuuuuuuuu's saree pleats, gold border, shoulders, lower hair drape, and outer framing walls
    // (Strictly away from her face, bindi, eyes, jhumka earring, nose, and smile)
    const safePerches = [
      // Pink saree pleats, gold border & left shoulder
      [-3.24, 13.24, 0.44],
      [-3.73, 11.28, 0.44],
      [-1.99, 11.00, 0.44],
      [-0.75, 9.88, 0.44],
      [-1.49, 12.96, 0.44],
      // Right black sleeve, shoulder & forearm
      [5.72, 14.08, 0.44],
      [8.21, 10.30, 0.44],
      // Flowing lower dark hair drape (well below chin)
      [3.48, 13.52, 0.44],
      [2.99, 11.28, 0.44],
      // Soft outer background wall corners framing her portrait
      [-8.96, 19.96, 0.44],
      [-7.96, 15.76, 0.44],
      [-8.71, 11.56, 0.44],
      [8.46, 19.68, 0.44],
      [8.71, 15.76, 0.44],
    ];

    this.showButterflies = [];
    const roleCounts = {
      gardenVisitor: 0,
      heartBorder: 0,
      portraitPercher: 0,
      pair: 0,
      sideAndVortex: 0,
      foreground: 0,
      approacher: 0,
      finaleLetter: 0,
      finaleOrbit: 0,
    };

    for (let i = 0; i < SHOW_BUTTERFLIES; i++) {
      col.setHex(BUTTERFLY_PALETTE[i % BUTTERFLY_PALETTE.length]);
      this.showRightMesh.setColorAt(i, col);
      this.showLeftMesh.setColorAt(i, col);

      auraColors[i * 3] = col.r;
      auraColors[i * 3 + 1] = col.g;
      auraColors[i * 3 + 2] = col.b;
      auraSeeds[i] = randomRange(0, 100);

      // Assign distinct natural roles across scenes (520 glowing butterflies total)
      let role = 'finaleOrbit';
      if (i < 72) role = 'gardenVisitor'; // 72: lands/hops between flowers -> greeting letters -> portrait perches
      else if (i < 128) role = 'heartBorder'; // 56: dances along heart border -> greeting edge -> portrait perches
      else if (i < 156) role = 'portraitPercher'; // 28: meadow flower perchers -> greeting halo -> portrait perches
      else if (i < 228) role = 'pair'; // 72 (36 romantic dancing pairs across all scenes!)
      else if (i < 292) role = 'sideAndVortex'; // 64: spiral dive + greeting dancers + swirling vortex + Scene 4 ring
      else if (i < 348) role = 'foreground'; // 56: vibrant larger foreground beauties across garden, greeting & ending
      else if (i < 396) role = 'approacher'; // 48: depth glides framing garden, greeting & portrait
      else if (i < 432) role = 'finaleLetter'; // 36: tiny jewel butterflies landing on & dancing around "every flower led me to you"
      else role = 'finaleOrbit'; // 88: ambient flyers filling garden, greeting perimeter & ending scene

      const roleIndex = roleCounts[role]++;
      const homeFlower = this.flowerOrigins[Math.floor(Math.random() * this.flowerOrigins.length)];
      const nextFlower = this.flowerOrigins[Math.floor(Math.random() * this.flowerOrigins.length)];
      const heartT = role === 'heartBorder' ? (roleIndex / 56) * Math.PI * 2 : 0;
      const perchA = safePerches[i % safePerches.length];
      const perchB = safePerches[(i + 7) % safePerches.length];

      const isTinyFinale = role === 'finaleLetter';
      const isForeground = role === 'foreground';
      const scale = isForeground
        ? randomRange(0.76, 1.18)
        : isTinyFinale
          ? randomRange(0.24, 0.35)
          : randomRange(0.42, 0.78);

      auraSizes[i] = scale * 1.15;

      this.showButterflies.push({
        role,
        roleIndex,
        homeFlower,
        nextFlower,
        heartT,
        perchA,
        perchB,
        pairId: role === 'pair' ? Math.floor(roleIndex / 2) : -1,
        pairMember: role === 'pair' ? roleIndex % 2 : 0,
        vortexAngle: Math.atan2(homeFlower.z, homeFlower.x) + randomRange(-0.5, 0.5),
        vortexRadius: randomRange(3.2, 14.5),
        vortexHeight: randomRange(7.5, 22.0),
        vortexSpeed: randomRange(1.1, 2.0),
        angle: randomRange(0, Math.PI * 2),
        radius: randomRange(3.5, 16.5),
        orbitRadius: randomRange(7.8, 16.2),
        speed: randomRange(0.32, 0.78) * (Math.random() < 0.5 ? 1 : -1),
        flapSpeed: randomRange(7.8, 13.0),
        phase: randomRange(0, Math.PI * 2),
        yOffset: randomRange(-6.5, 8.5),
        scale,
        greetingTargetIdx: (i * 71 + 13) % GREETING_BUTTERFLIES,
        greetingTargetIdx2: (i * 137 + 491) % GREETING_BUTTERFLIES,
      });
    }

    if (this.showRightMesh.instanceColor) this.showRightMesh.instanceColor.needsUpdate = true;
    if (this.showLeftMesh.instanceColor) this.showLeftMesh.instanceColor.needsUpdate = true;
    auraGeo.attributes.aColor.needsUpdate = true;
    auraGeo.attributes.aSize.needsUpdate = true;
    auraGeo.attributes.aSeed.needsUpdate = true;

    // Async update once fonts finish loading so "Happy New Year / Binduuuuuuuuuu ❤️" uses true Alex Brush calligraphy
    loadButterflyGreetingTargets(GREETING_BUTTERFLIES).then((targets) => {
      if (!targets || targets.length === 0) return;
      const hCol = new THREE.Color(0xf43f5e);
      for (let i = 0; i < GREETING_BUTTERFLIES; i++) {
        const gt = targets[i % targets.length];
        const gl = this.greetingLetters[i];
        gl.gx = gt.x;
        gl.gy = gt.y;
        gl.gz = gt.z;
        gl.isHeart = gt.isHeart;
        if (gt.isHeart) {
          this.greetingRightMesh.setColorAt(i, hCol);
          this.greetingLeftMesh.setColorAt(i, hCol);
        } else {
          this.greetingRightMesh.setColorAt(i, gl.origColor);
          this.greetingLeftMesh.setColorAt(i, gl.origColor);
        }
      }
      if (this.greetingRightMesh.instanceColor) this.greetingRightMesh.instanceColor.needsUpdate = true;
      if (this.greetingLeftMesh.instanceColor) this.greetingLeftMesh.instanceColor.needsUpdate = true;
    });
  }

  _initGreetingSparkles() {
    const count = 95;
    const pos = new Float32Array(count * 3);
    const seeds = new Float32Array(count);
    const cols = new Float32Array(count * 3);
    const gold = new THREE.Color(0xfde68a);
    const pink = new THREE.Color(0xf9a8d4);
    const c = new THREE.Color();

    for (let i = 0; i < count; i++) {
      pos[i * 3] = randomRange(-13.5, 13.5);
      pos[i * 3 + 1] = randomRange(13.0, 21.8);
      pos[i * 3 + 2] = randomRange(0.8, 2.2);
      seeds[i] = Math.random() * 100;
      c.copy(i % 2 === 0 ? gold : pink);
      cols[i * 3] = c.r;
      cols[i * 3 + 1] = c.g;
      cols[i * 3 + 2] = c.b;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 1));
    geo.setAttribute('aColor', new THREE.BufferAttribute(cols, 3));

    this.greetingSparkleUniforms = {
      uTime: { value: 0 },
      uAlpha: { value: 0 },
      uPixelRatio: { value: this.dpr },
    };

    const mat = new THREE.ShaderMaterial({
      uniforms: this.greetingSparkleUniforms,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: `
        attribute float aSeed;
        attribute vec3 aColor;
        uniform float uTime;
        uniform float uPixelRatio;
        varying vec3 vColor;
        varying float vTwinkle;
        void main() {
          vColor = aColor;
          vTwinkle = pow(0.5 + 0.5 * sin(uTime * 3.8 + aSeed), 3.0);
          vec3 p = position;
          p.y += sin(uTime * 1.1 + aSeed) * 0.25;
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          gl_PointSize = (2.4 + vTwinkle * 4.5) * uPixelRatio * (30.0 / -mv.z);
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: `
        uniform float uAlpha;
        varying vec3 vColor;
        varying float vTwinkle;
        void main() {
          vec2 uv = abs(gl_PointCoord - 0.5);
          float star = max(0.0, 1.0 - (uv.x * 4.5 + uv.y * 4.5));
          float cross = max(0.0, 1.0 - min(uv.x, uv.y) * 9.0) * max(0.0, 1.0 - length(uv) * 2.2);
          float a = clamp(star + cross, 0.0, 1.0) * vTwinkle * uAlpha;
          if (a < 0.02) discard;
          gl_FragColor = vec4(vColor, a);
        }
      `,
    });

    this.greetingSparkles = new THREE.Points(geo, mat);
    this.greetingSparkles.frustumCulled = false;
    this.scene.add(this.greetingSparkles);
  }

  _initFinaleSparkles() {
    const count = 65;
    const pos = new Float32Array(count * 3);
    const seeds = new Float32Array(count);
    const cols = new Float32Array(count * 3);
    const gold = new THREE.Color(0xfde68a);
    const ivory = new THREE.Color(0xfffbeb);
    const c = new THREE.Color();

    for (let i = 0; i < count; i++) {
      pos[i * 3] = randomRange(-9.5, 9.5);
      pos[i * 3 + 1] = randomRange(4.0, 6.4);
      pos[i * 3 + 2] = randomRange(3.2, 6.0);
      seeds[i] = Math.random() * 100;
      c.copy(i % 2 === 0 ? gold : ivory);
      cols[i * 3] = c.r;
      cols[i * 3 + 1] = c.g;
      cols[i * 3 + 2] = c.b;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 1));
    geo.setAttribute('aColor', new THREE.BufferAttribute(cols, 3));

    this.finaleSparkleUniforms = {
      uTime: { value: 0 },
      uAlpha: { value: 0 },
      uPixelRatio: { value: this.dpr },
    };

    const mat = this.greetingSparkles.material.clone();
    mat.uniforms = this.finaleSparkleUniforms;

    this.finaleSparkles = new THREE.Points(geo, mat);
    this.finaleSparkles.frustumCulled = false;
    this.scene.add(this.finaleSparkles);
  }

  _initAudio() {
    this.audio = new RomanticAudioEngine();
    const pill = document.getElementById('audio-pill');
    const toggleBtn = document.getElementById('audio-toggle');
    const volSlider = document.getElementById('audio-volume');
    const iconEl = document.getElementById('audio-icon');

    const activateAudio = async () => {
      const ok = await this.audio.tryStart();
      if (ok && pill) {
        pill.classList.add('playing');
      }
    };

    activateAudio();
    const onFirstGesture = () => {
      activateAudio();
      window.removeEventListener('pointerdown', onFirstGesture);
      window.removeEventListener('keydown', onFirstGesture);
    };
    window.addEventListener('pointerdown', onFirstGesture);
    window.addEventListener('keydown', onFirstGesture);

    if (toggleBtn) {
      toggleBtn.addEventListener('click', async (e) => {
        e.stopPropagation();
        if (!this.audio.isStarted) {
          await activateAudio();
        } else {
          const muted = this.audio.toggleMute();
          if (iconEl) iconEl.textContent = muted ? '\u266A\u0338' : '\u266A';
        }
      });
    }

    if (volSlider) {
      volSlider.addEventListener('input', (e) => {
        this.audio.setVolume(parseFloat(e.target.value) / 100);
      });
    }
  }

  _initPetalSystem() {
    const positions = new Float32Array(PORTRAIT_COUNT * 3);
    const vortex = new Float32Array(PORTRAIT_COUNT * 4);
    const targets = new Float32Array(PORTRAIT_COUNT * 3);
    const flowerColors = new Float32Array(PORTRAIT_COUNT * 3);
    const portraitColors = new Float32Array(PORTRAIT_COUNT * 3);
    const sizes = new Float32Array(PORTRAIT_COUNT);
    const seeds = new Float32Array(PORTRAIT_COUNT);
    const isEye = new Float32Array(PORTRAIT_COUNT);

    for (let i = 0; i < PORTRAIT_COUNT; i++) {
      const origin = this.flowerOrigins[i % this.flowerOrigins.length];
      positions[i * 3] = origin.x;
      positions[i * 3 + 1] = origin.y;
      positions[i * 3 + 2] = origin.z;

      vortex[i * 4] = Math.atan2(origin.z, origin.x) + randomRange(-0.4, 0.4);
      vortex[i * 4 + 1] = randomRange(2.5, 15.5);
      vortex[i * 4 + 2] = randomRange(6.0, 24.0);
      vortex[i * 4 + 3] = randomRange(1.2, 2.2);

      flowerColors[i * 3] = origin.color.r;
      flowerColors[i * 3 + 1] = origin.color.g;
      flowerColors[i * 3 + 2] = origin.color.b;

      sizes[i] = 0.22;
      seeds[i] = Math.random();
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('aVortex', new THREE.BufferAttribute(vortex, 4));
    geo.setAttribute('aTarget', new THREE.BufferAttribute(targets, 3));
    geo.setAttribute('aFlowerColor', new THREE.BufferAttribute(flowerColors, 3));
    geo.setAttribute('aPortraitColor', new THREE.BufferAttribute(portraitColors, 3));
    geo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
    geo.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 1));
    geo.setAttribute('aIsEye', new THREE.BufferAttribute(isEye, 1));

    this.petalUniforms = {
      uTime: { value: 0 },
      uVortexMix: { value: 0 },
      uPortraitMix: { value: 0 },
      uEyeGlow: { value: 0 },
      uPixelRatio: { value: this.dpr },
    };

    const mat = new THREE.ShaderMaterial({
      uniforms: this.petalUniforms,
      transparent: true,
      depthWrite: false,
      vertexShader: `
        attribute vec4 aVortex;
        attribute vec3 aTarget;
        attribute vec3 aFlowerColor;
        attribute vec3 aPortraitColor;
        attribute float aSize;
        attribute float aSeed;
        attribute float aIsEye;

        uniform float uTime;
        uniform float uVortexMix;
        uniform float uPortraitMix;
        uniform float uEyeGlow;
        uniform float uPixelRatio;

        varying vec3 vColor;
        varying float vAlpha;
        varying float vAngle;

        void main() {
          float spin = aVortex.x + (uTime - 15.4) * aVortex.w;
          float vRad = aVortex.y * (1.0 - 0.35 * uPortraitMix);
          vec3 vortexPos = vec3(
            cos(spin) * vRad,
            mix(position.y, aVortex.z + sin(uTime * 2.0 + aSeed * 12.0) * 0.9, uVortexMix),
            sin(spin) * vRad
          );

          vec3 pos = mix(position, vortexPos, uVortexMix);

          // Gentle breathing wave that keeps facial features & outfit patterns razor-sharp
          vec3 pPos = aTarget;
          pPos.z += sin(aTarget.x * 0.4 + uTime * 1.4) * 0.12 + cos(aTarget.y * 0.35 + uTime * 1.1) * 0.09;
          pPos.y += sin(uTime * 1.0 + aTarget.x * 0.2) * 0.07;

          pos = mix(pos, pPos, uPortraitMix);

          vColor = mix(aFlowerColor, aPortraitColor, smoothstep(0.15, 0.85, uPortraitMix));
          if (aIsEye > 0.5) {
            vColor *= mix(0.96, 1.08, uEyeGlow);
          }

          float vortexSubset = aSeed < 0.22 ? 1.0 : smoothstep(0.18, 0.72, uPortraitMix);
          vAlpha = smoothstep(0.02, 0.25, uVortexMix) * vortexSubset * mix(0.76, 1.0, uPortraitMix);
          vAngle = aSeed * 6.2831 + uTime * (1.0 - uPortraitMix) * 1.4;

          vec4 mv = modelViewMatrix * vec4(pos, 1.0);
          float worldSize = mix(0.22, aSize * 1.24, uPortraitMix);
          gl_PointSize = clamp(worldSize * uPixelRatio * (520.0 / -mv.z), 1.4, 17.5);
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: `
        varying vec3 vColor;
        varying float vAlpha;
        varying float vAngle;

        void main() {
          vec2 uv = gl_PointCoord - 0.5;
          float c = cos(vAngle);
          float s = sin(vAngle);
          vec2 ruv = vec2(uv.x * c - uv.y * s, uv.x * s + uv.y * c);

          ruv.x *= 1.4;
          float d = length(ruv);
          if (d > 0.5 || vAlpha <= 0.01) discard;

          float soft = smoothstep(0.49, 0.20, d);
          gl_FragColor = vec4(vColor, soft * vAlpha * 0.96);
        }
      `,
    });

    this.petalPoints = new THREE.Points(geo, mat);
    this.petalPoints.frustumCulled = false;
    this.scene.add(this.petalPoints);

    loadPortraitPetals(PORTRAIT_COUNT).then((list) => {
      if (!list || list.length === 0) return;
      const tAttr = geo.attributes.aTarget;
      const cAttr = geo.attributes.aPortraitColor;
      const sAttr = geo.attributes.aSize;
      const eAttr = geo.attributes.aIsEye;

      for (let i = 0; i < PORTRAIT_COUNT; i++) {
        const pt = list[i % list.length];
        tAttr.setXYZ(i, pt.tx, pt.ty, pt.tz);
        cAttr.setXYZ(i, pt.r, pt.g, pt.b);
        sAttr.setX(i, pt.size);
        eAttr.setX(i, pt.isEye);
      }

      tAttr.needsUpdate = true;
      cAttr.needsUpdate = true;
      sAttr.needsUpdate = true;
      eAttr.needsUpdate = true;
    });
  }

  _buildFinaleText() {
    // Keep text as a continuous text node so romantic handwritten calligraphy strokes stay 100% connected
    this.finaleEl.textContent = FINALE_MESSAGE;
    this.finaleEl.style.setProperty('--reveal', '0%');
    this._measureFinaleLetterAnchors();
  }

  /**
   * Read-only Range measurement on the continuous calligraphy text node to locate
   * upper-stroke anchor points on specific letters for resting and dancing butterflies.
   */
  _measureFinaleLetterAnchors() {
    const textNode = this.finaleEl.firstChild;
    if (!textNode || textNode.nodeType !== Node.TEXT_NODE) return;

    // Graceful glyph crests across "every flower led me to you" without covering letter interiors:
    // 0:'e', 4:'y', 6:'f', 7:'l', 10:'e', 13:'l', 15:'d', 17:'m', 20:'t', 23:'y', 25:'u'
    const targetIndices = [
      { idx: 0, yFrac: 0.28 },
      { idx: 4, yFrac: 0.28 },
      { idx: 6, yFrac: 0.14 },
      { idx: 7, yFrac: 0.14 },
      { idx: 10, yFrac: 0.28 },
      { idx: 13, yFrac: 0.14 },
      { idx: 15, yFrac: 0.14 },
      { idx: 17, yFrac: 0.28 },
      { idx: 20, yFrac: 0.15 },
      { idx: 23, yFrac: 0.28 },
      { idx: 25, yFrac: 0.28 },
    ];
    const anchors = [];
    const range = document.createRange();

    for (const item of targetIndices) {
      if (item.idx >= FINALE_MESSAGE.length) continue;
      range.setStart(textNode, item.idx);
      range.setEnd(textNode, item.idx + 1);
      const rect = range.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) continue;

      const cx = rect.left + rect.width * 0.52;
      const cy = rect.top + rect.height * item.yFrac;
      anchors.push({
        ndcX: (cx / this.width) * 2 - 1,
        ndcY: -(cy / this.height) * 2 + 1,
      });
    }

    if (anchors.length > 0) {
      this.finaleScreenAnchors = anchors;
      this.finaleAnchorsReady = true;
    }
  }

  /**
   * Projects cached DOM letter screen coordinates onto a plane in front of the camera
   * so butterflies perched on "every flower led me to you" remain pixel-locked on desktop & mobile.
   */
  _projectFinaleAnchor(anchorIdx, planeZ = 4.2) {
    if (!this.finaleAnchorsReady || this.finaleScreenAnchors.length === 0) {
      return { x: (anchorIdx - 4.5) * 1.4, y: 4.5, z: planeZ };
    }
    const a = this.finaleScreenAnchors[anchorIdx % this.finaleScreenAnchors.length];
    this.projTemp.set(a.ndcX, a.ndcY, 0.5).unproject(this.camera);
    this.rayDirTemp.copy(this.projTemp).sub(this.camera.position).normalize();
    const denom = Math.abs(this.rayDirTemp.z) > 0.001 ? this.rayDirTemp.z : -1;
    const dist = (planeZ - this.camera.position.z) / denom;
    return {
      x: this.camera.position.x + this.rayDirTemp.x * dist,
      y: this.camera.position.y + this.rayDirTemp.y * dist,
      z: planeZ,
    };
  }

  _updateFallingPetals(t, meadowFade) {
    const greetingActive = t >= 9.4 && t <= 16.0;
    const finaleActive = t >= 20.6;
    const showTextPetals = greetingActive || finaleActive;
    const showMeadowPetals = meadowFade > 0.02;

    this.fallingPetalMesh.visible = showMeadowPetals || showTextPetals;
    if (!this.fallingPetalMesh.visible) return;

    let activeCount = 0;

    if (showMeadowPetals) {
      this.fallingPetalMat.opacity = 0.92 * meadowFade;
      for (let i = 0; i < FALLING_PETAL_COUNT; i++) {
        const p = this.fallingPetals[i];
        const cycle = ((t * p.fallSpeed + p.phase) % 5.5) / 5.5;
        const y = p.oy * (1 - cycle) + 0.08;
        const x = p.ox + Math.sin(t * p.swayFreq + p.phase) * p.swayAmp + cycle * 0.9;
        const z = p.oz + Math.cos(t * p.swayFreq * 0.8 + p.phase) * p.swayAmp * 0.7;

        this.petalDummy.position.set(x, y, z);
        this.petalDummy.rotation.set(t * p.spinX + p.phase, t * p.spinY + p.phase, t * p.spinZ);
        this.petalDummy.scale.setScalar(p.scale);
        this.petalDummy.updateMatrix();
        this.fallingPetalMesh.setMatrixAt(activeCount++, this.petalDummy.matrix);
      }
    }

    if (showTextPetals) {
      const textFade = greetingActive
        ? smoothstep(9.4, 10.6, t) * (1.0 - smoothstep(15.0, 16.0, t))
        : smoothstep(20.6, 22.0, t);
      if (!showMeadowPetals) {
        this.fallingPetalMat.opacity = 0.88 * textFade;
      }

      const baseY = greetingActive ? 18.2 : 6.4;
      const fallDist = greetingActive ? 7.5 : 5.2;

      for (let i = 0; i < TEXT_PETAL_COUNT; i++) {
        const p = this.textPetals[i];
        const cycle = ((t * p.fallSpeed + p.phase) % 4.5) / 4.5;
        const sideFloat = Math.sin(cycle * Math.PI) * p.driftSide;
        const x = p.rx + sideFloat + Math.sin(t * p.swayFreq + p.phase) * p.swayAmp;
        const y = baseY + p.ryOffset - cycle * fallDist;
        const z = p.rz + Math.cos(t * p.swayFreq * 0.8 + p.phase) * 0.55;

        this.petalDummy.position.set(x, y, z);
        this.petalDummy.rotation.set(t * p.spinX + p.phase, t * p.spinY + p.phase, t * p.spinZ);
        this.petalDummy.scale.setScalar(p.scale * (0.65 + 0.35 * textFade));
        this.petalDummy.updateMatrix();
        this.fallingPetalMesh.setMatrixAt(FALLING_PETAL_COUNT + i, this.petalDummy.matrix);
      }
      if (!showMeadowPetals) {
        for (let i = 0; i < TEXT_PETAL_COUNT; i++) {
          this.fallingPetalMesh.getMatrixAt(FALLING_PETAL_COUNT + i, this.petalDummy.matrix);
          this.fallingPetalMesh.setMatrixAt(i, this.petalDummy.matrix);
        }
        activeCount = TEXT_PETAL_COUNT;
      } else {
        activeCount = TOTAL_FALLING_PETALS;
      }
    }

    this.fallingPetalMesh.count = activeCount;
    this.fallingPetalMesh.instanceMatrix.needsUpdate = true;
  }

  _updateCamera(t) {
    // Responsive framing so greeting & portrait stay large, centered, and unclipped on desktop & mobile
    const greetingZ = this.camera.aspect < 1.45
      ? Math.min(76, 29.0 * (1.45 / Math.max(0.42, this.camera.aspect)))
      : 28.5;
    const portraitZ = Math.max(
      22.5,
      Math.min(76, 32.0 / Math.max(0.42, this.camera.aspect))
    );

    if (t < 4.2) {
      const diveT = easeInOutCubic(smoothstep(1.0, 4.2, t));
      const angle = diveT * Math.PI * 2;
      const radius = 3.0 + Math.sin(diveT * Math.PI) * 11.5;

      const x = Math.sin(angle) * radius * (1 - diveT * 0.65) + diveT * 2.5;
      const y = 52.0 * (1 - diveT) + 4.4 * diveT;
      const z = Math.cos(angle) * radius * (1 - diveT * 0.35) + diveT * 12.5;

      this.camera.position.set(x, y, z);
      this.camTarget.set(0, 1.6 * diveT, -5.0 * diveT);
    } else if (t < 7.8) {
      const mT = (t - 4.2) / 3.6;
      const x = 2.5 - mT * 4.0 + Math.sin(mT * Math.PI) * 1.2;
      const y = 4.4 + Math.sin(mT * Math.PI * 2) * 0.35;
      const z = 12.5 - mT * 8.5;

      this.camera.position.set(x, y, z);
      this.camTarget.set(Math.sin(mT * Math.PI) * 1.5, 1.6, -5.0 - mT * 4.0);
    } else if (t < 11.2) {
      // Scene 3A: Tilt up toward the night sky as butterflies rise & form greeting
      const vT = easeInOutCubic((t - 7.8) / 3.4);
      const x = -1.5 * (1 - vT);
      const y = 4.4 * (1 - vT) + 15.2 * vT;
      const z = 4.0 * (1 - vT) + greetingZ * vT;

      this.camera.position.set(x, y, z);
      this.camTarget.set(0, 1.6 * (1 - vT) + 16.4 * vT, -9.0 * (1 - vT));
    } else if (t < 18.4) {
      // Scene 3B: Hold on butterfly greeting (10.2s - 15.4s) -> scatter into swirling petal vortex
      const pT = t - 11.2;
      const pull = smoothstep(15.4, 18.4, t);
      this.camera.position.set(
        Math.sin(pT * 0.3) * 0.4,
        15.2 - pull * 1.4,
        greetingZ * (1 - pull) + portraitZ * pull
      );
      this.camTarget.set(0, 16.4 - pull * 2.2, 0);
    } else {
      // Scene 4: Centered on Binduuuuuuuuuu's 45,000-petal full-composition portrait
      const pT = t - 18.4;
      this.camera.position.set(
        Math.sin(pT * 0.32) * 0.65,
        14.1 + Math.cos(pT * 0.25) * 0.32,
        portraitZ
      );
      this.camTarget.set(0, 14.4, 0);
    }

    this.scene.fog.density = t >= 7.8 ? 0.0022 : 0.0085;
    this.camera.lookAt(this.camTarget);
  }

  /**
   * Shared perch-and-hop motion helper:
   *  - [0.00..0.18): graceful approach & deceleration flare to land at p1
   *  - [0.18..0.68): calm resting with organic wing basking
   *  - [0.68..1.00): energetic takeoff lift & curved flight arc toward p2
   */
  _evalPerchHop(t, cycleFreq, phase, p1, p2, arcY, arcSway, faceCamera = false) {
    const cycle = (t * cycleFreq + phase) % 1.0;
    if (cycle < 0.18) {
      const u = easeInOutCubic(cycle / 0.18);
      const lift = (1 - u) * (arcY * 0.68);
      const sx = Math.sin((1 - u) * Math.PI) * arcSway * 0.45;
      const sz = Math.cos((1 - u) * Math.PI) * arcSway * 0.35;
      return {
        x: p1.x + sx * (1 - u),
        y: p1.y + lift,
        z: p1.z + sz * (1 - u),
        pitch: faceCamera ? 0.68 + 0.48 * u : 0.55 + 0.54 * u,
        yaw: faceCamera ? Math.sin(phase) * 0.42 : phase + (1 - u) * 0.6,
        roll: Math.sin(t * 2.2 + phase) * 0.14 * (1 - u),
        flightState: 'flare',
      };
    }
    if (cycle < 0.68) {
      return {
        x: p1.x + Math.sin(t * 1.1 + phase) * 0.015,
        y: p1.y + Math.cos(t * 1.3 + phase) * 0.012,
        z: p1.z,
        pitch: faceCamera ? 1.16 : 1.09,
        yaw: faceCamera ? Math.sin(phase) * 0.42 : phase,
        roll: Math.sin(t * 0.9 + phase) * 0.04,
        flightState: 'rest',
      };
    }
    const u = (cycle - 0.68) / 0.32;
    const smoothU = easeInOutCubic(u);
    const arc = Math.sin(u * Math.PI);
    const x = p1.x * (1 - smoothU) + p2.x * smoothU + Math.sin(u * Math.PI * 2) * arcSway;
    const y = p1.y * (1 - smoothU) + p2.y * smoothU + arc * arcY;
    const z = p1.z * (1 - smoothU) + p2.z * smoothU + (faceCamera ? arc * 1.8 : Math.cos(u * Math.PI * 2) * arcSway * 0.65);

    const dx = p2.x - p1.x + Math.cos(u * Math.PI * 2) * arcSway * 0.8;
    const dz = p2.z - p1.z - (faceCamera ? 0 : Math.sin(u * Math.PI * 2) * arcSway * 0.5);
    const headingYaw = faceCamera ? Math.sin(u * Math.PI) * 0.5 + Math.sin(phase) * 0.3 : Math.atan2(-dx, -dz);

    return {
      x,
      y,
      z,
      pitch: faceCamera ? 1.16 - arc * 0.36 : 0.72 - arc * 0.24,
      yaw: headingYaw,
      roll: Math.sin(u * Math.PI * 2) * 0.26,
      flightState: u < 0.32 ? 'takeoff' : 'flight',
    };
  }

  _updateButterflies(t) {
    // 1. Update crisp 3D cursive greeting butterflies ("Happy New Year / Binduuuuuuuuuu ❤️")
    const showGreetingLetters = t >= 7.6 && t <= 18.6;
    this.greetingRightMesh.visible = showGreetingLetters;
    this.greetingLeftMesh.visible = showGreetingLetters;

    if (showGreetingLetters) {
      for (let i = 0; i < GREETING_BUTTERFLIES; i++) {
        const b = this.greetingLetters[i];
        let x, y, z, pitch, yaw, roll, flap, curScale;

        if (t < 15.4) {
          const gatherT = easeInOutCubic(smoothstep(7.8, 10.2, t));
          const startX = b.homeFlower.x;
          const startY = b.homeFlower.y + 0.6;
          const startZ = b.homeFlower.z;

          const swirlOffset = Math.sin(gatherT * Math.PI) * 3.2;
          x = startX * (1 - gatherT) + b.gx * gatherT + Math.cos(b.phase + t * 1.5) * swirlOffset * (1 - gatherT);
          y = startY * (1 - gatherT) + b.gy * gatherT;
          z = startZ * (1 - gatherT) + b.gz * gatherT + Math.sin(b.phase + t * 1.5) * swirlOffset * (1 - gatherT);

          const flip = (1 - gatherT) * Math.PI * 2.0;
          pitch = 1.42 + flip;
          yaw = (1 - gatherT) * b.angle;
          roll = (1 - gatherT) * 1.5;
          flap = Math.sin(t * b.flapSpeed + b.phase) * 0.72;
          curScale = b.letterScale;
        } else {
          const dT = easeInOutCubic((t - 15.4) / 3.0);
          x = b.gx + b.scatterVx * dT + Math.sin(t * 2.0 + b.phase) * 1.4 * dT;
          y = b.gy + b.scatterVy * dT;
          z = b.gz + b.scatterVz * dT;

          pitch = 1.42 + dT * Math.PI * 2.0;
          yaw = b.scatterVx * 0.25 + dT * 2.5;
          roll = Math.sin(t * 2.4 + b.phase) * 0.4;
          flap = Math.sin(t * b.flapSpeed + b.phase) * 0.85;
          curScale = b.letterScale * (1.0 - smoothstep(17.2, 18.5, t));
        }

        this.bDummy.position.set(x, y, z);
        this.bDummy.rotation.set(pitch, yaw, roll);
        this.bDummy.scale.setScalar(curScale);
        this.bDummy.updateMatrix();

        this.bWingDummy.position.set(0, 0, 0);
        this.bWingDummy.rotation.set(0, 0, flap);
        this.bWingDummy.updateMatrix();
        this.bTempMat.multiplyMatrices(this.bDummy.matrix, this.bWingDummy.matrix);
        this.greetingRightMesh.setMatrixAt(i, this.bTempMat);

        this.bWingDummy.rotation.set(0, 0, -flap);
        this.bWingDummy.updateMatrix();
        this.bTempMat.multiplyMatrices(this.bDummy.matrix, this.bWingDummy.matrix);
        this.greetingLeftMesh.setMatrixAt(i, this.bTempMat);
      }

      this.greetingRightMesh.instanceMatrix.needsUpdate = true;
      this.greetingLeftMesh.instanceMatrix.needsUpdate = true;

      // Shimmering champagne-gold, warm white & crimson heart pulse during greeting hold
      if (t <= 15.8) {
        const champagne = new THREE.Color(0xfef08a);
        const warmWhite = new THREE.Color(0xffffff);
        const roseHeart = new THREE.Color(0xff3355);
        const tmp = new THREE.Color();
        for (let i = 0; i < GREETING_BUTTERFLIES; i++) {
          const b = this.greetingLetters[i];
          if (b.isHeart) {
            const pulse = 0.5 + 0.5 * Math.sin(t * 3.0 + b.phase);
            tmp.copy(roseHeart).lerp(champagne, pulse * 0.22);
            this.greetingRightMesh.setColorAt(i, tmp);
            this.greetingLeftMesh.setColorAt(i, tmp);
          } else {
            const wave = Math.sin(b.gx * 0.45 - t * 3.2 + b.phase);
            tmp.copy(warmWhite).lerp(champagne, 0.5 + 0.5 * wave);
            this.greetingRightMesh.setColorAt(i, tmp);
            this.greetingLeftMesh.setColorAt(i, tmp);
          }
        }
        if (this.greetingRightMesh.instanceColor) this.greetingRightMesh.instanceColor.needsUpdate = true;
        if (this.greetingLeftMesh.instanceColor) this.greetingLeftMesh.instanceColor.needsUpdate = true;
      }
    }

    // 2. Update colourful glowing butterflies across every scene (520 butterflies + aura glow)
    const auraPosAttr = this.butterflyAuraPoints.geometry.attributes.position;
    let activeShow = 0;
    const isGarden = t < 7.8;
    const isGreeting = t >= 7.8 && t < 15.4;
    const isVortex = t >= 15.4 && t < 18.4;

    for (let i = 0; i < SHOW_BUTTERFLIES; i++) {
      const b = this.showButterflies[i];
      const a = b.angle + t * b.speed;

      let x = 0;
      let y = 0;
      let z = 0;
      let pitch = 0.62;
      let yaw = -a + (b.speed > 0 ? 0 : Math.PI);
      let roll = Math.sin(t * 1.9 + b.phase) * 0.18;
      let flightState = 'flight';
      let curScale = b.scale;

      if (isGarden) {
        // Scene 1 & 2: Opening dive + Heart flower arrangement + Garden meadow
        if (b.role === 'gardenVisitor' || b.role === 'portraitPercher' || b.role === 'finaleLetter') {
          // Approach -> flare -> land gently on flower or petal -> rest -> take off to next flower
          const p1 = { x: b.homeFlower.x, y: b.homeFlower.y + 0.10, z: b.homeFlower.z };
          const p2 = { x: b.nextFlower.x, y: b.nextFlower.y + 0.10, z: b.nextFlower.z };
          const hop = this._evalPerchHop(t, 0.22, b.phase, p1, p2, 2.0, 0.85, false);
          x = hop.x;
          y = hop.y;
          z = hop.z;
          pitch = hop.pitch;
          yaw = hop.yaw;
          roll = hop.roll;
          flightState = hop.flightState;
          if (b.role === 'finaleLetter') curScale = b.scale * 1.45;
        } else if (b.role === 'heartBorder') {
          // Flowing dance tracing the white water-lily & daisy heart arrangement
          const ht = b.heartT + t * 0.24 * (i % 2 === 0 ? 1 : -1);
          const radialBreath = 0.96 + Math.sin(t * 1.5 + b.phase) * 0.08;
          const hp = heartPoint(ht, 1.05, radialBreath);
          x = hp.x;
          y = 1.45 + Math.sin(t * 1.9 + b.phase) * 1.05 + (i % 3) * 0.42;
          z = hp.z;
          yaw = -ht + (i % 2 === 0 ? 0 : Math.PI);
          roll = Math.cos(t * 1.7 + b.phase) * 0.22;
        } else if (b.role === 'pair') {
          const baseA = b.pairId * 0.65 + t * 0.36 * (b.pairId % 2 === 0 ? 1 : -1);
          const hp = heartPoint(baseA, 0.84, 0.58 + (b.pairId % 4) * 0.12);
          const danceA = t * 3.1 + b.pairId + b.pairMember * Math.PI;
          x = hp.x + Math.cos(danceA) * 0.88;
          y = 2.4 + Math.sin(t * 0.9 + b.pairId) * 1.25 + Math.sin(danceA * 1.3) * 0.55;
          z = hp.z + Math.sin(danceA) * 0.88;
          yaw = Math.atan2(Math.sin(danceA), -Math.cos(danceA));
          roll = Math.sin(danceA) * 0.24;
        } else if (b.role === 'sideAndVortex') {
          // Swoop alongside the aerial spiral camera dive (0-4.2s) then weave between flowers
          const diveFactor = 1.0 - smoothstep(1.2, 4.5, t);
          const camH = 4.0 + diveFactor * 36.0;
          x = Math.cos(a * 1.2) * (6.0 + (i % 5) * 2.1);
          y = camH + Math.sin(t * 1.7 + b.phase) * 2.4;
          z = Math.sin(a * 1.2) * (6.0 + (i % 5) * 2.1);
        } else if (b.role === 'foreground') {
          // Larger glowing butterflies gliding gently over the garden meadow
          x = Math.sin(t * 0.45 + b.phase) * 14.0;
          y = 3.0 + Math.cos(t * 0.8 + b.phase) * 1.8 + (i % 4) * 0.7;
          z = 5.5 + Math.cos(t * 0.4 + b.phase) * 7.8;
        } else {
          // Orbiters & approachers weaving across the flower bed
          x = Math.cos(a) * b.radius;
          y = 2.0 + Math.sin(t * 1.6 + b.phase) * 1.45 + (i % 5) * 0.52;
          z = Math.sin(a) * b.radius;
        }
      } else if (isGreeting) {
        // Scene 3A & 3B: Rising alongside tilt-up, landing ON New Year greeting letters, & dancing around greeting
        const riseT = easeInOutCubic(smoothstep(7.8, 10.1, t));

        if (b.role === 'gardenVisitor') {
          // Land directly ON the cursive letter strokes & crimson heart of "Happy New Year / Binduuuuuuuuuu ❤️"
          const p1 = this.greetingLetters[b.greetingTargetIdx];
          const p2 = this.greetingLetters[b.greetingTargetIdx2];
          const hop = this._evalPerchHop(
            t,
            0.22,
            b.phase,
            { x: p1.gx, y: p1.gy + 0.12, z: p1.gz + 0.36 },
            { x: p2.gx, y: p2.gy + 0.12, z: p2.gz + 0.36 },
            1.4,
            0.45,
            true
          );
          x = b.homeFlower.x * (1 - riseT) + hop.x * riseT;
          y = (b.homeFlower.y + 0.8) * (1 - riseT) + hop.y * riseT;
          z = b.homeFlower.z * (1 - riseT) + hop.z * riseT;
          pitch = riseT > 0.92 ? hop.pitch : 0.75;
          yaw = hop.yaw;
          roll = hop.roll;
          flightState = riseT > 0.92 ? hop.flightState : 'flight';
          curScale = b.scale * (1.0 - 0.24 * riseT);
        } else if (b.role === 'pair') {
          // Romantic pairs dancing around the perimeter of the New Year greeting
          const side = b.pairId % 2 === 0 ? -1 : 1;
          const cx = side * (11.5 + (b.pairId % 4) * 1.45) + Math.sin(t * 0.45 + b.pairId) * 2.2;
          const cy = 16.5 + Math.cos(t * 0.65 + b.pairId) * 4.5;
          const cz = 3.0 + Math.sin(t * 0.5 + b.pairId) * 2.2;
          const danceA = t * 2.8 + b.pairId + b.pairMember * Math.PI;
          const tx = cx + Math.cos(danceA) * 0.95;
          const ty = cy + Math.sin(danceA * 1.3) * 0.7;
          const tz = cz + Math.sin(danceA) * 0.85;
          x = b.homeFlower.x * (1 - riseT) + tx * riseT;
          y = (b.homeFlower.y + 1.5) * (1 - riseT) + ty * riseT;
          z = b.homeFlower.z * (1 - riseT) + tz * riseT;
          yaw = -danceA;
        } else if (b.role === 'foreground') {
          // Foreground golden, pink & cyan butterflies sweeping gracefully near camera edges
          const sweep = Math.sin(t * 0.44 + b.phase);
          const tx = sweep * 14.8;
          const ty = 12.2 + Math.cos(t * 0.62 + b.phase) * 3.8 + (i % 3) * 1.8;
          const tz = 11.5 + Math.cos(t * 0.48 + b.phase) * 2.8;
          x = b.homeFlower.x * (1 - riseT) + tx * riseT;
          y = (b.homeFlower.y + 2.0) * (1 - riseT) + ty * riseT;
          z = b.homeFlower.z * (1 - riseT) + tz * riseT;
        } else {
          // Outer greeting ambient frame (keeps center greeting letters completely readable)
          const edgeAngle = a * 0.85;
          let tx = Math.cos(edgeAngle) * (12.8 + (i % 5) * 1.15);
          let ty = 17.5 + Math.sin(edgeAngle * 2.0 + b.phase) * 4.8;
          const tz = 2.4 + Math.sin(edgeAngle) * 2.2;
          if (Math.abs(tx) < 13.8 && ty > 13.8 && ty < 21.4) {
            ty = ty >= 17.6 ? 21.8 : 13.4;
          }
          x = b.homeFlower.x * (1 - riseT) + tx * riseT;
          y = (b.homeFlower.y + 1.5) * (1 - riseT) + ty * riseT;
          z = b.homeFlower.z * (1 - riseT) + tz * riseT;
        }
      } else if (isVortex) {
        // Scene 3 -> 4 Transition: Colourful glowing butterflies spiralling upward alongside the petal vortex!
        const vProg = easeInOutCubic((t - 15.4) / 3.0);
        const spin = b.vortexAngle + (t - 15.4) * b.vortexSpeed * 1.5;
        const rad = b.vortexRadius * (1.15 - 0.35 * vProg) + Math.sin(t * 2.2 + b.phase) * 1.2;
        x = Math.cos(spin) * rad;
        y = 5.5 + b.vortexHeight * vProg + Math.sin(t * 2.4 + b.phase) * 1.4;
        z = Math.sin(spin) * rad * 0.7;
        yaw = -spin + Math.PI * 0.5;
        roll = Math.sin(t * 3.0 + b.phase) * 0.32;
      } else {
        // Scene 4: Flower-Petal Portrait & "every flower led me to you" Ending Scene!
        const enterT = easeInOutCubic(smoothstep(18.4, 20.6, t));

        if (b.role === 'gardenVisitor' || b.role === 'heartBorder' || b.role === 'portraitPercher') {
          // Gently land ON hair crowns, shoulders, outfits & upper branches, rest, then take off
          const hop = this._evalPerchHop(
            t,
            0.14,
            b.phase,
            { x: b.perchA[0], y: b.perchA[1], z: b.perchA[2] },
            { x: b.perchB[0], y: b.perchB[1], z: b.perchB[2] },
            2.2,
            1.05,
            true
          );
          const spin = b.vortexAngle + 3.0 * b.vortexSpeed;
          const vx = Math.cos(spin) * b.vortexRadius * 0.8;
          const vy = 5.5 + b.vortexHeight;
          const vz = Math.sin(spin) * b.vortexRadius * 0.55;
          x = vx * (1 - enterT) + hop.x * enterT;
          y = vy * (1 - enterT) + hop.y * enterT;
          z = vz * (1 - enterT) + hop.z * enterT;
          pitch = hop.pitch;
          yaw = hop.yaw;
          roll = hop.roll;
          flightState = enterT > 0.92 ? hop.flightState : 'flight';
          curScale = b.scale * (b.role === 'portraitPercher' ? 0.68 : 0.72);
        } else if (b.role === 'finaleLetter') {
          // 20 tiny perchers landing on top strokes + 16 tiny dancers weaving gracefully around "every flower led me to you"
          const textReady = smoothstep(21.4, 23.8, t);
          const waitX = Math.sin(t * 0.9 + b.phase) * 9.0;
          const waitY = 4.6 + Math.cos(t * 1.1 + b.phase) * 1.8;
          const waitZ = 4.6;

          let tx = waitX;
          let ty = waitY;
          let tz = waitZ;

          if (b.roleIndex < 20) {
            const anchor1 = this._projectFinaleAnchor(b.roleIndex, 4.2);
            const anchor2 = this._projectFinaleAnchor(b.roleIndex + 3, 4.2);
            const jitterX = ((b.roleIndex % 3) - 1) * 0.08;
            const jitterY = ((b.roleIndex % 2) - 0.5) * 0.04;
            const hop = this._evalPerchHop(
              t,
              0.16,
              b.phase,
              { x: anchor1.x + jitterX, y: anchor1.y + 0.06 + jitterY, z: anchor1.z },
              { x: anchor2.x + jitterX, y: anchor2.y + 0.06 + jitterY, z: anchor2.z },
              1.35,
              0.42,
              true
            );
            tx = hop.x;
            ty = hop.y;
            tz = hop.z;
            pitch = hop.pitch;
            yaw = hop.yaw;
            roll = hop.roll;
            flightState = textReady > 0.9 ? hop.flightState : 'flight';
          } else {
            // Playful tiny dancers weaving around left, right & upper halo of the final calligraphy
            const dIdx = b.roleIndex - 20;
            const anchorStart = this._projectFinaleAnchor(0, 4.4);
            const anchorEnd = this._projectFinaleAnchor(10, 4.4);
            const midX = (anchorStart.x + anchorEnd.x) * 0.5;
            const halfSpan = Math.max(4.5, Math.abs(anchorEnd.x - anchorStart.x) * 0.56);
            const u = t * 0.85 + dIdx * 0.48 + b.phase;
            tx = midX + Math.sin(u * 0.7) * (halfSpan + 1.45);
            ty = anchorStart.y + 0.55 + Math.sin(u * 1.4) * 0.52 + (dIdx % 3) * 0.24;
            tz = 4.45 + Math.cos(u * 0.9) * 0.65;
            pitch = 1.02;
            yaw = Math.cos(u * 0.7) * 0.45;
            roll = Math.sin(u * 1.4) * 0.24;
            flightState = 'flight';
          }

          x = waitX * (1 - textReady) + tx * textReady;
          y = waitY * (1 - textReady) + ty * textReady;
          z = waitZ * (1 - textReady) + tz * textReady;
          curScale = b.scale;
        } else if (b.role === 'pair') {
          const side = b.pairId % 2 === 0 ? -1 : 1;
          const baseA = b.pairId * 0.95 + t * 0.28 * side;
          const cx = side * (7.2 + (b.pairId % 4) * 1.55) + Math.cos(baseA) * 1.6;
          const cy = 14.4 + Math.sin(t * 0.55 + b.pairId) * 5.8;
          const cz = Math.sin(baseA) * 3.4;

          const danceA = t * 2.6 + b.pairId + b.pairMember * Math.PI;
          x = cx + Math.cos(danceA) * 0.9;
          y = cy + Math.sin(danceA * 1.3) * 0.7;
          z = cz + Math.sin(danceA) * 0.8;
          yaw = -danceA;
        } else if (b.role === 'sideAndVortex') {
          const side = i % 2 === 0 ? -1 : 1;
          const targetX = Math.cos(a) * b.orbitRadius;
          const targetY = 14.6 + b.yOffset * 0.95 + Math.sin(t * 1.2 + b.phase) * 1.4;
          const targetZ = Math.sin(a) * 4.5;
          x = side * 20.0 * (1 - enterT) + targetX * enterT;
          y = (16.0 + b.yOffset * 0.5) * (1 - enterT) + targetY * enterT;
          z = 4.0 * (1 - enterT) + targetZ * enterT;
        } else if (b.role === 'approacher') {
          const loopT = ((t - 18.4) * 0.16 + b.phase) % 1.0;
          const side = i % 2 === 0 ? 1 : -1;
          x = side * (6.2 + loopT * 9.5) + Math.sin(t * 1.5 + b.phase) * 1.2;
          y = 12.2 + b.yOffset * 0.75 + Math.cos(t * 1.2 + b.phase) * 1.8;
          z = 1.5 + loopT * 16.5;
          yaw = side * 0.45;
        } else if (b.role === 'foreground') {
          // Larger colourful glowing butterflies sweeping across the ending scene perimeter
          const sweep = Math.sin(t * 0.36 + b.phase);
          x = sweep * 14.8;
          y = 8.4 + Math.cos(t * 0.55 + b.phase) * 6.4 + (i % 3) * 1.2;
          z = 10.2 + Math.cos(t * 0.45 + b.phase) * 2.8;
        } else if (b.role === 'finaleOrbit') {
          // Rich ending-scene dance framing the portrait, screen edges, and bottom message
          const edge = i % 2 === 0 ? -1 : 1;
          const band = b.roleIndex % 3;
          if (band === 0) {
            x = edge * (8.4 + Math.sin(t * 0.55 + b.phase) * 4.2);
            y = 11.5 + Math.cos(t * 0.68 + b.phase) * 6.8;
            z = 4.0 + Math.sin(t * 0.5 + b.phase) * 2.4;
          } else if (band === 1) {
            x = Math.sin(t * 0.42 + b.phase) * 13.8;
            y = 22.0 + Math.cos(t * 0.7 + b.phase) * 1.4;
            z = 3.2 + Math.sin(t * 0.6 + b.phase) * 1.8;
          } else {
            x = edge * (6.8 + Math.sin(t * 0.62 + b.phase) * 4.4);
            y = 6.2 + Math.cos(t * 0.72 + b.phase) * 2.1;
            z = 4.2 + Math.sin(t * 0.5 + b.phase) * 2.0;
          }
        } else {
          const r = b.orbitRadius + Math.sin(t * 0.45 + b.phase) * 2.8;
          x = Math.sin(a) * r;
          y = 14.6 + b.yOffset * 0.95 + Math.sin(a * 2.0 + b.phase) * 2.2;
          z = Math.cos(a) * 4.5;
        }

        // Perspective-accurate face protection: never let flying or hopping butterflies cross in front of or behind Binduuuuuuuuuu's face
        const isPercherRole =
          b.role === 'gardenVisitor' || b.role === 'heartBorder' || b.role === 'portraitPercher';
        if (
          b.role !== 'finaleLetter' &&
          !(isPercherRole && flightState === 'rest') &&
          z < this.camera.position.z - 1.0
        ) {
          const camZ = this.camera.position.z;
          const camX = this.camera.position.x;
          const camY = this.camera.position.y;
          const ratio = camZ / Math.max(2.5, camZ - z);
          const projX = camX + (x - camX) * ratio;
          const projY = camY + (y - camY) * ratio;
          if (projX > -2.25 && projX < 4.75 && projY > 15.10 && projY < 22.15) {
            if (isPercherRole) {
              const safeProjY = projY < 18.4 ? 14.85 : 22.4;
              y = camY + (safeProjY - camY) / ratio;
            } else {
              const safeProjX = projX < 1.25 ? -2.45 : 4.95;
              x = camX + (safeProjX - camX) / ratio;
            }
          }
          // Keep larger foreground flyers clear of the bottom calligraphy message
          if (b.role === 'foreground' && projY < 7.2 && Math.abs(projX) < 8.5) {
            const safeProjY = 7.6;
            y = camY + (safeProjY - camY) / ratio;
          }
        }
      }

      const flap = naturalWingFlap(t, b.flapSpeed, b.phase, flightState);

      this.bDummy.position.set(x, y, z);
      this.bDummy.rotation.set(pitch, yaw, roll);
      this.bDummy.scale.setScalar(curScale);
      this.bDummy.updateMatrix();

      this.bWingDummy.position.set(0, 0, 0);
      this.bWingDummy.rotation.set(0, 0, flap);
      this.bWingDummy.updateMatrix();
      this.bTempMat.multiplyMatrices(this.bDummy.matrix, this.bWingDummy.matrix);
      this.showRightMesh.setMatrixAt(activeShow, this.bTempMat);

      this.bWingDummy.rotation.set(0, 0, -flap);
      this.bWingDummy.updateMatrix();
      this.bTempMat.multiplyMatrices(this.bDummy.matrix, this.bWingDummy.matrix);
      this.showLeftMesh.setMatrixAt(activeShow, this.bTempMat);

      auraPosAttr.setXYZ(activeShow, x, y, z);
      activeShow++;
    }

    this.showRightMesh.count = activeShow;
    this.showLeftMesh.count = activeShow;
    this.showRightMesh.instanceMatrix.needsUpdate = true;
    this.showLeftMesh.instanceMatrix.needsUpdate = true;
    auraPosAttr.needsUpdate = true;
    this.butterflyAuraPoints.geometry.setDrawRange(0, activeShow);
  }

  _updateFinaleText(t) {
    if (t >= 21.3) {
      if (!this.finaleRevealStarted) {
        this.finaleRevealStarted = true;
        this.finaleEl.classList.add('visible');
        if (this.finaleBackdropEl) this.finaleBackdropEl.classList.add('visible');
        this._measureFinaleLetterAnchors();
      }
      const progress = easeInOutCubic(clamp((t - 21.3) / 2.6, 0, 1));
      const revealPct = (progress * 112).toFixed(1);
      this.finaleEl.style.setProperty('--reveal', `${revealPct}%`);
    } else {
      if (this.finaleRevealStarted) {
        this.finaleRevealStarted = false;
        this.finaleEl.classList.remove('visible');
        if (this.finaleBackdropEl) this.finaleBackdropEl.classList.remove('visible');
      }
      this.finaleEl.style.setProperty('--reveal', '0%');
    }
  }

  _onResize() {
    this.width = window.innerWidth;
    this.height = window.innerHeight;
    this.dpr = Math.min(window.devicePixelRatio || 1, 1.75);

    this.camera.aspect = this.width / this.height;
    this.camera.updateProjectionMatrix();

    this.renderer.setPixelRatio(this.dpr);
    this.renderer.setSize(this.width, this.height);

    this.starUniforms.uPixelRatio.value = this.dpr;
    this.petalUniforms.uPixelRatio.value = this.dpr;
    this.butterflyAuraUniforms.uPixelRatio.value = this.dpr;
    if (this.greetingSparkleUniforms) {
      this.greetingSparkleUniforms.uPixelRatio.value = this.dpr;
    }
    if (this.finaleSparkleUniforms) {
      this.finaleSparkleUniforms.uPixelRatio.value = this.dpr;
    }
    this._measureFinaleLetterAnchors();
  }

  _animate() {
    requestAnimationFrame(() => this._animate());

    const dt = Math.min(0.05, this.clock.getDelta());
    this.elapsed += dt;
    const t = this.elapsed;

    this.frameCounter++;
    this.fpsTimer += dt;
    if (this.fpsTimer >= 0.5) {
      this.currentFPS = Math.round(this.frameCounter / this.fpsTimer);
      this.frameCounter = 0;
      this.fpsTimer = 0;
    }

    const vortexMix = smoothstep(15.2, 18.0, t);
    const portraitMix = smoothstep(17.8, 21.0, t);
    const flowerFade = 1.0 - smoothstep(14.4, 16.8, t);

    this.flowerUniforms.uTime.value = t;
    this.flowerUniforms.uFade.value = flowerFade;
    this.gardenGroup.visible = flowerFade > 0.01;

    this.starUniforms.uTime.value = t;
    this.starUniforms.uAlpha.value = 0.25 + 0.75 * smoothstep(3.0, 10.5, t);

    this.petalUniforms.uTime.value = t;
    this.petalUniforms.uVortexMix.value = vortexMix;
    this.petalUniforms.uPortraitMix.value = portraitMix;
    this.petalUniforms.uEyeGlow.value = smoothstep(21.2, 22.0, t);

    this.butterflyGlowUniforms.uTime.value = t;
    this.butterflyAuraUniforms.uTime.value = t;

    if (this.greetingSparkleUniforms) {
      this.greetingSparkleUniforms.uTime.value = t;
      this.greetingSparkleUniforms.uAlpha.value =
        smoothstep(9.6, 10.6, t) * (1.0 - smoothstep(14.8, 15.8, t));
    }
    if (this.finaleSparkleUniforms) {
      this.finaleSparkleUniforms.uTime.value = t;
      this.finaleSparkleUniforms.uAlpha.value = smoothstep(20.8, 22.2, t);
    }

    if (this.audio) {
      this.audio.update(t);
    }

    this._updateFallingPetals(t, flowerFade);
    this._updateCamera(t);
    this._updateButterflies(t);
    this._updateFinaleText(t);

    this.renderer.render(this.scene, this.camera);
  }
}

window.addEventListener('DOMContentLoaded', () => {
  new FlowerGardenApp();
});
