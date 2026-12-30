// Pianinochi + ProceduralPiano + KeyAnimator node'da (GLB suyaklari bilan, render'siz): QA S1/S2/K1/K3/F2.
import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Vector3 } from 'three';
import { ProceduralPiano } from '../src/piano/ProceduralPiano.js';
import { KeyAnimator } from '../src/piano/KeyAnimator.js';
import { Pianist } from '../src/pianist/Pianist.js';
import { parseGltf } from './helpers/glbSkeleton.js';

const GLB = new URL('../public/models/pianist.glb', import.meta.url).pathname;
const bach = JSON.parse(readFileSync(new URL('../src/songs/bach-prelude-c.json', import.meta.url)));
bach.notes.sort((a, b) => a.time - b.time || a.midi - b.midi);

let piano;
let animator;
let pianist;
const v = new Vector3();

before(async () => {
  piano = await new ProceduralPiano().load();
  piano.object3D.updateMatrixWorld(true);
  animator = new KeyAnimator(piano);
  animator.setSong(bach);
  pianist = new Pianist(piano);
  const info = console.info;
  console.info = () => {};
  await pianist.load(await parseGltf(GLB));
  console.info = info;
  pianist.setSong(bach);
});

const frame = (t, playing = true, fromTime = 0) => {
  animator.update(playing ? t : null, fromTime);
  pianist.update(t, playing, fromTime, 1);
};
// Uch → IK nishoni (klavish yuzasidagi nuqta; keng oraliqda klavish ichida ≤ 6 mm markazga surilgan)
const tipErr = (i) => {
  const h = pianist.plan.hand[i];
  const f = pianist.plan.finger[i];
  const tip = new Vector3().fromArray(pianist.tipWorld('LR'[h], f));
  const target = pianist.driver.targets[h][f - 1].target;
  const c = pianist._contact(bach.notes[i].midi, f, v);
  assert.ok(Math.abs(target.x - c.x) <= 0.0061 && Math.abs(target.y - c.y) < 1e-6 && Math.abs(target.z - c.z) < 1e-6, 'nishon klavish yuzasida');
  return tip.distanceTo(target);
};

test('S1: t = note.time da barmoq uchi klavish yuzasida (≥ 85 % notada ≤ 5 mm; qolgani oktava/keng akkord)', () => {
  const errs = [];
  for (let i = 0; i < bach.notes.length; i += 3) {
    frame(bach.notes[i].time);
    assert.equal(pianist.activeFinger(bach.notes[i].midi)?.finger, pianist.plan.finger[i]);
    errs.push(tipErr(i));
  }
  errs.sort((a, b) => a - b);
  const ok = errs.filter((e) => e <= 0.005).length / errs.length;
  assert.ok(ok >= 0.85, `≤5 mm: ${(ok * 100).toFixed(0)} %, median ${(errs[errs.length >> 1] * 1000).toFixed(1)} mm`);
});

test('S2: bosilgan klavish bilan birga tushadi (uch nishonda, nishon pivot bilan pastga)', () => {
  let checked = 0;
  for (let i = 0; i < bach.notes.length && checked < 10; i++) {
    const n = bach.notes[i];
    if (n.dur < 0.3 || pianist.plan.hand[i] < 0) continue;
    frame(n.time + n.dur / 2);
    const fo = pianist.motion.out.hands[pianist.plan.hand[i]].fingers[pianist.plan.finger[i] - 1];
    if (!fo.pressing || fo.note !== i) continue;
    const e = tipErr(i);
    if (e > 0.005) continue; // keng oraliq — S1 da sanalgan
    const restY = pianist.layout.y[n.midi];
    assert.ok(pianist._contact(n.midi, pianist.plan.finger[i], v).y < restY - 0.003, 'tegish nuqtasi klavish bilan tushgan');
    const tipY = pianist.tipWorld('LR'[pianist.plan.hand[i]], pianist.plan.finger[i])[1];
    assert.ok(tipY < restY - 0.001, `uch ham pastda: ${tipY}`);
    checked++;
  }
  assert.ok(checked >= 5, `tekshirildi: ${checked}`);
});

test('K1: pauzada barmoq klavishni bosmaydi, poza t da qotadi', () => {
  const n = bach.notes[40];
  frame(n.time + 0.01, false, 0);
  const tip = new Vector3().fromArray(pianist.tipWorld('LR'[pianist.plan.hand[40]], pianist.plan.finger[40]));
  assert.ok(tip.y >= pianist._contact(n.midi, pianist.plan.finger[40], v).y + 0.002, `uch ${tip.y}`);
  assert.equal(pianist.motion.out.hands.some((h) => h.fingers.some((f) => f.pressing)), false);
});

