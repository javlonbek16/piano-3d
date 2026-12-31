// Blender royali (public/models/grand-piano.glb) — PianoModel interfeysi, ProceduralPiano bilan bir xil.
// Nodelar: key_021…key_108 (pivot orqa-yuqori qirrada, +X burilish = old uchi pastga),
// pedal_soft|sostenuto|sustain (tinch burchak node'dan o'qiladi), qolgani statik.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { isBlackKey } from './ProceduralPiano.js';
import { makeLogoTexture } from '../scene/textures.js';

export const GLB_URL = '/models/grand-piano.glb';
const LO = 21;
const HI = 108;
const PEDALS = ['soft', 'sostenuto', 'sustain'];

function hashName(s) {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
  return h;
}

/**
 * Blender materiallarini real ko'rinishga sozlash (nomi bo'yicha). Studiya env qorong'i — aks kuchli bo'lsa ham
 * kuyib ketmaydi. Kerak bo'lsa MeshPhysicalMaterial'ga o'tkaziladi (clearcoat, sheen).
 */
function tuneMaterial(m) {
  const physical = (src) => {
    if (src.isMeshPhysicalMaterial) return src;
    const p = new THREE.MeshPhysicalMaterial();
    THREE.MeshStandardMaterial.prototype.copy.call(p, src);
    src.dispose();
    return p;
  };
  switch (m.name) {
    case 'lacquer_black': {
      // qora royal laki: to'q asos + qalin oyna-silliq clearcoat
      const p = physical(m);
      p.color.setRGB(0.006, 0.006, 0.007);
      p.roughness = 0.32;
      p.clearcoat = 1;
      p.clearcoatRoughness = 0.035;
      p.envMapIntensity = 1.0;
      return p;
    }
    case 'satin_black':
      m.roughness = 0.55;
      m.envMapIntensity = 0.6;
      return m;
    case 'key_white': {
      // fil suyagiga yaqin: iliq oq, yarim yaltiroq
      const p = physical(m);
      p.color.setRGB(0.78, 0.74, 0.63);
      p.roughness = 0.38;
      p.clearcoat = 0.25;
      p.clearcoatRoughness = 0.25;
      p.envMapIntensity = 0.8;
      return p;
    }
    case 'key_black': {
      // mat ebony
      const p = physical(m);
      p.color.setRGB(0.012, 0.010, 0.009);
      p.roughness = 0.55;
      p.clearcoat = 0.15;
      p.clearcoatRoughness = 0.4;
      p.envMapIntensity = 0.7;
      return p;
    }
    case 'brass':
      m.color.setRGB(0.80, 0.58, 0.26);
      m.metalness = 1;
      m.roughness = 0.22;
      m.envMapIntensity = 1.2;
      return m;
    case 'iron_plate_gold':
      m.metalness = 0.85;
      m.roughness = 0.38;
      m.envMapIntensity = 1.0;
      return m;
    case 'string_steel':
      m.color.setRGB(0.80, 0.80, 0.82);
      m.metalness = 1;
      m.roughness = 0.2;
      m.envMapIntensity = 1.2;
      return m;
    case 'string_copper':
      m.color.setRGB(0.76, 0.42, 0.24);
      m.metalness = 1;
      m.roughness = 0.42;
      return m;
    case 'felt_red': {
      // kigiz: mat, sheen (tola yaltirashi)
      const p = physical(m);
      p.roughness = 1;
      p.sheen = 1;
      p.sheenRoughness = 0.75;
      p.sheenColor.setRGB(0.55, 0.08, 0.1);
      p.envMapIntensity = 0.3;
      return p;
    }
    case 'soundboard_spruce': {
      // deka: archa yog'ochi, yupqa lak
      const p = physical(m);
      p.color.setRGB(0.62, 0.54, 0.43); // tekstura ustidan biroz to'qroq — spot ostida kuyib ketmasin
      p.roughness = 0.5;
      p.clearcoat = 0.35;
      p.clearcoatRoughness = 0.18;
      p.envMapIntensity = 0.7;
      return p;
    }
    default:
      return m;
  }
}

