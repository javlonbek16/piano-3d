// DEV o'lchov (BUG-4): barmoq uchi bosilgan klavish ichidami — QA metrikasi node'da, render'siz.
// node scripts/measure-fingers.mjs [moonlight_1 fur_elise ...] [--procedural] [--verbose]
// Uch klavish pivot fazosida: |lx| ≤ (oq 11 / qora 5 mm), old qirradan oldinda emas (lz ≤ 0), yuzadan ≤ 5 mm.
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { GltfPiano } from '../src/piano/GltfPiano.js';
import { ProceduralPiano } from '../src/piano/ProceduralPiano.js';
import { KeyAnimator } from '../src/piano/KeyAnimator.js';
import { Pianist } from '../src/pianist/Pianist.js';
import { songFromMidi } from '../src/midi/loadSong.js';

const root = new URL('../', import.meta.url);
const args = process.argv.slice(2);
const names = args.filter((a) => !a.startsWith('--'));
const verbose = args.includes('--verbose');
globalThis.self ??= globalThis;
const warn = console.warn;
console.warn = () => {};
console.info = () => {};
GLTFLoader.prototype.loadAsync = function (url) {
  const buf = readFileSync(new URL('public' + url, root));
  const ab = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.length);
  return new Promise((res, rej) => this.parse(ab, '', res, rej));
};
const piano = await (args.includes('--procedural') ? new ProceduralPiano() : new GltfPiano()).load();
piano.object3D.updateMatrixWorld(true);
const pianist = new Pianist(piano);
await pianist.load();
console.warn = warn;

const v = new THREE.Vector3();
const box = new THREE.Box3();
const boxes = new Map();
function keyBox(midi) {
  if (boxes.has(midi)) return boxes.get(midi);
  const pivot = piano.getKey(midi).pivot;
  const b = new THREE.Box3();
  pivot.updateWorldMatrix(true, true);
  const inv = new THREE.Matrix4().copy(pivot.matrixWorld).invert();
  pivot.traverse((o) => {
    if (o.isMesh) {
      if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
      b.union(box.copy(o.geometry.boundingBox).applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld)));
    }
  });
  boxes.set(midi, b);
  return b;
}

for (const name of names.length ? names : ['moonlight_1', 'gymnopedie_1', 'entertainer', 'chopin_op9_2', 'fur_elise', 'alla_turca']) {
  const buf = readFileSync(new URL(`public/midi/${name}.mid`, root));
  const song = await songFromMidi(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.length), name);
  const animator = new KeyAnimator(piano);
  animator.setSong(song);
  pianist.setSong(song);
  const N = Math.min(song.notes.length, 1500);
  const stats = { n: 0, bad: 0, byFinger: {}, worst: [] };
  for (let i = 0; i < N; i++) {
    const h = pianist.plan.hand[i];
    if (h < 0) continue;
    const f = pianist.plan.finger[i];
    const note = song.notes[i];
    for (const dt of [0, 0.04, 0.08]) {
      if (dt > note.dur) break;
      const t = note.time + dt;
      animator.update(t, 0);
      pianist.update(t, true, 0, 1);
      const act = pianist.activeFinger(note.midi);
      if (!act || act.hand !== 'LR'[h] || act.finger !== f) continue; // boshqa barmoq/qo'yilgan
      const tip = v.fromArray(pianist.tipWorld('LR'[h], f));
      const pivot = piano.getKey(note.midi).pivot;
      pivot.updateWorldMatrix(true, false);
      pivot.worldToLocal(tip);
      const b = keyBox(note.midi);
      const black = piano.getKey(note.midi).isBlack;
      const lx = (tip.x - (b.min.x + b.max.x) / 2) * 1000;
      const lz = (tip.z - b.max.z) * 1000;
      const ly = (tip.y - b.max.y) * 1000;
      const ok = Math.abs(lx) <= (black ? 5 : 11) && lz <= 0 && ly <= 5 && ly >= -2;
      stats.n++;
      const key = `${'LR'[h]}${f}${black ? 'b' : 'w'}`;
      const s = (stats.byFinger[key] ??= { n: 0, bad: 0 });
      s.n++;
      if (!ok) {
        stats.bad++;
        s.bad++;
        stats.worst.push({ i, midi: note.midi, key, dt, lx: +lx.toFixed(1), lz: +lz.toFixed(1), ly: +ly.toFixed(1) });
      }
    }
  }
  const pct = (100 * (1 - stats.bad / stats.n)).toFixed(1);
  const fingers = Object.entries(stats.byFinger)
    .filter(([, s]) => s.bad)
    .sort((a, b) => b[1].bad - a[1].bad)
    .map(([k, s]) => `${k}:${s.bad}/${s.n}`)
    .join(' ');
  console.log(`${name.padEnd(14)} ${pct} % (${stats.bad}/${stats.n} yomon) dropped=${pianist.dropped}  ${fingers}`);
  if (verbose) for (const w of stats.worst.slice(0, 25)) console.log('   ', JSON.stringify(w));
}
