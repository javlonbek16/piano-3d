import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { plan, standardKeyLayout, whiteIndex, isBlack, pairCost, chordFingers, MAX_SPAN, MAX_NOTES, GROUP_WINDOW } from '../src/pianist/plan.js';

const layout = standardKeyLayout();
const bach = JSON.parse(readFileSync(new URL('../src/songs/bach-prelude-c.json', import.meta.url)));
const seq = (midis, step = 0.25, dur = 0.2) => ({ title: 't', notes: midis.map((midi, i) => ({ midi, time: i * step, dur, vel: 0.7 })) });

// Tasodifiy, lekin takrorlanadigan kuy (LCG)
function randomSong(n, seed = 1) {
  let s = seed;
  const rnd = () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 2 ** 32);
  const notes = [];
  let t = 0;
  for (let i = 0; i < n; i++) {
    t += rnd() < 0.3 ? 0.005 : 0.06 + rnd() * 0.1;
    notes.push({ midi: 21 + Math.floor(rnd() * 88), time: t, dur: 0.05 + rnd() * 0.5, vel: rnd() });
  }
  notes.sort((a, b) => a.time - b.time || a.midi - b.midi);
  return { title: 'r', notes };
}

test('whiteIndex: A0 = 0, C4 = 23, C8 = 51, qora — oq klavishlar o`rtasi', () => {
  assert.equal(whiteIndex(21), 0);
  assert.equal(whiteIndex(60), 23);
  assert.equal(whiteIndex(108), 51);
  assert.equal(whiteIndex(61), 23.5);
  assert.ok(isBlack(61) && !isBlack(60));
});

test('bo`lish: bir guruhda LH < RH, har qo`l ≤ 5 nota va ≤ MAX_SPAN (oktava); ortiqchasi sanaladi', () => {
  const song = randomSong(5000, 7);
  const p = plan(song, layout);
  const N = song.notes.length;
  let assigned = 0;
  for (let i = 0; i < N; ) {
    let j = i;
    while (j < N && song.notes[j].time - song.notes[i].time <= GROUP_WINDOW) j++;
    const L = [];
    const R = [];
    for (let k = i; k < j; k++) {
      if (p.hand[k] === 0) L.push(song.notes[k].midi);
      if (p.hand[k] === 1) R.push(song.notes[k].midi);
    }
    if (L.length && R.length) assert.ok(Math.max(...L) < Math.min(...R), `LH ${L} / RH ${R}`);
    for (const H of [L, R]) {
      assert.ok(H.length <= MAX_NOTES);
      if (H.length) assert.ok(whiteIndex(Math.max(...H)) - whiteIndex(Math.min(...H)) <= MAX_SPAN);
    }
    assigned += L.length + R.length;
    i = j;
  }
  assert.equal(assigned + p.dropped, N);
  for (let i = 0; i < N; i++) if (p.hand[i] >= 0) assert.ok(p.finger[i] >= 1 && p.finger[i] <= 5);
});

test('ortiqcha notalar vizual tashlanadi: 12 notali akkord → dropped > 0, qolgani ≤ 2×5', () => {
  const notes = [36, 38, 40, 41, 43, 45, 72, 74, 76, 77, 79, 81].map((midi) => ({ midi, time: 1, dur: 0.5, vel: 0.8 }));
  const p = plan({ title: 'c', notes }, layout);
  assert.equal(p.dropped, 2);
  const L = notes.filter((n, i) => p.hand[i] === 0);
  assert.ok(L.length === 5 && L.some((n) => n.midi === 36), 'chap qo`l basni saqlaydi');
  assert.ok(notes.some((n, i) => n.midi === 81 && p.hand[i] === 1), 'o`ng qo`l kuyni saqlaydi');
});

test('akkord: balandlik bo`yicha 1→5 (o`ng), chapda teskari', () => {
  const notes = [48, 52, 55, 72, 76, 79].map((midi) => ({ midi, time: 0, dur: 1, vel: 0.7 }));
  const p = plan({ title: 'c', notes }, layout);
  const fing = (h) => notes.map((n, i) => (p.hand[i] === h ? [n.midi, p.finger[i]] : null)).filter(Boolean);
  const R = fing(1);
  const L = fing(0);
  assert.equal(R.length, 3);
  assert.equal(L.length, 3);
  for (let k = 1; k < 3; k++) {
    assert.ok(R[k][1] > R[k - 1][1], `RH ${JSON.stringify(R)}`);
    assert.ok(L[k][1] < L[k - 1][1], `LH ${JSON.stringify(L)}`);
  }
  assert.deepEqual(chordFingers([0, 2, 4], 3, 1, new Uint8Array(5)).slice(0, 3), Uint8Array.from([1, 3, 5]));
});

test('qora klavishda bosh barmoq jarimasi: gamma va arpedjioda 1-barmoq qora klavishga deyarli tushmaydi', () => {
  // G-dur, D-dur, E-dur gammalari (o'ng qo'l, ikki oktava yuqoriga va pastga)
  const scales = [[67, 69, 71, 72, 74, 76, 78], [62, 64, 66, 67, 69, 71, 73], [64, 66, 68, 69, 71, 73, 75]];
  let thumbBlack = 0;
  let total = 0;
  for (const sc of scales) {
    const up = [...sc, ...sc.map((m) => m + 12), sc[0] + 24];
    const song = seq([...up, ...up.slice(0, -1).reverse()]);
    const p = plan(song, layout);
    song.notes.forEach((n, i) => {
      if (!isBlack(n.midi)) return;
      total++;
      if (p.finger[i] === 1) thumbBlack++;
    });
  }
  assert.ok(thumbBlack / total < 0.1, `${thumbBlack}/${total}`);
  assert.ok(pairCost(1, 2, 1) < pairCost(2, 1, 1), 'kesishish qimmat');
  assert.ok(pairCost(3, 1, 1) < pairCost(2, 1, 1), 'bosh barmoq faqat 3/4 ostidan');
});

test('kesishish faqat harakat yo`nalishida: C-dur gamma yuqoriga — 1 oldidan 3 yoki 4', () => {
  const song = seq([60, 62, 64, 65, 67, 69, 71, 72, 74, 76, 77, 79, 81, 83, 84]);
  const p = plan(song, layout);
  for (let i = 1; i < song.notes.length; i++) {
    const a = p.finger[i - 1];
    const b = p.finger[i];
    if (b < a) assert.ok(b === 1 && (a === 3 || a === 4), `${a}→${b}`);
  }
});

test('determinizm: bir xil kuy — bir xil reja', () => {
  const a = plan(bach, layout);
  const b = plan(structuredClone(bach), layout);
  assert.deepEqual(a.hand, b.hand);
  assert.deepEqual(a.finger, b.finger);
  assert.deepEqual(a.hands[0].segCenter, b.hands[0].segCenter);
});

test('bo`sh kuy: xato yo`q', () => {
  const p = plan({ title: 'e', notes: [] }, layout);
  assert.equal(p.dropped, 0);
  assert.equal(p.hands[0].segCount + p.hands[1].segCount, 0);
});

test('F1: 100k nota ≤ 1 s, 10k ≤ 100 ms (Viterbi O(N·25))', () => {
  const big = randomSong(100_000, 3);
  const t0 = performance.now();
  plan(big, layout);
  const ms = performance.now() - t0;
  assert.ok(ms <= 1000, `${ms.toFixed(0)} ms`);
  const small = randomSong(10_000, 4);
  const t1 = performance.now();
  plan(small, layout);
  const ms10 = performance.now() - t1;
  assert.ok(ms10 <= 100, `${ms10.toFixed(0)} ms`);
});
