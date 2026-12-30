// BUG-4: bosilgan barmoq uchi o'z klavishi ichida (QA metrikasi): pivot fazosida |lx| ≤ oq 11 / qora 5 mm,
// old qirradan oldinda emas, yuzadan ≤ 5 mm. Nota boshidan 0/40/80 ms. To'liq hisobot: scripts/measure-fingers.mjs
import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Box3, Matrix4, Vector3 } from 'three';
import { ProceduralPiano } from '../src/piano/ProceduralPiano.js';
import { KeyAnimator } from '../src/piano/KeyAnimator.js';
import { Pianist } from '../src/pianist/Pianist.js';
import { songFromMidi } from '../src/midi/loadSong.js';
import { parseGltf } from './helpers/glbSkeleton.js';

const GLB = new URL('../public/models/pianist.glb', import.meta.url).pathname;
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
});

function keyBox(pivot) {
  const b = new Box3();
  const box = new Box3();
  pivot.updateWorldMatrix(true, true);
  const inv = new Matrix4().copy(pivot.matrixWorld).invert();
  pivot.traverse((o) => {
    if (!o.isMesh) return;
    if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
    b.union(box.copy(o.geometry.boundingBox).applyMatrix4(new Matrix4().multiplyMatrices(inv, o.matrixWorld)));
  });
  return b;
}

async function accuracy(file, maxNotes) {
  const buf = readFileSync(new URL(`../public/midi/${file}`, import.meta.url));
  const song = await songFromMidi(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.length), file);
  const animator = new KeyAnimator(piano);
  animator.setSong(song);
  pianist.setSong(song);
  const v = new Vector3();
  const boxes = new Map();
  let n = 0;
  let bad = 0;
  const worst = [];
  for (let i = 0; i < Math.min(maxNotes, song.notes.length); i++) {
    const h = pianist.plan.hand[i];
    if (h < 0) continue;
    const f = pianist.plan.finger[i];
    const note = song.notes[i];
    for (const dt of [0, 0.04, 0.08]) {
      if (dt > note.dur) break;
      animator.update(note.time + dt, 0);
      pianist.update(note.time + dt, true, 0, 1);
      const act = pianist.activeFinger(note.midi);
      if (!act || act.hand !== 'LR'[h] || act.finger !== f) continue;
      const key = piano.getKey(note.midi);
      if (!boxes.has(note.midi)) boxes.set(note.midi, keyBox(key.pivot));
      const b = boxes.get(note.midi);
      key.pivot.updateWorldMatrix(true, false);
      key.pivot.worldToLocal(v.fromArray(pianist.tipWorld('LR'[h], f)));
      const lx = (v.x - (b.min.x + b.max.x) / 2) * 1000;
      const lz = (v.z - b.max.z) * 1000;
      const ly = (v.y - b.max.y) * 1000;
      n++;
      if (Math.abs(lx) > (key.isBlack ? 5 : 11) || lz > 0 || ly > 5 || ly < -2) {
        bad++;
        if (worst.length < 5) worst.push(`${note.midi}/${'LR'[h]}${f} lx ${lx.toFixed(1)} lz ${lz.toFixed(1)} ly ${ly.toFixed(1)}`);
      }
    }
  }
  return { ok: 1 - bad / n, n, worst };
}

for (const [file, maxNotes] of [['moonlight_1.mid', 500], ['entertainer.mid', 500]]) {
  test(`BUG-4: ${file} — barmoq uchi o'z klavishi ichida ≥ 99 %`, async () => {
    const r = await accuracy(file, maxNotes);
    assert.ok(r.n > 300, `namuna kam: ${r.n}`);
    assert.ok(r.ok >= 0.99, `${(r.ok * 100).toFixed(1)} % (${r.n}); ${r.worst.join('; ')}`);
  });
}
