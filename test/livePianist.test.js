// FPP: Pianist jonli rejimi haqiqiy rig bilan — barmoq uchi 80 ms da o'z klavishida, kuy boshlansa MIDI'ga qaytadi,
// FPP'da bosh yashiriladi va ko'z nuqtasi beriladi.
import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Box3, Matrix4, Vector3 } from 'three';
import { ProceduralPiano } from '../src/piano/ProceduralPiano.js';
import { Pianist } from '../src/pianist/Pianist.js';
import { parseGltf } from './helpers/glbSkeleton.js';

const GLB = new URL('../public/models/pianist.glb', import.meta.url).pathname;
const bach = JSON.parse(readFileSync(new URL('../src/songs/bach-prelude-c.json', import.meta.url)));
let piano;
let pianist;
before(async () => {
  piano = await new ProceduralPiano().load();
  piano.object3D.updateMatrixWorld(true);
  pianist = new Pianist(piano);
  const info = console.info;
  console.info = () => {};
  await pianist.load(await parseGltf(GLB));
  console.info = info;
  pianist.setSong(bach);
});

const boxes = new Map();
function inKey(midi, tip) {
  const key = piano.getKey(midi);
  if (!boxes.has(midi)) {
    const b = new Box3();
    key.pivot.updateWorldMatrix(true, true);
    const inv = new Matrix4().copy(key.pivot.matrixWorld).invert();
    key.pivot.traverse((o) => {
      if (!o.isMesh) return;
      if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
      b.union(new Box3().copy(o.geometry.boundingBox).applyMatrix4(new Matrix4().multiplyMatrices(inv, o.matrixWorld)));
    });
    boxes.set(midi, b);
  }
  const b = boxes.get(midi);
  const v = key.pivot.worldToLocal(new Vector3().fromArray(tip));
  const lx = (v.x - (b.min.x + b.max.x) / 2) * 1000;
  const lz = (v.z - b.max.z) * 1000;
  const ly = (v.y - b.max.y) * 1000;
  return { ok: Math.abs(lx) <= (key.isBlack ? 5 : 11) && lz <= 0 && ly <= 5 && ly >= -2, lx, lz, ly };
}

// Pianist.update devor soatini performance.now() dan oladi — test soati shunga bog'lanadi
const realNow = performance.now.bind(performance);
let clock = 0;
const at = (s) => (clock = s * 1000);

test('FPP jonli: akkord va kuy — 80 ms dan keyin barmoq uchi o`z klavishida (≥ 95 %)', () => {
  performance.now = () => clock;
  try {
    let t = 100;
    at(t);
    pianist.update(0, false, 0, 1);
    const phrases = [[60, 64, 67], [48, 55, 64], [62, 65, 69, 72], [43, 47, 50], [72], [74], [76], [77], [79], [81], [83], [84], [53, 57, 60], [36, 48], [61, 66, 70], [56, 63, 68]];
    let n = 0;
    let ok = 0;
    const bad = [];
    for (const ph of phrases) {
      ph.forEach((m, i) => pianist.liveNoteOn(m, 0.6, t + i * 0.003));
      t += 0.08 + 0.003 * ph.length;
      at(t);
      pianist.update(0, false, 0, 1);
      for (const m of ph) {
        const a = pianist.activeFinger(m);
        assert.ok(a, `${m}: barmoq yo'q`);
        const r = inKey(m, pianist.tipWorld(a.hand, a.finger));
        n++;
        if (r.ok) ok++;
        else bad.push(`${m}/${a.hand}${a.finger} lx ${r.lx.toFixed(1)} lz ${r.lz.toFixed(1)} ly ${r.ly.toFixed(1)}`);
      }
      t += 0.15;
      ph.forEach((m) => pianist.liveNoteOff(m, t));
      t += 0.2;
      at(t);
      pianist.update(0, false, 0, 1);
    }
    assert.equal(pianist.mode, 'live');
    assert.ok(ok / n >= 0.95, `${ok}/${n}: ${bad.join('; ')}`);
    // Kuy boshlansa — MIDI rejim, jonli nota e'tiborsiz (qo'llar kuyda)
    at((t += 0.1));
    pianist.update(1, true, 0, 1);
    assert.equal(pianist.mode, 'midi');
    assert.equal(pianist.liveNoteOn(60, 0.6, t), null);
  } finally {
    performance.now = realNow;
  }
});

test('FPP: bosh yashiriladi, ko`z nuqtasi klavishlardan ~0.3–0.7 m yuqori-orqada; o`chirsa bosh qaytadi', () => {
  pianist.update(0, false, 0, 1); // FPP'siz kadr (GLB V'dan oldin yuklangan holat): ko'z hisoblanmaydi
  pianist.setFirstPerson(true);
  assert.equal(pianist.eyeValid, false, 'ko`z hali hisoblanmagan');
  pianist.update(0, false, 0, 1);
  assert.equal(pianist.eyeValid, true);
  assert.ok(pianist.rig.head.scale.x < 1e-3, 'bosh kichraytirilmagan');
  const eye = pianist.eyeWorld;
  const c4 = pianist._contact(60, 3, new Vector3());
  assert.ok(eye.y - c4.y > 0.25 && eye.y - c4.y < 0.8, `ko'z balandligi ${eye.y - c4.y}`);
  assert.ok(eye.z - c4.z > 0.1 && eye.z - c4.z < 0.8, `ko'z klavishdan orqada ${eye.z - c4.z}`);
  // Keyingi kadrda ham ko'z nuqtasi o'zgarmaydi (oldingi kichraytirish ta'sir qilmaydi)
  const e0 = eye.clone();
  pianist.update(0, false, 0, 1);
  assert.ok(pianist.eyeWorld.distanceTo(e0) < 0.01);
  pianist.setFirstPerson(false);
  assert.equal(pianist.eyeValid, false, 'keyingi FPP seansida eski ko`z ishlatilmasin');
  pianist.update(0, false, 0, 1);
  assert.ok(Math.abs(pianist.rig.head.scale.x - pianist.headScale.x) < 1e-9);
});

test('FPP: kuy oxirida ta`zim yo`q (kamera silkinmaydi), FPP o`chiq bo`lsa — bor', () => {
  const realNow = performance.now.bind(performance);
  let ms = 1e6;
  performance.now = () => ms;
  try {
    const bowAt = (fp) => {
      pianist.setFirstPerson(fp);
      pianist.setSong(bach);
      let w = 0;
      for (let k = 0; k < 60; k++) {
        ms += 100; // 6 s devor soati kuy oxirida
        pianist.update(bach.duration, false, 0, 1);
        w = Math.max(w, pianist.clipWeight('bow_seated'));
      }
      return w;
    };
    assert.equal(bowAt(true), 0);
    assert.ok(bowAt(false) > 0.5);
  } finally {
    performance.now = realNow;
    pianist.setFirstPerson(false);
  }
});
