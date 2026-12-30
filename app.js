import * as THREE from './vendor/three.module.min.js';
import { OrbitControls } from './vendor/OrbitControls.js';
import { GLTFLoader } from './vendor/GLTFLoader.js';

const REDUCED_MOTION = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

const SEASON_PRESETS = {
  default: {
    label: '三阶原版',
    statusText: '当前：工艺三阶原版',
    texUrl: null,
    tint: 0xffffff,
    emissiveTint: 0xffffff,
    warmColor: 0xffb45c,
    warmIntensity: 0.92,
    glowScale: 1.0,
    bgTint: '',
  },
  spring: {
    label: '春·雨水',
    statusText: '当前：春·雨水通景三联屏',
    texUrl: './assets/seasons/season_spring.jpg',
    tint: 0xfafff9,
    emissiveTint: 0xf2fbf0,
    warmColor: 0xd4e8c0,
    warmIntensity: 0.86,
    glowScale: 0.98,
    bgTint: 'radial-gradient(circle at 50% 48%, rgba(146, 198, 152, 0.2) 0%, rgba(35, 73, 78, 0.16) 38%, #101518 76%)',
  },
  summer: {
    label: '夏·芒种',
    statusText: '当前：夏·芒种通景三联屏',
    texUrl: './assets/seasons/season_summer.jpg',
    tint: 0xf7fcfb,
    emissiveTint: 0xe6f8f6,
    warmColor: 0xb2deda,
    warmIntensity: 0.88,
    glowScale: 1.0,
    bgTint: 'radial-gradient(circle at 50% 48%, rgba(92, 178, 172, 0.2) 0%, rgba(28, 66, 74, 0.18) 38%, #101518 76%)',
  },
  autumn: {
    label: '秋·白露',
    statusText: '当前：秋·白露通景三联屏',
    texUrl: './assets/seasons/season_autumn.jpg',
    tint: 0xfffaf2,
    emissiveTint: 0xffe8c8,
    warmColor: 0xffa852,
    warmIntensity: 1.06,
    glowScale: 1.04,
    bgTint: 'radial-gradient(circle at 50% 48%, rgba(212, 134, 62, 0.22) 0%, rgba(72, 48, 28, 0.16) 38%, #101518 76%)',
  },
  winter: {
    label: '冬·大寒',
    statusText: '当前：冬·大寒通景三联屏',
    texUrl: './assets/seasons/season_winter.jpg',
    tint: 0xf7fbff,
    emissiveTint: 0xe4effc,
    warmColor: 0xcadcf2,
    warmIntensity: 0.84,
    glowScale: 0.94,
    bgTint: 'radial-gradient(circle at 50% 48%, rgba(148, 178, 212, 0.2) 0%, rgba(34, 48, 64, 0.18) 38%, #101518 76%)',
  },
};

function disposeModel(root) {
  if (!root) return;
  const disposedMats = new Set();
  const disposedTexs = new Set();
  root.traverse((obj) => {
    if (obj.geometry) obj.geometry.dispose();
    if (!obj.material) return;
    const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
    mats.forEach((m) => {
      if (!m || disposedMats.has(m)) return;
      disposedMats.add(m);
      Object.values(m).forEach((val) => {
        if (val && val.isTexture && !disposedTexs.has(val)) {
          disposedTexs.add(val);
          val.dispose();
        }
      });
      m.dispose();
    });
  });
}

/* =========================================================
   1. 3D Mortise-Tenon Interactive Lab (Darkroom Stage)
   ========================================================= */
