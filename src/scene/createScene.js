// Renderer, kamera, OrbitControls va konsert sahnasi: protsedural studiya env (PMREM), spot + fill + rim yorug'lik,
// yog'och sahna poli, parda, qorong'i zal fon, contact shadow, post (bloom) — hammasi lokal, yuklab olinmaydi.
// Sifat darajasi (fx): 2 — bloom (MSAA HalfFloat), 1 — postsiz, 0 — postsiz + pixelRatio 1 + kichik soya.
// (r188 WebGL addon'larida SSAO/GTAO pass yo'q — AO o'rnini contact shadow bosadi.)
// ?fx=0..2 — qo'lda (moslashuv o'chadi); aks holda kuchsiz qurilmada 1 dan, FPS < 45 bo'lsa bosqichma-bosqich pasayadi.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { makeStageFloorTextures, makeCurtainTextures, makeBlobTexture } from './textures.js';

const FPS_MIN = 45;

function detectStartLevel() {
  const q = new URLSearchParams(location.search).get('fx');
  if (q !== null && /^[0-2]$/.test(q)) return { level: Number(q), adaptive: false };
  const coarse = window.matchMedia?.('(pointer: coarse)').matches;
  const weak = (navigator.hardwareConcurrency ?? 8) <= 4 || (navigator.deviceMemory ?? 8) <= 4;
  return { level: coarse || weak ? 1 : 2, adaptive: true };
}

/** Studiya muhiti (faqat aks uchun): qorong'i xona + yumshoq yorug' panellar — qora lakda uzun blik chiziqlari */
function studioEnvironment(renderer) {
  const env = new THREE.Scene();
  const room = new THREE.Mesh(
    new THREE.BoxGeometry(20, 10, 20),
    new THREE.MeshBasicMaterial({ color: 0x0b0a09, side: THREE.BackSide }),
  );
  room.position.y = 4;
  env.add(room);
  const panel = (w, h, pos, look, rgb, k) => {
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(w, h),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(...rgb).multiplyScalar(k), side: THREE.DoubleSide }),
    );
    m.position.set(...pos);
    m.lookAt(...look);
    env.add(m);
  };
  panel(5, 1.6, [0.8, 6, 2.5], [0, 0, 0], [1, 0.93, 0.84], 5); // asosiy (yuqori-old) softbox
  panel(0.5, 5, [-6, 3, 1.5], [0, 1, 0], [0.97, 0.97, 1], 3); // chap tik chiziq
  panel(0.5, 5, [6, 3, -2], [0, 1, 0], [1, 0.95, 0.9], 2.2); // o'ng orqa chiziq
  panel(3, 0.6, [0, 3, -7], [0, 1, 0], [1, 0.85, 0.65], 1.5); // orqa (parda yorug'i)
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(20, 20), new THREE.MeshBasicMaterial({ color: 0x1e140d }));
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -0.7;
  env.add(floor);
  const pmrem = new THREE.PMREMGenerator(renderer);
  const tex = pmrem.fromScene(env, 0.035).texture;
  pmrem.dispose();
  env.traverse((o) => {
    o.geometry?.dispose();
    o.material?.dispose();
  });
  return tex;
}

/** Zal fon: tepada deyarli qora, gorizontda iliq qorong'i, parda ortida yengil nur */
function hallBackground() {
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        float h = vDir.y;
        vec3 col = mix(vec3(0.016, 0.012, 0.010), vec3(0.002, 0.002, 0.003), smoothstep(-0.05, 0.55, h));
        float g = max(dot(vDir, normalize(vec3(0.0, 0.2, -1.0))), 0.0);
        col += vec3(0.030, 0.020, 0.012) * pow(g, 5.0);
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const m = new THREE.Mesh(new THREE.SphereGeometry(30, 32, 16), mat);
  m.renderOrder = -1;
  m.frustumCulled = false;
  return m;
}

