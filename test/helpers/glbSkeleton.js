// Test yordamchisi: GLB JSON bo'lagidan node ierarxiyasi (three Object3D) — GLTFLoader'siz, node'da.
// Faqat transformlar (mesh/teri yo'q): IK va FK tekshiruvi uchun yetarli.
import { readFileSync } from 'node:fs';
import { Object3D } from 'three';

export function loadGlbNodes(path) {
  const buf = readFileSync(path);
  const len = buf.readUInt32LE(12);
  const json = JSON.parse(buf.subarray(20, 20 + len).toString());
  const objs = json.nodes.map((n) => {
    const o = new Object3D();
    o.name = n.name;
    if (n.translation) o.position.fromArray(n.translation);
    if (n.rotation) o.quaternion.fromArray(n.rotation);
    if (n.scale) o.scale.fromArray(n.scale);
    return o;
  });
  json.nodes.forEach((n, i) => (n.children ?? []).forEach((c) => objs[i].add(objs[c])));
  const scene = new Object3D();
  json.scenes[0].nodes.forEach((r) => scene.add(objs[r]));
  scene.updateMatrixWorld(true);
  return { scene, json, get: (name) => scene.getObjectByName(name) };
}

/** pianist.glb ni three GLTFLoader bilan (node'da: teksturalar yuklanmaydi — ogohlantirish o'chiriladi) */
export async function parseGltf(path) {
  const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js');
  const buf = readFileSync(path);
  const ab = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.length);
  const warn = console.warn;
  const hadSelf = 'self' in globalThis;
  console.warn = () => {};
  if (!hadSelf) globalThis.self = globalThis; // GLTFLoader tasvir yuklovchisi self'ni o'qiydi
  try {
    return await new Promise((res, rej) => new GLTFLoader().parse(ab, '', res, rej));
  } finally {
    console.warn = warn;
    if (!hadSelf) delete globalThis.self;
  }
}