function initThreeLab() {
  const labSection = document.getElementById('lab-3d');
  const container = document.getElementById('three-container');
  const overlay = document.getElementById('loading-overlay');
  const loadText = document.getElementById('loading-text');
  const fallback = document.getElementById('webgl-fallback');
  const fallbackBar = document.getElementById('fallback-bar');
  const fallbackMsg = document.getElementById('fallback-msg');
  const btnShowPreview = document.getElementById('btn-show-preview');
  const btnRetry3d = document.getElementById('btn-retry-3d');
  const btnExplode = document.getElementById('btn-explode');
  const btnSlide = document.getElementById('btn-slide');
  const btnGlow = document.getElementById('btn-glow');
  const btnReset = document.getElementById('btn-reset');
  const seasonBtns = Array.from(document.querySelectorAll('.season-btn[data-season]'));
  const seasonStatusEl = document.getElementById('season-status');
  const focusBtns = Array.from(document.querySelectorAll('.spec-cell[data-focus]'));
  const touchGuard = document.getElementById('touch-guard');
  const touchExit = document.getElementById('touch-exit');
  const interactiveControls = [btnExplode, btnSlide, btnGlow, btnReset, ...seasonBtns, ...focusBtns];

  function isTouchMode() {
    return (
      (window.matchMedia && window.matchMedia('(hover: none) and (pointer: coarse)').matches) ||
      window.innerWidth <= 768
    );
  }

  function setTouchUnlocked(unlocked) {
    if (!container) return;
    container.classList.toggle('touch-unlocked', unlocked);
    if (touchExit) touchExit.classList.toggle('hidden', !unlocked);
    controls.enabled = !isTouchMode() || unlocked;
  }

  if (touchGuard) {
    touchGuard.addEventListener('click', () => setTouchUnlocked(true));
  }
  if (touchExit) {
    touchExit.addEventListener('click', () => setTouchUnlocked(false));
  }

  function setControlsEnabled(enabled) {
    interactiveControls.forEach((el) => {
      if (el) el.disabled = !enabled;
    });
  }

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  } catch (err) {
    overlay.classList.add('hidden');
    fallback.classList.remove('hidden');
    setControlsEnabled(false);
    return;
  }

  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(container.clientWidth, Math.max(container.clientHeight, 1));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;
  container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(
    36,
    container.clientWidth / Math.max(container.clientHeight, 1),
    0.02,
    20
  );
  const DEFAULT_TGT = new THREE.Vector3(0, 0.125, 0);
  function getDefaultCam() {
    const aspect = container.clientWidth / Math.max(container.clientHeight, 1);
    const scale = aspect < 1.65 ? Math.min(1.58, 1.62 / Math.max(aspect, 0.72)) : 1;
    return new THREE.Vector3(0.23 * scale, 0.21 * scale, 0.60 * scale);
  }
  camera.position.copy(getDefaultCam());

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.06;
  controls.target.copy(DEFAULT_TGT);
  controls.minDistance = 0.18;
  controls.maxDistance = 1.4;
  controls.maxPolarAngle = Math.PI * 0.495;
  controls.update();
  setTouchUnlocked(false);

  // Darkroom studio lighting with front fill + rear rim so walnut edges read crisply
  scene.add(new THREE.HemisphereLight(0xf6f3eb, 0x3a4347, 1.35));
  const key = new THREE.DirectionalLight(0xfff4e4, 1.5);
  key.position.set(1.2, 1.8, 1.4);
  scene.add(key);
  const frontFill = new THREE.DirectionalLight(0xfff2e2, 0.96);
  frontFill.position.set(0.0, 0.55, 1.6);
  scene.add(frontFill);
  const fill = new THREE.DirectionalLight(0xd8e8f2, 0.8);
  fill.position.set(-1.3, 0.9, 1.1);
  scene.add(fill);
  const rimBack = new THREE.DirectionalLight(0xf6ead8, 0.85);
  rimBack.position.set(-0.4, 1.5, -1.3);
  scene.add(rimBack);
  const warmBack = new THREE.PointLight(0xffb45c, 0.92, 1.35);
  warmBack.position.set(0, 0.12, -0.18);
  scene.add(warmBack);

  // Soft feathered dark plinth so warm light melts smoothly into the darkroom
  const floorAlphaCanvas = document.createElement('canvas');
  floorAlphaCanvas.width = 512;
  floorAlphaCanvas.height = 512;
  const fctx = floorAlphaCanvas.getContext('2d');
  const fgrad = fctx.createRadialGradient(256, 256, 24, 256, 256, 252);
  fgrad.addColorStop(0, '#ffffff');
  fgrad.addColorStop(0.45, '#b8b8b8');
  fgrad.addColorStop(0.78, '#282828');
  fgrad.addColorStop(1, '#000000');
  fctx.fillStyle = fgrad;
  fctx.fillRect(0, 0, 512, 512);
  const floorAlphaMap = new THREE.CanvasTexture(floorAlphaCanvas);

  const floorGeo = new THREE.PlaneGeometry(1.4, 1.4);
  const floorMat = new THREE.MeshStandardMaterial({
    color: 0x262d31,
    roughness: 0.88,
    metalness: 0.04,
    alphaMap: floorAlphaMap,
    transparent: true,
    depthWrite: false,
  });
  const floor = new THREE.Mesh(floorGeo, floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -0.001;
  scene.add(floor);

  const basePos = new Map();
  const baseEmit = new Map();
  const baseColor = new Map();
  const origCoreMaps = new Map();
  const seasonTexCache = new Map();
  const texLoader = new THREE.TextureLoader();
  const targets = {
    pivL: null,
    pivC: null,
    pivR: null,
    splineR: null,
    cores: [],
    splines: [],
    coreMats: [],
    coreSlotMats: {},
    ledMats: [],
    emissiveMats: [],
  };

  let isExploded = false;
  let isSlid = false;
  let glowOn = true;
  let currentSeason = 'default';
  let seasonReqToken = 0;
  let pendingSwapKey = null;
  let activeFocus = null;
  let explodeAmt = 0;
  let slideAmt = 0;
  let swapBounce = 0;
  let swapPhase = 0;
  let activeModel = null;
  let loadToken = 0;
  let loadStarted = false;
  let isModelReady = false;
  let userChosePreview = false;
  let isFallbackActive = false;
  let isInView = true;
  let rafId = null;
  let camAnim = null;
  let slowTimer = null;
  let timeoutTimer = null;

  function clearLoadTimers() {
    if (slowTimer) { clearTimeout(slowTimer); slowTimer = null; }
    if (timeoutTimer) { clearTimeout(timeoutTimer); timeoutTimer = null; }
  }

  function applyVisualState() {
    const preset = SEASON_PRESETS[currentSeason] || SEASON_PRESETS.default;
    container.classList.toggle('lamp-off', !glowOn);
    if (glowOn && preset.bgTint) {
      container.style.background = preset.bgTint;
    } else {
      container.style.background = '';
    }
    warmBack.color.setHex(preset.warmColor);
    warmBack.intensity = glowOn ? preset.warmIntensity : 0.04;

    targets.coreMats.forEach((m) => {
      const origColor = baseColor.get(m.uuid);
      if (origColor && m.color) {
        m.color.copy(origColor).multiply(new THREE.Color(preset.tint));
      }
      if (m.emissive) {
        m.emissive.setHex(preset.emissiveTint);
      }
      const origEmit = baseEmit.get(m.uuid) || 1.0;
      m.emissiveIntensity = glowOn ? origEmit * preset.glowScale : 0.04;
    });

    targets.ledMats.forEach((m) => {
      const origEmit = baseEmit.get(m.uuid) || 1.0;
      m.emissiveIntensity = glowOn ? origEmit * preset.glowScale : 0.04;
    });

    btnGlow.classList.toggle('active', glowOn);
    btnGlow.setAttribute('aria-pressed', String(glowOn));
    btnGlow.innerHTML = `<span class="dot" aria-hidden="true"></span>2700K 暖光：${glowOn ? '开' : '关'}`;
  }

  function applySeasonMaps(seasonKey) {
    if (!targets.coreSlotMats.left && !targets.coreSlotMats.center && !targets.coreSlotMats.right) {
      return;
    }
    const preset = SEASON_PRESETS[seasonKey] || SEASON_PRESETS.default;
    ['left', 'center', 'right'].forEach((slot) => {
      const m = targets.coreSlotMats[slot];
      if (!m) return;
      if (seasonKey === 'default') {
        const orig = origCoreMaps.get(m.uuid);
        if (orig) {
          m.map = orig.map;
          m.emissiveMap = orig.emissiveMap;
          m.needsUpdate = true;
        }
      } else {
        const slices = seasonTexCache.get(seasonKey);
        if (slices && slices[slot]) {
          m.map = slices[slot];
          m.emissiveMap = slices[slot];
          m.needsUpdate = true;
        }
      }
    });
    if (seasonStatusEl) seasonStatusEl.textContent = preset.statusText;
  }

  function loadSeasonSlices(seasonKey) {
    if (seasonKey === 'default') return Promise.resolve(null);
    if (seasonTexCache.has(seasonKey)) return Promise.resolve(seasonTexCache.get(seasonKey));
    const preset = SEASON_PRESETS[seasonKey];
    if (!preset || !preset.texUrl) return Promise.resolve(null);

    return new Promise((resolve, reject) => {
      texLoader.load(
        preset.texUrl,
        (baseTex) => {
          const img = baseTex.image;
          const slices = {};
          const offsets = { left: 0, center: 1 / 3, right: 2 / 3 };
          ['left', 'center', 'right'].forEach((slot) => {
            const t = new THREE.Texture(img);
            t.flipY = false;
            t.colorSpace = THREE.SRGBColorSpace;
            t.wrapS = THREE.ClampToEdgeWrapping;
            t.wrapT = THREE.ClampToEdgeWrapping;
            t.repeat.set(1 / 3, 1);
            t.offset.set(offsets[slot], 0);
            t.needsUpdate = true;
            slices[slot] = t;
          });
          baseTex.dispose();
          seasonTexCache.set(seasonKey, slices);
          resolve(slices);
        },
        undefined,
        reject
      );
    });
  }

  function cancelCamAnim() {
    camAnim = null;
  }

  function startCamAnim(pos, tgt) {
    if (REDUCED_MOTION) {
      camera.position.copy(pos);
      controls.target.copy(tgt);
      controls.update();
      camAnim = null;
      requestRender();
      return;
    }
    camAnim = { pos: pos.clone(), tgt: tgt.clone() };
    requestRender();
  }

  function setFocusActive(focusKey) {
    activeFocus = focusKey;
    focusBtns.forEach((btn) => {
      const match = btn.dataset.focus === focusKey;
      btn.classList.toggle('active', match);
      btn.setAttribute('aria-pressed', String(match));
    });
  }

  function focusOnPart(key) {
    if (!activeModel || isFallbackActive) return;
    if (activeFocus === key) {
      setFocusActive(null);
      startCamAnim(getDefaultCam(), DEFAULT_TGT);
      return;
    }

    let node = null;
    if (key === 'left') node = targets.pivL;
    else if (key === 'center') node = targets.pivC;
    else if (key === 'right') node = targets.pivR;
    else if (key === 'joint') node = targets.pivR || targets.pivC;

    if (!node) return;
    const box = new THREE.Box3().setFromObject(node);
    const center = box.getCenter(new THREE.Vector3());

    let camPos;
    let tgt = center.clone();
    if (key === 'left') {
      camPos = new THREE.Vector3(center.x - 0.07, center.y + 0.03, center.z + 0.34);
    } else if (key === 'center') {
      camPos = new THREE.Vector3(center.x, center.y + 0.025, center.z + 0.34);
    } else if (key === 'right') {
      camPos = new THREE.Vector3(center.x + 0.07, center.y + 0.03, center.z + 0.34);
    } else {
      // Corner 45-degree miter spline closeup on right screen top-outer corner
      const spBox = new THREE.Box3().setFromObject(targets.splineR || node);
      tgt = new THREE.Vector3(spBox.max.x - 0.018, spBox.max.y - 0.018, spBox.max.z - 0.008);
      camPos = new THREE.Vector3(tgt.x + 0.065, tgt.y + 0.032, tgt.z + 0.145);
    }

    setFocusActive(key);
    startCamAnim(camPos, tgt);
  }

  function showFallback(msg, mode = 'retry') {
    isFallbackActive = true;
    overlay.classList.add('hidden');
    fallback.classList.remove('hidden');
    renderer.domElement.classList.add('hidden');
    setControlsEnabled(false);
    if (rafId !== null) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
    if (fallbackBar && fallbackMsg) {
      fallbackMsg.textContent = msg;
      fallbackBar.classList.remove('hidden');
    }
    if (btnRetry3d) {
      btnRetry3d.dataset.mode = mode;
      btnRetry3d.textContent = mode === 'enter' ? '进入 3D 交互' : '重试加载 3D';
      btnRetry3d.classList.remove('hidden');
    }
  }

  function showCanvas() {
    isFallbackActive = false;
    userChosePreview = false;
    overlay.classList.add('hidden');
    fallback.classList.add('hidden');
    if (fallbackBar) fallbackBar.classList.add('hidden');
    renderer.domElement.classList.remove('hidden');
    setControlsEnabled(true);
    onResize();
    requestRender();
  }

  function notifyGlbSettled() {
    window.dispatchEvent(new CustomEvent('zhiling-glb-settled'));
  }

  function tick() {
    rafId = null;
    if (isFallbackActive || !isInView || document.hidden) return;

    const lerpRate = REDUCED_MOTION ? 1 : 0.09;
    const eTarget = isExploded ? 1 : 0;
    const sTarget = isSlid ? 1 : 0;
    explodeAmt += (eTarget - explodeAmt) * lerpRate;
    slideAmt += (sTarget - slideAmt) * lerpRate;

    if (Math.abs(eTarget - explodeAmt) < 0.001) explodeAmt = eTarget;
    if (Math.abs(sTarget - slideAmt) < 0.001) slideAmt = sTarget;

    if (swapPhase > 0) {
      const prevPhase = swapPhase;
      swapPhase = Math.max(0, swapPhase - (REDUCED_MOTION ? 1 : 0.045));
      swapBounce = Math.sin(swapPhase * Math.PI) * 0.042;
      if (pendingSwapKey && prevPhase > 0.5 && swapPhase <= 0.5) {
        applySeasonMaps(pendingSwapKey);
        applyVisualState();
        pendingSwapKey = null;
      }
    } else {
      swapBounce = 0;
    }

    if (targets.pivL) {
      const bp = basePos.get(targets.pivL.uuid);
      targets.pivL.position.x = bp.x - explodeAmt * 0.036;
    }
    if (targets.pivR) {
      const bp = basePos.get(targets.pivR.uuid);
      targets.pivR.position.x = bp.x + explodeAmt * 0.036;
    }
    targets.splines.forEach((sp) => {
      const bp = basePos.get(sp.uuid);
      sp.position.z = bp.z + explodeAmt * 0.028;
    });
    const liftY = Math.max(explodeAmt * 0.088, slideAmt * 0.115, swapBounce);
    targets.cores.forEach((c) => {
      const bp = basePos.get(c.uuid);
      c.position.y = bp.y + liftY;
    });

    let camMoving = false;
    if (camAnim) {
      const camLerp = REDUCED_MOTION ? 1 : 0.12;
      camera.position.lerp(camAnim.pos, camLerp);
      controls.target.lerp(camAnim.tgt, camLerp);
      if (
        camera.position.distanceTo(camAnim.pos) < 0.002 &&
        controls.target.distanceTo(camAnim.tgt) < 0.002
      ) {
        camera.position.copy(camAnim.pos);
        controls.target.copy(camAnim.tgt);
        camAnim = null;
      } else {
        camMoving = true;
      }
    }

    const dampingActive = controls.update();
    renderer.render(scene, camera);

    const animActive =
      Math.abs(eTarget - explodeAmt) > 0.001 ||
      Math.abs(sTarget - slideAmt) > 0.001 ||
      swapPhase > 0 ||
      camMoving ||
      dampingActive;

    if (animActive) {
      rafId = requestAnimationFrame(tick);
    }
  }

  function requestRender() {
    if (rafId !== null || isFallbackActive || !isInView || document.hidden) return;
    rafId = requestAnimationFrame(tick);
  }

  controls.addEventListener('change', requestRender);
  controls.addEventListener('start', cancelCamAnim);

  const loader = new GLTFLoader();
  function loadGlb() {
    loadStarted = true;
    const token = ++loadToken;
    clearLoadTimers();
    basePos.clear();
    baseEmit.clear();
    baseColor.clear();
    origCoreMaps.clear();
    targets.pivL = null;
    targets.pivC = null;
    targets.pivR = null;
    targets.splineR = null;
    targets.cores = [];
    targets.splines = [];
    targets.coreMats = [];
    targets.coreSlotMats = {};
    targets.ledMats = [];
    targets.emissiveMats = [];
    isModelReady = false;
    userChosePreview = false;

    setControlsEnabled(false);
    fallback.classList.add('hidden');
    if (fallbackBar) fallbackBar.classList.add('hidden');
    if (btnShowPreview) btnShowPreview.classList.add('hidden');
    renderer.domElement.classList.remove('hidden');
    overlay.classList.remove('hidden');
    isFallbackActive = false;
    loadText.textContent = '正在加载 3D 榫卯模型… 0%';

    let settled = false;
    slowTimer = setTimeout(() => {
      if (!settled && token === loadToken && btnShowPreview) {
        btnShowPreview.classList.remove('hidden');
      }
    }, 8000);
    timeoutTimer = setTimeout(() => {
      if (!settled && token === loadToken) {
        showFallback('当前网络加载 3D 较慢，已展示实尺渲染图', 'retry');
        notifyGlbSettled();
      }
    }, 18000);

    loader.load(
      './assets/zhiling_screen_lamp.glb',
      (gltf) => {
        if (token !== loadToken) {
          disposeModel(gltf.scene);
          return;
        }
        settled = true;
        clearLoadTimers();

        if (activeModel) {
          scene.remove(activeModel);
          disposeModel(activeModel);
          activeModel = null;
        }

        const model = gltf.scene;
        const seenMats = new Set();
        model.traverse((node) => {
          if (node.name) {
            basePos.set(node.uuid, node.position.clone());
            if (node.name === 'Pivot_Left') targets.pivL = node;
            else if (node.name === 'Pivot_Center') targets.pivC = node;
            else if (node.name === 'Pivot_Right') targets.pivR = node;
            else if (node.name.startsWith('Core_')) targets.cores.push(node);
            else if (node.name.startsWith('Splines_')) {
              targets.splines.push(node);
              if (node.name === 'Splines_Right') targets.splineR = node;
            }
          }
          if (node.isMesh && node.material) {
            const mats = Array.isArray(node.material) ? node.material : [node.material];
            mats.forEach((m) => {
              if (!m || seenMats.has(m.uuid)) return;
              seenMats.add(m.uuid);
              if (m.name && m.name.includes('Walnut') && m.color) {
                m.color.multiplyScalar(1.42);
                m.roughness = 0.5;
              }
              if (m.name && m.name.startsWith('Core_Glow_')) {
                if (m.color) baseColor.set(m.uuid, m.color.clone());
                baseEmit.set(m.uuid, m.emissiveIntensity || 1.35);
                origCoreMaps.set(m.uuid, { map: m.map, emissiveMap: m.emissiveMap });
                if (m.name.includes('Left')) targets.coreSlotMats.left = m;
                else if (m.name.includes('Center')) targets.coreSlotMats.center = m;
                else if (m.name.includes('Right')) targets.coreSlotMats.right = m;
                targets.coreMats.push(m);
                targets.emissiveMats.push(m);
              } else if (m.emissiveIntensity && m.emissiveIntensity > 0) {
                baseEmit.set(m.uuid, m.emissiveIntensity);
                targets.ledMats.push(m);
                targets.emissiveMats.push(m);
              }
            });
          }
        });

        const box = new THREE.Box3().setFromObject(model);
        const center = box.getCenter(new THREE.Vector3());
        model.position.x -= center.x;
        model.position.z -= center.z;
        model.position.y -= box.min.y;
        scene.add(model);
        activeModel = model;
        isModelReady = true;

        if (targets.pivL) basePos.set(targets.pivL.uuid, targets.pivL.position.clone());
        if (targets.pivR) basePos.set(targets.pivR.uuid, targets.pivR.position.clone());

        applySeasonMaps(currentSeason);
        applyVisualState();

        if (userChosePreview) {
          showFallback('3D 模型已就绪，可切换至交互视图', 'enter');
        } else {
          showCanvas();
        }
        notifyGlbSettled();
      },
      (xhr) => {
        if (token !== loadToken || settled) return;
        if (xhr.total > 0) {
          const pct = Math.min(100, Math.round((xhr.loaded / xhr.total) * 100));
          loadText.textContent = `正在加载 3D 榫卯模型… ${pct}%`;
        } else {
          loadText.textContent = `正在加载 3D 榫卯模型… ${(xhr.loaded / 1048576).toFixed(2)} MB`;
        }
      },
      () => {
        if (token !== loadToken) return;
        settled = true;
        clearLoadTimers();
        showFallback('3D 模型加载失败，已展示实尺渲染图', 'retry');
        notifyGlbSettled();
      }
    );
  }

  if (btnShowPreview) {
    btnShowPreview.addEventListener('click', () => {
      clearLoadTimers();
      userChosePreview = true;
      showFallback('已切换为实尺渲染图，后台仍在继续加载 3D', 'retry');
    });
  }
  if (btnRetry3d) {
    btnRetry3d.addEventListener('click', () => {
      if (btnRetry3d.dataset.mode === 'enter' && isModelReady) {
        showCanvas();
      } else {
        loadGlb();
      }
    });
  }

  // Lazy load GLB when section approaches viewport
  setControlsEnabled(false);
  if ('IntersectionObserver' in window && labSection) {
    const loadObs = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting) && !loadStarted) {
          loadObs.disconnect();
          loadGlb();
        }
      },
      { rootMargin: '240px 0px' }
    );
    loadObs.observe(labSection);

    const viewObs = new IntersectionObserver(
      (entries) => {
        isInView = entries.some((e) => e.isIntersecting);
        if (isInView) {
          requestRender();
        } else {
          if (isTouchMode()) setTouchUnlocked(false);
          if (rafId !== null) {
            cancelAnimationFrame(rafId);
            rafId = null;
          }
        }
      },
      { threshold: 0.01 }
    );
    viewObs.observe(container);
  } else {
    loadGlb();
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && rafId !== null) {
      cancelAnimationFrame(rafId);
      rafId = null;
    } else if (!document.hidden && isInView) {
      requestRender();
    }
  });

  // Toolbar controls
  btnExplode.addEventListener('click', () => {
    isExploded = !isExploded;
    btnExplode.classList.toggle('active', isExploded);
    btnExplode.setAttribute('aria-pressed', String(isExploded));
    requestRender();
  });

  btnSlide.addEventListener('click', () => {
    isSlid = !isSlid;
    btnSlide.classList.toggle('active', isSlid);
    btnSlide.setAttribute('aria-pressed', String(isSlid));
    requestRender();
  });

  btnGlow.addEventListener('click', () => {
    glowOn = !glowOn;
    applyVisualState();
    requestRender();
  });

  btnReset.addEventListener('click', () => {
    isExploded = false;
    isSlid = false;
    btnExplode.classList.remove('active');
    btnSlide.classList.remove('active');
    btnExplode.setAttribute('aria-pressed', 'false');
    btnSlide.setAttribute('aria-pressed', 'false');
    setFocusActive(null);
    startCamAnim(getDefaultCam(), DEFAULT_TGT);
  });

  // Season swap controls (real triptych texture swap with slide animation)
  seasonBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const next = btn.dataset.season || 'default';
      if (next === currentSeason && !REDUCED_MOTION) return;
      currentSeason = next;
      const reqId = ++seasonReqToken;
      seasonBtns.forEach((b) => {
        const active = b.dataset.season === currentSeason;
        b.classList.toggle('active', active);
        b.setAttribute('aria-pressed', String(active));
      });
      const preset = SEASON_PRESETS[next] || SEASON_PRESETS.default;

      if (next === 'default') {
        if (REDUCED_MOTION) {
          applySeasonMaps('default');
          applyVisualState();
        } else {
          pendingSwapKey = 'default';
          swapPhase = 1;
        }
        requestRender();
        return;
      }

      if (seasonTexCache.has(next)) {
        if (REDUCED_MOTION) {
          applySeasonMaps(next);
          applyVisualState();
        } else {
          pendingSwapKey = next;
          swapPhase = 1;
        }
        requestRender();
        return;
      }

      if (seasonStatusEl) seasonStatusEl.textContent = `正在载入${preset.label}屏芯…`;
      loadSeasonSlices(next)
        .then(() => {
          if (reqId !== seasonReqToken) return;
          if (REDUCED_MOTION) {
            applySeasonMaps(next);
            applyVisualState();
          } else {
            pendingSwapKey = next;
            swapPhase = 1;
          }
          requestRender();
        })
        .catch(() => {
          if (reqId !== seasonReqToken) return;
          if (seasonStatusEl) seasonStatusEl.textContent = `${preset.label}贴图加载失败，已保留原画面`;
        });
    });
  });

  // Spec card camera focus
  focusBtns.forEach((btn) => {
    btn.addEventListener('click', () => focusOnPart(btn.dataset.focus));
  });

  function onResize() {
    const w = container.clientWidth;
    const h = Math.max(container.clientHeight, 1);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h);
    if (!isTouchMode()) controls.enabled = true;
    requestRender();
  }
  window.addEventListener('resize', onResize);
  if ('ResizeObserver' in window) {
    const ro = new ResizeObserver(() => onResize());
    ro.observe(container);
  }
}