/**
 * Fallboard (klavishlar ortidagi lak panel) markazidagi oltin yozuv. Panel old yuzi z = -0.0025
 * (build_piano.py: fallboard box y 0.0025…0.030, z -0.006…0.188 → three: z = -y_blender).
 */
function fallboardLogo() {
  const m = new THREE.Mesh(
    new THREE.PlaneGeometry(0.15, 0.019),
    new THREE.MeshStandardMaterial({
      map: makeLogoTexture(),
      color: 0xd9b46a,
      metalness: 0.7,
      roughness: 0.32,
      envMapIntensity: 2,
      emissive: 0x3a2808, // qorong'i burchakda ham o'qilsin (zarhal harf spot'ni ushlaydi)
      transparent: true,
      alphaTest: 0.05,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    }),
  );
  m.name = 'fallboard_logo';
  m.position.set(0, 0.062, -0.0022);
  return m;
}

export class GltfPiano {
  constructor(url = GLB_URL) {
    this.url = url;
    this.object3D = null;
    this.keyRange = { lo: LO, hi: HI };
    this.keys = new Map();
    this.pedals = {};
    // Yon qo'llar (cheek) baland: ±72° dan ortiq azimutda kamera ularga kirib qoladi (BUG-2)
    this.cameraLimits = { maxAzimuth: Math.PI * 0.4 };
  }

  async load() {
    const gltf = await new GLTFLoader().loadAsync(this.url);
    const root = gltf.scene;
    root.name = 'GltfPiano';

    for (let midi = LO; midi <= HI; midi++) {
      const pivot = root.getObjectByName(`key_${String(midi).padStart(3, '0')}`);
      if (!pivot) throw new Error(`GLB: key_${midi} nodi yo'q`);
      this.keys.set(midi, { pivot, restRotationX: pivot.rotation.x, isBlack: isBlackKey(midi) });
    }
    for (const name of PEDALS) {
      const pivot = root.getObjectByName(`pedal_${name}`);
      if (!pivot) throw new Error(`GLB: pedal_${name} nodi yo'q`);
      pivot.userData.restRotationX = pivot.rotation.x; // KeyAnimator shu qiymatdan hisoblaydi
      this.pedals[name] = pivot;
    }

    const whiteVariants = [];
    const tuned = new Map(); // umumiy material bir marta sozlanadi
    root.traverse((o) => {
      if (!o.isMesh) return;
      o.castShadow = true;
      o.receiveShadow = true;
      if (!tuned.has(o.material)) tuned.set(o.material, tuneMaterial(o.material));
      const m = tuned.get(o.material);
      o.material = m;
      // Oq klavishlar: 4 ta variant (rang/roughness mayda farqi) — fil suyagi tabiiy notekis ko'rinadi
      if (m.name === 'key_white') {
        if (!whiteVariants.length) {
          for (let i = 0; i < 4; i++) {
            const v = m.clone();
            v.color.offsetHSL(0, (i - 1.5) * 0.006, (i - 1.5) * 0.006);
            v.roughness = m.roughness + (i - 1.5) * 0.035;
            whiteVariants.push(v);
          }
        }
        o.material = whiteVariants[hashName(o.parent?.name ?? o.name) % 4];
      }
    });

    root.add(fallboardLogo());
    root.updateMatrixWorld(true);
    this.floorY = new THREE.Box3().setFromObject(root).min.y; // -0.72 (g'ildirak tagi)
    this.object3D = root;
    return this;
  }

  getKey(midi) {
    return this.keys.get(midi) ?? null;
  }

  getPedal(name) {
    return this.pedals[name] ?? null;
  }

  dispose() {
    if (!this.object3D) return;
    const seen = new Set();
    this.object3D.traverse((o) => {
      if (!o.isMesh) return;
      for (const r of [o.geometry, ...[o.material].flat()]) {
        if (seen.has(r)) continue;
        seen.add(r);
        if (r.isMaterial) for (const v of Object.values(r)) if (v?.isTexture) v.dispose();
        r.dispose();
      }
    });
    this.object3D.removeFromParent();
  }
}
