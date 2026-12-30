import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Reactions, hashString, valueNoise, rand01, END_DELAY, LAP_TIME, BOW_AT, BLINK_TIME } from '../src/pianist/reactions.js';
import { plan, standardKeyLayout } from '../src/pianist/plan.js';
import { HandMotion } from '../src/pianist/handMotion.js';

const bach = JSON.parse(readFileSync(new URL('../src/songs/bach-prelude-c.json', import.meta.url)));
const layout = standardKeyLayout();
const jumps = new HandMotion(bach, plan(bach, layout), layout).jumps;
const lastEnd = Math.max(...bach.notes.map((n) => n.time + n.dur));

test('seed: hash(title) ⊕ ?seed=, noise [0,1) va silliq', () => {
  assert.equal(hashString('abc'), hashString('abc'));
  assert.notEqual(hashString('abc'), hashString('abd'));
  for (let x = 0; x < 50; x += 0.37) {
    const v = valueNoise(5, x);
    assert.ok(v >= 0 && v < 1);
    assert.ok(Math.abs(valueNoise(5, x + 1e-4) - v) < 1e-2);
  }
  assert.equal(rand01(1, 7), rand01(1, 7));
});

test('bir xil (t, seed) — bir xil reaksiya; boshqa seed — farq qiladi (ijroga ta`sir qilmaydi)', () => {
  const a = new Reactions(bach, jumps, 0);
  const b = new Reactions(bach, jumps, 0);
  const c = new Reactions(bach, jumps, 42);
  let diff = 0;
  for (let t = 0; t < 120; t += 0.77) {
    const ja = JSON.stringify(a.sample(t, 1000 + t));
    a.sample(t + 13, 5); // boshqa vaqt oralig'ida chaqirish natijaga ta'sir qilmaydi
    assert.equal(JSON.stringify(a.sample(t, 1000 + t)), ja);
    assert.equal(JSON.stringify(b.sample(t, 1000 + t)), ja);
    if (JSON.stringify(c.sample(t, 1000 + t)) !== ja) diff++;
  }
  assert.ok(diff > 10, `seed farqi: ${diff}`);
});

test('og`irliklar 0..1, nafas 12–16 / min', () => {
  const r = new Reactions(bach, jumps, 3);
  for (let t = -1; t < lastEnd + 8; t += 0.13) {
    const o = r.sample(t, t * 1.3);
    for (const k of ['swaySlow', 'swayFast', 'nod', 'lap', 'bow']) assert.ok(o[k].weight >= 0 && o[k].weight <= 1, `${k} ${o[k].weight}`);
    for (const [k, v] of Object.entries(o.morph)) assert.ok(v >= 0 && v <= 1, `${k} ${v}`);
    assert.ok(o.blink >= 0 && o.blink <= 1 && o.lookHand >= 0 && o.lookHand <= 1);
    assert.ok(o.breathRate * 15 >= 12 - 1e-9 && o.breathRate * 15 <= 16 + 1e-9);
  }
});

test('ko`z qisish: 120 ms, oralig`i 2–6 s (devor soati)', () => {
  const r = new Reactions({ title: 'x', notes: [] }, null, 9);
  const starts = [];
  let prev = 0;
  for (let w = 0; w < 120; w += 0.005) {
    const b = r.sample(0, w, 0, false).blink;
    if (b > 0 && prev === 0) starts.push(w);
    prev = b;
  }
  for (let i = 1; i < starts.length; i++) {
    const d = starts[i] - starts[i - 1];
    assert.ok(d >= 2 - 0.01 && d <= 6 + 0.01, `oraliq ${d}`);
  }
  assert.ok(starts.length >= 18);
  assert.ok(BLINK_TIME === 0.12);
});

test('oxiri: oxirgi nota + 1 s → hands_lap → tabassum → bow_seated; IK so`nadi; orqaga — hammasi bekor', () => {
  const r = new Reactions(bach, jumps, 0);
  const T0 = lastEnd + END_DELAY;
  let o = r.sample(T0 - 0.01, 0);
  assert.equal(o.lap.weight, 0);
  assert.equal(o.ik, 1);
  o = r.sample(T0 + 0.6, 0);
  assert.ok(o.lap.weight > 0.9 && o.ik === 0 && o.morph.mouth_smile < 0.5);
  o = r.sample(T0 + LAP_TIME + 0.5, 0);
  assert.ok(o.morph.mouth_smile > 0.7, 'tabassum hands_lap dan keyin');
  o = r.sample(T0 + BOW_AT + 1, 0);
  assert.ok(o.bow.weight > 0.99 && o.bow.time > 0.9);
  o = r.sample(T0 + 30, 0);
  assert.ok(o.bow.weight === 1 && o.bow.time === 2.6, 'ta`zim bir marta, oxirgi kadrda qoladi');
  o = r.sample(10, 0);
  assert.ok(o.lap.weight === 0 && o.bow.weight === 0 && o.ik === 1);
});

test('notasiz kuy: ta`zim yo`q, xato yo`q', () => {
  const r = new Reactions({ title: 'e', notes: [] }, null, 0);
  const o = r.sample(5, 5);
  assert.equal(o.bow.weight, 0);
  assert.equal(o.ik, 1);
});

test('qarash: sakrashdan 300 ms oldin o`sha qo`lga buriladi', () => {
  const r = new Reactions(bach, jumps, 0);
  // eng katta chap qo'l sakrashi
  const J = jumps[0];
  let j = 1;
  for (let k = 1; k < J.S; k++) if (J.dist[k] > J.dist[j]) j = k;
  assert.ok(J.dist[j] >= 0.08);
  const o = r.sample(J.start[j], 0);
  assert.ok(o.lookHand < 0.3, `lookHand ${o.lookHand}`);
});

test('review: juda uzun Song to`g`ridan-to`g`ri berilsa ham reaksiya to`ri cheklangan (≤ 3 soat)', () => {
  const song = { title: 'x', duration: 4.5e9, notes: [{ midi: 60, time: 0, dur: 4.5e9, vel: 0.5 }], pedals: [] };
  const r = new Reactions(song, null, 0);
  assert.ok(r.energyGrid.length <= 3 * 3600 * 10 + 2, `${r.energyGrid.length}`);
  assert.ok(Number.isFinite(r.energyAt(1e9)));
});