/* =========================================================
   2. AI Pattern Evolution Compare Slider
   ========================================================= */
function initCompareSlider() {
  const pairs = {
    'art-ai': {
      top: './assets/compare_01_art.jpg',
      base: './assets/compare_02_voronoi.jpg',
      l: '传统青绿山水',
      r: 'AI 冰裂线框',
    },
    'ai-laser': {
      top: './assets/compare_02_voronoi.jpg',
      base: './assets/compare_03_laser.jpg',
      l: 'AI 冰裂线框',
      r: '激光微雕成品',
    },
    'art-laser': {
      top: './assets/compare_01_art.jpg',
      base: './assets/compare_03_laser.jpg',
      l: '传统青绿山水',
      r: '激光微雕成品',
    },
  };

  const frame = document.getElementById('compare-frame');
  const range = document.getElementById('cmp-range');
  const overlay = document.getElementById('cmp-overlay');
  const handle = document.getElementById('cmp-handle');
  const imgTop = document.getElementById('cmp-top');
  const imgBase = document.getElementById('cmp-base');
  const lblL = document.getElementById('cmp-label-l');
  const lblR = document.getElementById('cmp-label-r');
  const stageTabs = Array.from(document.querySelectorAll('.stage-tab[data-pair]'));
  const processBtns = Array.from(document.querySelectorAll('.process-btn[data-pair]'));

  let currentSplit = Number(range.value) || 50;
  let splitAnimId = null;

  function cancelSplitAnim() {
    if (splitAnimId !== null) {
      cancelAnimationFrame(splitAnimId);
      splitAnimId = null;
    }
  }

  function setPct(v) {
    currentSplit = v;
    overlay.style.clipPath = `inset(0 ${100 - v}% 0 0)`;
    handle.style.left = `${v}%`;
  }

  function animateSplitTo(target) {
    cancelSplitAnim();
    if (REDUCED_MOTION || Math.abs(target - currentSplit) < 0.5) {
      range.value = String(target);
      setPct(target);
      return;
    }
    const start = currentSplit;
    const startTime = performance.now();
    const duration = 260;
    function step(now) {
      const t = Math.min(1, (now - startTime) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      const val = start + (target - start) * eased;
      range.value = String(Math.round(val));
      setPct(val);
      if (t < 1) {
        splitAnimId = requestAnimationFrame(step);
      } else {
        splitAnimId = null;
        range.value = String(target);
        setPct(target);
      }
    }
    splitAnimId = requestAnimationFrame(step);
  }

  function syncActiveState(pairKey) {
    stageTabs.forEach((b) => {
      const active = b.dataset.pair === pairKey;
      b.classList.toggle('active', active);
      b.setAttribute('aria-selected', String(active));
    });
    processBtns.forEach((b) => {
      const active = b.dataset.pair === pairKey;
      const item = b.closest('.process-item');
      if (item) item.classList.toggle('active', active);
      b.setAttribute('aria-pressed', String(active));
      const cue = b.querySelector('.process-cue');
      if (cue) cue.textContent = active ? '当前对比' : '点击对比';
    });
  }

  function selectPair(pairKey, targetSplit = 50, animateSplit = false) {
    const cfg = pairs[pairKey];
    if (!cfg) return;
    syncActiveState(pairKey);
    imgTop.src = cfg.top;
    imgBase.src = cfg.base;
    lblL.textContent = cfg.l;
    lblR.textContent = cfg.r;
    if (animateSplit) {
      animateSplitTo(targetSplit);
    } else {
      cancelSplitAnim();
      range.value = String(targetSplit);
      setPct(targetSplit);
    }
  }

  range.addEventListener('input', () => {
    cancelSplitAnim();
    setPct(Number(range.value));
  });
  range.addEventListener('focus', () => frame.classList.add('is-focused'));
  range.addEventListener('blur', () => frame.classList.remove('is-focused'));

  stageTabs.forEach((btn) => {
    btn.addEventListener('click', () => selectPair(btn.dataset.pair, 50, false));
  });
  processBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const targetSplit = Number(btn.dataset.split);
      selectPair(btn.dataset.pair, Number.isFinite(targetSplit) ? targetSplit : 50, true);
    });
  });

  syncActiveState('art-ai');
}

