// Renderer, kamera, OrbitControls, yorug'lik, protsedurali muhit (RoomEnvironment — yuklab olinmaydi), pol.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

export function createScene(container, { floorY = -0.72, cameraLimits = {} } = {}) {
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(container.clientWidth, container.clientHeight);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x1b1c20);
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  pmrem.dispose();

  const camera = new THREE.PerspectiveCamera(40, container.clientWidth / container.clientHeight, 0.02, 50);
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

  scene.add(new THREE.HemisphereLight(0xffffff, 0x2a2622, 0.5));
  const key = new THREE.DirectionalLight(0xfff4e6, 2.2);
  key.position.set(1.2, 2.4, 1.6);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  key.shadow.bias = -0.0004;
  key.shadow.normalBias = 0.01;
  Object.assign(key.shadow.camera, { left: -1.6, right: 1.6, top: 1.6, bottom: -1.6, near: 0.5, far: 7 });
  scene.add(key);

  const floor = new THREE.Mesh(
    new THREE.CircleGeometry(6, 64),
    new THREE.MeshStandardMaterial({ color: 0x3a3430, roughness: 0.85 }),
  );
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = floorY;
  floor.receiveShadow = true;
  scene.add(floor);

  const onResize = () => {
    camera.aspect = container.clientWidth / container.clientHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(container.clientWidth, container.clientHeight);
  };
  window.addEventListener('resize', onResize);

  return { renderer, scene, camera, controls };
}
