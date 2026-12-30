import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { plan, standardKeyLayout } from '../src/pianist/plan.js';
import { HandMotion, approachTime, liftHeight, A_MIN, PAUSE_HOVER, RELEASE_LIFT } from '../src/pianist/handMotion.js';

const layout = standardKeyLayout();
const make = (song) => new HandMotion(song, plan(song, layout), layout);
const fingerOf = (m, p, i) => m.out.hands[p.hand[i]].fingers[p.finger[i] - 1];
const one = (vel = 0.7, time = 1, dur = 0.5, midi = 72) => ({ title: 'o', notes: [{ midi, time, dur, vel }] });

test('tushish vaqti: pp 120 ms … ff 60 ms; tempo 200 % da ≥ 40 ms real vaqt (80 ms qo`shiq vaqti)', () => {
  assert.equal(approachTime(0), 0.12);
  assert.equal(approachTime(1), 0.06);
  assert.ok(approachTime(1, 2) >= A_MIN * 2 - 1e-12);
  assert.ok(approachTime(0.5, 0.5) === approachTime(0.5));
  assert.ok(liftHeight(1) > liftHeight(0));
});

test('t = note.time da uch klavish yuzasida va bosilgan; oldin — havoda, [time − a] dan oldin tegmaydi', () => {
  for (const vel of [0.1, 0.9]) {
    const song = one(vel);
    const m = make(song);
    const p = m._plan ?? plan(song, layout);
    const n = song.notes[0];
    const a = approachTime(vel);
    m.sample(n.time);
    let fo = fingerOf(m, p, 0);
    assert.equal(fo.height, 0);
    assert.equal(fo.pressing, true);
    assert.equal(fo.midi, n.midi);
    m.sample(n.time - a / 2);
    fo = fingerOf(m, p, 0);
    assert.ok(fo.height > 0 && fo.height < liftHeight(vel) && !fo.pressing);
    m.sample(n.time - a - 0.001);
    fo = fingerOf(m, p, 0);
    assert.equal(fo.weight, 0, 'tushish boshlanmagan');
    // Tushish monoton: balandlik kamayadi
    let prev = Infinity;
    for (let t = n.time - a; t <= n.time; t += a / 20) {
      m.sample(t);
      const h = fingerOf(m, p, 0).height;
      assert.ok(h <= prev + 1e-12);
      prev = h;
    }
  }
});

test('time + dur dan keyin ko`tariladi, RELEASE_LIFT dan keyin erkin', () => {
  const song = one(0.7, 1, 0.4);
  const p = plan(song, layout);
  const m = new HandMotion(song, p, layout);
  m.sample(1.39);
  assert.equal(fingerOf(m, p, 0).pressing, true);
  m.sample(1.4 + RELEASE_LIFT / 2);
  const fo = fingerOf(m, p, 0);
  assert.ok(!fo.pressing && fo.height > 0 && fo.weight > 0 && fo.weight < 1);
  m.sample(1.4 + RELEASE_LIFT + 0.01);
  assert.equal(fingerOf(m, p, 0).weight, 0);
});

test('fromTime dan oldingi nota bosilmaydi; pauzada bosilmaydi va klavishdan yuqorida', () => {
  const song = one(0.7, 1, 1);
  const p = plan(song, layout);
  const m = new HandMotion(song, p, layout);
  m.sample(1.5, 1.2, true);
  assert.equal(fingerOf(m, p, 0).pressing, false);
  m.sample(1.5, 0, false);
  const fo = fingerOf(m, p, 0);
  assert.equal(fo.pressing, false);
  assert.ok(fo.height >= PAUSE_HOVER);
});

test('a ≥ 40 ms clamp: shu barmoq bilan tez takror (100 ms, tempo 200 %) — tushish ≥ A_MIN·rate, tegish note.time da', () => {
  const notes = [];
  for (let i = 0; i < 8; i++) notes.push({ midi: 72, time: 1 + i * 0.1, dur: 0.05, vel: 1 });
  const song = { title: 'r', notes };
  const p = plan(song, layout);
  const m = new HandMotion(song, p, layout);
  const F = m.hands[p.hand[3]].fingers[p.finger[3] - 1];
  const k = Array.from(F.idx).indexOf(3);
  assert.ok(k > 0);
  assert.ok(Math.abs(m._a(F, k, 1) - 0.05) < 1e-12); // oraliq yarmi (ff 60 ms dan qisqa)
  assert.ok(Math.abs(m._a(F, k, 2) - A_MIN * 2) < 1e-12); // 200 %: 80 ms qo'shiq = 40 ms real
  // tegish baribir note.time da
  m.sample(notes[3].time, -Infinity, true, 2);
  assert.equal(fingerOf(m, p, 3).height, 0);
});

test('qo`llar kesishmaydi (LH.x < RH.x) va bilak teleport qilmaydi (Bax, 1 ms qadam)', () => {
  const bach = JSON.parse(readFileSync(new URL('../src/songs/bach-prelude-c.json', import.meta.url)));
  const m = make(bach);
  let prev = null;
  let vmax = 0;
  for (let t = 0; t < 40; t += 0.001) {
    const o = m.sample(t);
    assert.ok(o.hands[0].x < o.hands[1].x, `t=${t}`);
    if (prev) for (let h = 0; h < 2; h++) vmax = Math.max(vmax, Math.abs(o.hands[h].x - prev[h]) / 0.001);
    prev = [o.hands[0].x, o.hands[1].x];
  }
  assert.ok(vmax < 8, `bilak tezligi ${vmax.toFixed(2)} m/s`);
});

test('sof f(t): seek tartibidan qat`i nazar bir xil natija', () => {
  const bach = JSON.parse(readFileSync(new URL('../src/songs/bach-prelude-c.json', import.meta.url)));
  const m = make(bach);
  const snap = (t) => JSON.stringify(m.sample(t));
  const a = snap(17.3);
  snap(80);
  snap(2);
  assert.equal(snap(17.3), a);
});

test('barmoq uzluksiz: ketma-ket notalarda og`irlik/balandlik sakramaydi', () => {
  const song = { title: 's', notes: [60, 62, 64, 65, 67, 65, 64, 62, 60].map((midi, i) => ({ midi, time: 0.5 + i * 0.15, dur: 0.14, vel: 0.6 })) };
  const p = plan(song, layout);
  const m = new HandMotion(song, p, layout);
  const prev = new Map();
  for (let t = 0; t < 2.2; t += 0.0005) {
    const o = m.sample(t);
    o.hands[1].fingers.forEach((fo, f) => {
      const pv = prev.get(f);
      if (pv) assert.ok(Math.abs(fo.weight - pv) < 0.1, `f${f + 1} t=${t.toFixed(4)} ${pv}→${fo.weight}`);
      prev.set(f, fo.weight);
    });
  }
});