/* =========================================================
   3. Lightbox Modal for Render Thumbs
   ========================================================= */
function initLightbox() {
  const lightbox = document.getElementById('lightbox');
  const backdrop = document.getElementById('lightbox-backdrop');
  const closeBtn = document.getElementById('lightbox-close');
  const imgEl = document.getElementById('lightbox-img');
  const capEl = document.getElementById('lightbox-caption');
  if (!lightbox) return;

  let lastTrigger = null;

  function open(src, caption, trigger) {
    lastTrigger = trigger || null;
    imgEl.src = src;
    imgEl.alt = caption || '放大预览';
    capEl.textContent = caption || '';
    lightbox.classList.remove('hidden');
    closeBtn.focus();
  }

  function close() {
    if (lightbox.classList.contains('hidden')) return;
    lightbox.classList.add('hidden');
    imgEl.src = '';
    if (lastTrigger) {
      lastTrigger.focus();
      lastTrigger = null;
    }
  }

  document.querySelectorAll('.thumb-trigger[data-lightbox-src]').forEach((btn) => {
    btn.addEventListener('click', () => {
      open(btn.dataset.lightboxSrc, btn.dataset.lightboxCaption, btn);
    });
  });
  backdrop.addEventListener('click', close);
  closeBtn.addEventListener('click', close);
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') close();
  });
}