export function createScene(container, { floorY = -0.72, cameraLimits = {} } = {}) {
  const start = detectStartLevel();
  const dpr = window.devicePixelRatio || 1;
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(dpr, start.level >= 2 ? 1.5 : 1.25));
  renderer.setSize(container.clientWidth, container.clientHeight);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap; // r182+: PCF yumshoq, radius bilan
  container.appendChild(renderer.domElement);

  // Vinyetka — CSS (har darajada bepul, post'ga bog'liq emas)
  const vignette = document.createElement('div');
  vignette.style.cssText =
    'position:absolute;inset:0;pointer-events:none;background:radial-gradient(ellipse at 50% 45%, rgba(0,0,0,0) 55%, rgba(0,0,0,0.45) 100%)';
  container.appendChild(vignette);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x050506);
  scene.environment = studioEnvironment(renderer);
  scene.environmentIntensity = 1.0;
  scene.fog = new THREE.FogExp2(0x060507, 0.075);
  scene.add(hallBackground());

  const camera = new THREE.PerspectiveCamera(40, container.clientWidth / container.clientHeight, 0.02, 60);
  camera.position.set(0.15, 0.62, 1.05);

  // Kamera korpus ichiga kirmasin: target klavishlar o'rtasida (korpusdan tashqarida),
  // kamera faqat old yarim-sferada (orqada korpus va qopqoq), klavishlardan yuqorida.
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.target.set(0, 0.0, 0.06);
  controls.enableDamping = true;
  controls.minDistance = 0.3;
  controls.maxDistance = 4.5;
  controls.maxPolarAngle = Math.PI * 0.42; // klavish va pol sathidan pastga tushmaydi
  // ±81° (model torroq chegara berishi mumkin): yon tomondan ko'rish mumkin, orqaga o'tmaydi
  const maxAzimuth = cameraLimits.maxAzimuth ?? Math.PI * 0.45;
  controls.minAzimuthAngle = -maxAzimuth;
  controls.maxAzimuthAngle = maxAzimuth;
  controls.enablePan = false;
  controls.update();

  // ---------- yorug'lik: konsert sahnasi ----------
  scene.add(new THREE.HemisphereLight(0xfff2e0, 0x140d08, 0.07));

  // Asosiy spot: yuqori-old-o'ngdan, yumshoq qirrali dog' va yumshoq soya
  const key = new THREE.SpotLight(0xfff0dc, 60, 0, 0.46, 0.8, 2);
  key.position.set(1.5, 3.9, 2.4);
  key.target.position.set(0, -0.35, -0.15);
  key.castShadow = true;
  key.shadow.mapSize.set(start.level === 0 ? 1024 : 2048, start.level === 0 ? 1024 : 2048);
  key.shadow.radius = 5;
  key.shadow.bias = -0.00015;
  key.shadow.normalBias = 0.025; // yuz/qosh ostidagi qora chiziq (shadow acne) bo'lmasin
  key.shadow.camera.near = 1.5;
  key.shadow.camera.far = 9;
  scene.add(key, key.target);

  // Yumshoq fill: chap-old, sovuqroq, soyasiz
  const fill = new THREE.DirectionalLight(0xdfe8ff, 0.35);
  fill.position.set(-2.5, 1.6, 2.2);
  scene.add(fill);

  // Rim: orqa-chapdan, siluet chetini ajratadi (soch, yelka, qopqoq qirrasi)
  const rim = new THREE.DirectionalLight(0xe2e9ff, 0.75);
  rim.position.set(-1.2, 2.6, -3.2);
  scene.add(rim);

  // Bounce: pianino (nota tokchasi, klavishlar) qaytargan iliq yorug' — pianinochi yuzi/qosh osti qorayib qolmasin
  const bounce = new THREE.DirectionalLight(0xffe2c4, 0.3);
  bounce.position.set(0.2, 0.25, -2);
  scene.add(bounce);

  // Parda yuvish yorug'i: pianino ortidagi pardada yumshoq iliq dog'
  const wash = new THREE.SpotLight(0xffc890, 60, 0, 0.42, 1.0, 2);
  wash.position.set(0, 4.2, 0.5);
  wash.target.position.set(0, 0.8, -6.2);
  scene.add(wash, wash.target);

  // ---------- sahna poli: yog'och taxta, roughness farqi ----------
  const aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const floorTex = makeStageFloorTextures();
  const FLOOR_SIZE = 16;
  for (const t of [floorTex.map, floorTex.roughnessMap]) {
    t.repeat.set(FLOOR_SIZE / 2, FLOOR_SIZE / 2);
    t.anisotropy = aniso;
  }
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(FLOOR_SIZE, FLOOR_SIZE),
    new THREE.MeshStandardMaterial({
      map: floorTex.map,
      roughnessMap: floorTex.roughnessMap,
      roughness: 1,
      metalness: 0,
      envMapIntensity: 0.35,
    }),
  );
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = floorY;
  floor.receiveShadow = true;
  scene.add(floor);

  // ---------- parda: pianino ortida yoy, burmalar normal map'da ----------
  const curtainTex = makeCurtainTextures();
  curtainTex.map.repeat.set(26, 1);
  curtainTex.normalMap.repeat.set(26, 1);
  const CURTAIN_R = 6.5;
  const CURTAIN_H = 7;
  const curtain = new THREE.Mesh(
    new THREE.CylinderGeometry(CURTAIN_R, CURTAIN_R, CURTAIN_H, 96, 1, true, Math.PI * 0.35, Math.PI * 1.3),
    new THREE.MeshStandardMaterial({
      color: 0x5a1018,
      map: curtainTex.map,
      normalMap: curtainTex.normalMap,
      normalScale: new THREE.Vector2(1.2, 1.2),
      roughness: 0.92,
      side: THREE.BackSide,
      envMapIntensity: 0.15,
    }),
  );
  curtain.position.y = floorY + CURTAIN_H / 2;
  scene.add(curtain);

  // ---------- contact shadow: obyekt tagida yumshoq qorong'i dog' ----------
  const blobTex = makeBlobTexture();
  function addContactShadow(object3D, { scale = 1.25, opacity = 0.6 } = {}) {
    object3D.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(object3D);
    if (box.isEmpty()) return null;
    const size = box.getSize(new THREE.Vector3());
    const c = box.getCenter(new THREE.Vector3());
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(size.x * scale, size.z * scale),
      new THREE.MeshBasicMaterial({ map: blobTex, transparent: true, opacity, depthWrite: false, color: 0x000000 }),
    );
    m.rotation.x = -Math.PI / 2;
    m.position.set(c.x, floorY + 0.002, c.z);
    m.renderOrder = 1;
    scene.add(m);
    return m;
  }

  // ---------- post: bloom, moslashuvchan ----------
  let level = start.level;
  let composer = null;
  let bloom = null;
  const w = () => container.clientWidth;
  const h = () => container.clientHeight;
  function buildComposer() {
    const rt = new THREE.WebGLRenderTarget(w(), h(), { type: THREE.HalfFloatType, samples: 4 });
    composer = new EffectComposer(renderer, rt);
    composer.setPixelRatio(renderer.getPixelRatio());
    composer.setSize(w(), h());
    composer.addPass(new RenderPass(scene, camera));
    bloom = new UnrealBloomPass(new THREE.Vector2(w() / 2, h() / 2), 0.14, 0.4, 1.4);
    composer.addPass(bloom);
    composer.addPass(new OutputPass());
  }
  function applyLevel() {
    if (level >= 2 && !composer) buildComposer();
    if (level === 0) {
      renderer.setPixelRatio(1);
      key.shadow.mapSize.set(1024, 1024);
      key.shadow.map?.dispose();
      key.shadow.map = null;
    }
    if (composer) {
      composer.setPixelRatio(renderer.getPixelRatio());
      composer.setSize(w(), h());
    }
  }
  applyLevel();

  // FPS kuzatuvi: 3 s qizish, keyin har 2 s; FPS_MIN dan past — bir daraja pasayadi
  let frames = 0;
  let windowStart = performance.now() + 3000;
  let lastT = performance.now();
  let fps = 0;
  function render() {
    const now = performance.now();
    const gap = now - lastT;
    lastT = now;
    if (gap > 250) windowStart = now; // fon tab / to'xtash — o'lchovni qayta boshlash
    else if (now >= windowStart) {
      frames++;
      if (now - windowStart >= 2000) {
        fps = (frames * 1000) / (now - windowStart);
        if (start.adaptive && fps < FPS_MIN && level > 0) {
          level--;
          applyLevel();
          console.info(`[fx] FPS ${fps.toFixed(0)} < ${FPS_MIN}: sifat darajasi ${level}`);
        }
        frames = 0;
        windowStart = now;
      }
    }
    if (level >= 2) composer.render();
    else renderer.render(scene, camera);
  }

  const onResize = () => {
    camera.aspect = w() / h();
    camera.updateProjectionMatrix();
    renderer.setSize(w(), h());
    composer?.setSize(w(), h());
  };
  window.addEventListener('resize', onResize);

  return {
    renderer,
    scene,
    camera,
    controls,
    render,
    addContactShadow,
    get fx() {
      return { level, fps, adaptive: start.adaptive, pixelRatio: renderer.getPixelRatio() };
    },
  };
}
