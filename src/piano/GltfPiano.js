// Blender royali (public/models/grand-piano.glb) — PianoModel interfeysi, ProceduralPiano bilan bir xil.
// Nodelar: key_021…key_108 (pivot orqa-yuqori qirrada, +X burilish = old uchi pastga),
// pedal_soft|sostenuto|sustain (tinch burchak node'dan o'qiladi), qolgani statik.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { isBlackKey } from './ProceduralPiano.js';

export const GLB_URL = '/models/grand-piano.glb';
const LO = 21;
const HI = 108;
const PEDALS = ['soft', 'sostenuto', 'sustain'];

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

    root.traverse((o) => {
      if (!o.isMesh) return;
      o.castShadow = true;
      o.receiveShadow = true;
      const m = o.material;
      // ProceduralPiano bilan bir xil: qora lak va satin muhit aksini yumshoqroq oladi
      if (m.name === 'lacquer_black') m.envMapIntensity = 0.45;
      else if (m.name === 'satin_black') m.envMapIntensity = 0.3;
    });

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