/* =========================================================
   4. Shared Pan / Double-Click Reset Viewport Helper
   ========================================================= */
function bindPanViewport(viewport, onReset) {
  let dragging = false;
  let startX = 0;
  let startY = 0;
  let startLeft = 0;
  let startTop = 0;

  viewport.addEventListener('mousedown', (e) => {
    if (e.button !== 0) return;
    dragging = true;
    startX = e.clientX;
    startY = e.clientY;
    startLeft = viewport.scrollLeft;
    startTop = viewport.scrollTop;
    viewport.classList.add('is-panning');
  });

  window.addEventListener('mousemove', (e) => {
    if (!dragging) return;
    viewport.scrollLeft = startLeft - (e.clientX - startX);
    viewport.scrollTop = startTop - (e.clientY - startY);
  });

  window.addEventListener('mouseup', () => {
    if (!dragging) return;
    dragging = false;
    viewport.classList.remove('is-panning');
  });

  viewport.addEventListener('dblclick', () => {
    if (typeof onReset === 'function') onReset();
  });
}

/* =========================================================
   5. PS / AI / CAD Source Inspector Tabs
   ========================================================= */
function initSourceStudio() {
  const studioSection = document.getElementById('source-studio');
  let aiOutlinePreloaded = false;

  document.querySelectorAll('.studio-tab').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.studio-tab').forEach((b) => {
        b.classList.remove('active');
        b.setAttribute('aria-selected', 'false');
      });
      document.querySelectorAll('.studio-panel').forEach((p) => p.classList.remove('active'));
      btn.classList.add('active');
      btn.setAttribute('aria-selected', 'true');
      const targetPanel = document.getElementById(`panel-${btn.dataset.tab}`);
      if (targetPanel) targetPanel.classList.add('active');

      if (btn.dataset.tab === 'ai' && !aiOutlinePreloaded) {
        aiOutlinePreloaded = true;
        const preload = new Image();
        preload.src = './assets/ai_preview_outline.svg';
      }
      if (btn.dataset.tab === 'cad') {
        loadCadSvgOnce();
      }
    });
  });

  // --- PS Layers ---
  const psLayers = [
    { id: 'L06', name: '中式排版标题与 CTA 按钮', tag: 'TEXT/UI' },
    { id: 'L05', name: 'CAD 三视图与规格参数框', tag: 'CAD' },
    { id: 'L04', name: 'Blender 3D 渲染与爆炸图', tag: '3D' },
    { id: 'L03', name: 'AI 纹样演化与工艺卡片', tag: 'CARDS' },
    { id: 'L02', name: 'Hero 桌面光影主视觉', tag: 'HERO' },
    { id: 'L01', name: '浅灰泥底墙与深墨暗房背景', tag: 'BG' },
  ];
  const state = Object.fromEntries(psLayers.map((l) => [l.id, true]));
  const listEl = document.getElementById('ps-layer-list');
  const opRange = document.getElementById('ps-text-opacity');
  const opVal = document.getElementById('ps-opacity-val');
  const psCanvasStage = document.getElementById('ps-canvas-stage');
  const psToggleBg = document.getElementById('ps-toggle-bg');

  function setPsDarkBg(isDark) {
    if (!psCanvasStage || !psToggleBg) return;
    psCanvasStage.classList.toggle('stage-dark', isDark);
    psToggleBg.setAttribute('aria-pressed', String(isDark));
    psToggleBg.textContent = isDark ? '浅色底板' : '深色底板';
  }

  function syncPs() {
    psLayers.forEach((l) => {
      const img = document.querySelector(`.ps-layer-img[data-layer="${l.id}"]`);
      if (img) {
        const vis = state[l.id];
        img.style.display = vis ? 'block' : 'none';
        if (l.id === 'L06') img.style.opacity = String(Number(opRange.value) / 100);
      }
      const row = listEl.querySelector(`.layer-row[data-layer="${l.id}"]`);
      if (row) {
        row.classList.toggle('visible', state[l.id]);
        row.classList.toggle('hidden-layer', !state[l.id]);
        const eye = row.querySelector('.eye-btn');
        eye.textContent = state[l.id] ? '●' : '○';
        eye.setAttribute('aria-pressed', String(state[l.id]));
      }
    });
  }

  psLayers.forEach((l) => {
    const li = document.createElement('li');
    li.className = 'layer-row visible';
    li.dataset.layer = l.id;
    li.innerHTML = `<button class="eye-btn" type="button" aria-label="开关图层 ${l.name}" aria-pressed="true">●</button><span>${l.id} ${l.name}</span><span class="layer-tag">${l.tag}</span>`;
    li.addEventListener('click', () => {
      state[l.id] = !state[l.id];
      syncPs();
    });
    listEl.appendChild(li);
  });

  opRange.addEventListener('input', () => {
    opVal.textContent = `${opRange.value}%`;
    syncPs();
  });
  document.getElementById('ps-show-all').addEventListener('click', () => {
    psLayers.forEach((l) => (state[l.id] = true));
    opRange.value = 100;
    opVal.textContent = '100%';
    setPsDarkBg(false);
    syncPs();
  });
  document.getElementById('ps-only-text').addEventListener('click', () => {
    psLayers.forEach((l) => (state[l.id] = l.id === 'L06'));
    setPsDarkBg(false);
    syncPs();
  });
  if (psToggleBg) {
    psToggleBg.addEventListener('click', () => {
      setPsDarkBg(!psCanvasStage.classList.contains('stage-dark'));
    });
  }
  syncPs();

  // --- AI Vector Preview / Outline toggle & Zoom ---
  let aiZoom = 1;
  let aiOutlineMode = false;
  const aiPanel = document.getElementById('panel-ai');
  const aiImg = document.getElementById('ai-img');
  const aiStage = document.getElementById('ai-stage');
  const aiViewport = document.getElementById('ai-viewport');
  const aiZoomVal = document.getElementById('ai-zoom-val');
  const btnFill = document.getElementById('ai-mode-filled');
  const btnOut = document.getElementById('ai-mode-outline');

  function setAiMode(outline) {
    aiOutlineMode = outline;
    btnFill.classList.toggle('active', !outline);
    btnOut.classList.toggle('active', outline);
    aiImg.src = outline ? './assets/ai_preview_outline.svg' : './assets/ai_preview_filled.svg';
  }

  function applyAiZoom() {
    aiStage.style.width = `${Math.round(aiZoom * 100)}%`;
    aiZoomVal.textContent = `${Math.round(aiZoom * 100)}%`;
  }

  function resetAiZoom() {
    aiZoom = 1;
    applyAiZoom();
    aiViewport.scrollLeft = 0;
    aiViewport.scrollTop = 0;
  }

  btnFill.addEventListener('click', () => setAiMode(false));
  btnOut.addEventListener('click', () => setAiMode(true));
  document.getElementById('ai-zoom-in').addEventListener('click', () => {
    aiZoom = Math.min(2.6, +(aiZoom + 0.25).toFixed(2));
    applyAiZoom();
  });
  document.getElementById('ai-zoom-out').addEventListener('click', () => {
    aiZoom = Math.max(0.75, +(aiZoom - 0.25).toFixed(2));
    applyAiZoom();
  });
  document.getElementById('ai-zoom-reset').addEventListener('click', resetAiZoom);
  bindPanViewport(aiViewport, resetAiZoom);

  // Real Ctrl+Y / Cmd+Y shortcut when AI panel is active
  document.addEventListener('keydown', (e) => {
    if (!(e.ctrlKey || e.metaKey) || e.key.toLowerCase() !== 'y') return;
    if (!aiPanel || !aiPanel.classList.contains('active')) return;
    e.preventDefault();
    setAiMode(!aiOutlineMode);
  });

  // --- CAD Inline SVG Layer Toggle & Zoom ---
  let cadZoom = 1;
  let cadLoaded = false;
  let cadLoading = false;
  const cadStage = document.getElementById('cad-stage');
  const cadViewport = document.getElementById('cad-viewport');
  const cadZoomVal = document.getElementById('cad-zoom-val');

  function applyCadZoom() {
    cadStage.style.width = `${Math.round(cadZoom * 100)}%`;
    cadZoomVal.textContent = `${Math.round(cadZoom * 100)}%`;
  }

  function resetCadZoom() {
    cadZoom = 1;
    applyCadZoom();
    cadViewport.scrollLeft = 0;
    cadViewport.scrollTop = 0;
  }

  function syncCadLayers() {
    document.querySelectorAll('#cad-toggles input[type="checkbox"]').forEach((cb) => {
      const g = cadStage.querySelector(`#${cb.dataset.gid}`);
      if (g) g.style.display = cb.checked ? 'inline' : 'none';
    });
  }

  function loadCadSvgOnce() {
    if (cadLoaded || cadLoading) return;
    cadLoading = true;
    fetch('./assets/cad_dark_preview.svg')
      .then((r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.text();
      })
      .then((svgText) => {
        cadLoaded = true;
        cadLoading = false;
        cadStage.innerHTML = svgText;
        syncCadLayers();
        applyCadZoom();
      })
      .catch(() => {
        cadLoading = false;
        cadStage.innerHTML = '<p class="cad-loading">本地文件协议下请通过 HTTP 服务预览分层 CAD，或直接点击下方下载 DXF 源文件。</p>';
      });
  }

  document.querySelectorAll('#cad-toggles input[type="checkbox"]').forEach((cb) => {
    cb.addEventListener('change', syncCadLayers);
  });

  // Preload CAD only when both source-studio is near viewport and GLB has settled
  let glbSettled = false;
  let studioNear = false;
  window.addEventListener(
    'zhiling-glb-settled',
    () => {
      glbSettled = true;
      if (studioNear) loadCadSvgOnce();
    },
    { once: true }
  );
  if ('IntersectionObserver' in window && studioSection) {
    const cadObs = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          studioNear = true;
          if (glbSettled) loadCadSvgOnce();
          cadObs.disconnect();
        }
      },
      { rootMargin: '200px 0px' }
    );
    cadObs.observe(studioSection);
  }

  document.getElementById('cad-zoom-in').addEventListener('click', () => {
    cadZoom = Math.min(3.0, +(cadZoom + 0.25).toFixed(2));
    applyCadZoom();
  });
  document.getElementById('cad-zoom-out').addEventListener('click', () => {
    cadZoom = Math.max(0.75, +(cadZoom - 0.25).toFixed(2));
    applyCadZoom();
  });
  document.getElementById('cad-zoom-reset').addEventListener('click', resetCadZoom);
  bindPanViewport(cadViewport, resetCadZoom);
}