test('K3: bir xil t — bir xil poza (oldingi kadrlarga bog`liq emas)', () => {
  frame(12.3);
  const a = pianist.tipWorld('R', 2).concat(pianist.tipWorld('L', 5));
  frame(30);
  frame(5);
  frame(12.3);
  const b = pianist.tipWorld('R', 2).concat(pianist.tipWorld('L', 5));
  // Nafas devor soatidan (yelka ozgina siljiydi) — 0.1 mm gacha
  a.forEach((x, k) => assert.ok(Math.abs(x - b[k]) < 1e-4, `${x} vs ${b[k]}`));
});

test('F2: update ≤ 2 ms (o`rtacha, node) va mixer/morph ishlaydi', () => {
  let sum = 0;
  const N = 200;
  for (let k = 0; k < N; k++) {
    frame(20 + k / 60);
    sum += pianist.updateMs;
  }
  assert.ok(sum / N <= 2, `${(sum / N).toFixed(2)} ms`);
  assert.equal(pianist.clipWeight('pose_sit'), 1);
  assert.ok(pianist.morphW.mouth_serious > 0);
});

test('K5: oxirida hands_lap → tabassum → bow_seated; orqaga seek — bekor', () => {
  const end = Math.max(...bach.notes.map((n) => n.time + n.dur));
  frame(end + 1.6);
  assert.ok(pianist.clipWeight('hands_lap') > 0.9);
  frame(end + 4);
  assert.ok(pianist.clipWeight('bow_seated') > 0.9 && pianist.morphW.mouth_smile > 0.5);
  frame(10);
  assert.equal(pianist.clipWeight('bow_seated'), 0);
  assert.equal(pianist.clipWeight('pose_sit'), 1);
});

test('S5: A0 va C8 ga yetadi (≤ 5 mm), torso og`ishi chegarada', async () => {
  const edges = JSON.parse(readFileSync(new URL('../src/songs/test-edges.json', import.meta.url)));
  const song = { title: edges.title, duration: edges.duration, notes: edges.notes.filter((n) => n.midi >= 21 && n.midi <= 108), pedals: edges.pedals ?? [] };
  song.notes.sort((a, b) => a.time - b.time || a.midi - b.midi);
  animator.setSong(song);
  pianist.setSong(song);
  const bi = pianist.bones.findIndex((b) => b.name === 'spine_01');
  for (const midi of [21, 108]) {
    const i = song.notes.findIndex((n) => n.midi === midi);
    const n = song.notes[i];
    frame(n.time);
    const h = pianist.plan.hand[i];
    const f = pianist.plan.finger[i];
    const tip = new Vector3().fromArray(pianist.tipWorld('LR'[h], f));
    const e = tip.distanceTo(pianist.driver.targets[h][f - 1].target);
    assert.ok(e <= 0.005, `midi ${midi} (${'LR'[h]}${f}): ${(e * 1000).toFixed(1)} mm`);
    // spine_01 + spine_02: yaw/roll ≤ 10° + oldinga egilish ≤ 8° (har biri yarmi)
    let ang = 0;
    for (const k of [bi, bi + 1]) ang += pianist.bones[k].quaternion.angleTo(pianist.boneQ[k]);
    assert.ok(ang <= (Math.hypot(10, 8) * Math.PI) / 180 + 1e-6, `torso ${((ang * 180) / Math.PI).toFixed(1)}°`);
  }
  animator.setSong(bach);
  pianist.setSong(bach);
});

test('S9: CC64 bo`lsa o`ng oyoq aylanadi, bo`lmasa qimirlamaydi', () => {
  const foot = pianist.rig.foot;
  const idx = pianist.bones.indexOf(foot);
  const song = { title: 'p', duration: 4, notes: [{ midi: 60, time: 0.5, dur: 1, vel: 0.7 }], pedals: [{ time: 1, value: 127 }, { time: 3, value: 0 }] };
  animator.setSong(song);
  pianist.setSong(song);
  frame(2);
  assert.ok(foot.quaternion.angleTo(pianist.boneQ[idx]) > 0.01, 'pedal bosilganda');
  frame(3.5);
  assert.ok(foot.quaternion.angleTo(pianist.boneQ[idx]) < 1e-3, 'qo`yilgach'); // float32 klip kvaternioni — angleTo shovqini ~2e-4
  const noPedal = { ...song, pedals: [] }; // Mutopia fayllarda CC64 yo'q
  animator.setSong(noPedal);
  pianist.setSong(noPedal);
  frame(2);
  assert.ok(foot.quaternion.angleTo(pianist.boneQ[idx]) < 1e-3, 'CC64 yo`q');
  pianist.setSong(bach);
  animator.setSong(bach);
});

test('K6: notasiz kuy — o`tiradi, xato yo`q', () => {
  const empty = { title: 'e', duration: 0, notes: [], pedals: [] };
  animator.setSong(empty);
  pianist.setSong(empty);
  frame(0);
  frame(0, false);
  assert.equal(pianist.dropped, 0);
  assert.equal(pianist.clipWeight('bow_seated'), 0);
  pianist.setSong(bach);
  animator.setSong(bach);
});