/* =========================================================
   6. Navigation Scroll-Spy
   ========================================================= */
function initScrollSpy() {
  if (!('IntersectionObserver' in window)) return;
  const navLinks = Array.from(document.querySelectorAll('.nav-links a[href^="#"]'));
  const sections = navLinks
    .map((a) => document.querySelector(a.getAttribute('href')))
    .filter(Boolean);
  if (!sections.length) return;

  function clearActive() {
    navLinks.forEach((a) => {
      a.classList.remove('active');
      a.removeAttribute('aria-current');
    });
  }

  function isNearTop() {
    return window.scrollY < Math.max(220, window.innerHeight * 0.35);
  }

  window.addEventListener(
    'scroll',
    () => {
      if (isNearTop()) clearActive();
    },
    { passive: true }
  );

  const observer = new IntersectionObserver(
    (entries) => {
      if (isNearTop()) {
        clearActive();
        return;
      }
      const visible = entries
        .filter((e) => e.isIntersecting)
        .sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0];
      if (!visible) return;
      const id = `#${visible.target.id}`;
      navLinks.forEach((a) => {
        const active = a.getAttribute('href') === id;
        a.classList.toggle('active', active);
        if (active) a.setAttribute('aria-current', 'location');
        else a.removeAttribute('aria-current');
      });
    },
    { rootMargin: '-28% 0px -55% 0px', threshold: [0.1, 0.35, 0.6] }
  );
  sections.forEach((sec) => observer.observe(sec));
}

document.addEventListener('DOMContentLoaded', () => {
  initThreeLab();
  initCompareSlider();
  initLightbox();
  initSourceStudio();
  initScrollSpy();
});
