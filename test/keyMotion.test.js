import { test } from 'node:test';
import assert from 'node:assert/strict';
import { keyAngleAt, pedalAmountAt, pressDepth, pressTime, MAX_KEY_ANGLE, RELEASE_TIME } from '../src/piano/keyMotion.js';
import { loadSong } from '../src/midi/loadSong.js';
import { readFileSync } from 'node:fs';

const close = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) < eps, `${a} ≉ ${b}`);

test('dam holati: nota yo`q, t=null, nota oldidan', () => {
  const notes = [{ time: 1, dur: 0.5, vel: 0.8 }];
  assert.equal(keyAngleAt([], 1.2), 0);
  assert.equal(keyAngleAt(notes, null), 0);
  assert.equal(keyAngleAt(notes, 0.99), 0);
});

test('velocity: chuqurlik 0.75+0.25v, tezlik 15–45 ms, max ≈3.8°', () => {
  close(pressDepth(1), MAX_KEY_ANGLE);
  close(pressDepth(0), 0.75 * MAX_KEY_ANGLE);
  close(pressTime(1), 0.015);
  close(pressTime(0), 0.045);
  const soft = [{ time: 0, dur: 1, vel: 0.2 }];
  const hard = [{ time: 0, dur: 1, vel: 1 }];
  close(keyAngleAt(hard, 0.5), MAX_KEY_ANGLE);
  assert.ok(keyAngleAt(soft, 0.5) < keyAngleAt(hard, 0.5));
  assert.ok(keyAngleAt(hard, 0.01) > keyAngleAt(soft, 0.01)); // tezroq tushadi
});

test('note-off: 70 ms ichida dam holatiga qaytadi', () => {
  const notes = [{ time: 0, dur: 0.3, vel: 0.7 }];
  assert.ok(keyAngleAt(notes, 0.3 + RELEASE_TIME / 2) > 0);
  assert.equal(keyAngleAt(notes, 0.3 + RELEASE_TIME), 0);
});

test('takroriy nota: sakramaydi (yangi bosilish oldingi burchakdan boshlanadi)', () => {
  const notes = [{ time: 0, dur: 0.05, vel: 1 }, { time: 0.06, dur: 0.05, vel: 1 }];
  const before = keyAngleAt(notes, 0.0599999);
  const after = keyAngleAt(notes, 0.06);
  assert.ok(before > 0);
  close(after, before, 1e-4);
});

test('juda qisqa nota (dur=0) ham ko`rinarli bosiladi', () => {
  const notes = [{ time: 0, dur: 0, vel: 0.7 }];
  assert.ok(keyAngleAt(notes, pressTime(0.7)) > 0.9 * pressDepth(0.7));
});

test('fromTime: pauzadan oldin boshlangan nota hisobga olinmaydi', () => {
  const notes = [{ time: 0, dur: 2, vel: 0.7 }];
  assert.ok(keyAngleAt(notes, 1) > 0);
  assert.equal(keyAngleAt(notes, 1, 0.5), 0);
});

test('pedal: CC64 ≥64 bosiq, <64 qo`yilgan, easing bilan', () => {
  const pedals = [{ time: 1, value: 127 }, { time: 2, value: 0 }];
  assert.equal(pedalAmountAt(pedals, 0.5), 0);
  assert.equal(pedalAmountAt(pedals, 1.5), 1);
  assert.ok(pedalAmountAt(pedals, 1.02) > 0 && pedalAmountAt(pedals, 1.02) < 1);
  assert.equal(pedalAmountAt(pedals, 2.5), 0);
  assert.equal(pedalAmountAt([{ time: 0, value: 63 }], 1), 0);
});

test('song normalize: noto`g`ri notalar tashlanadi/chegaralanadi', async () => {
  const song = await loadSong({ notes: [{ midi: 10, time: 0, dur: 1, vel: 0.5 }, { midi: 120, time: 0, dur: 1, vel: 0.5 }, { midi: 60, time: 0, dur: -1, vel: 1.5 }] });
  assert.equal(song.notes.length, 1);
  assert.equal(song.notes[0].vel, 1);
  assert.ok(song.notes[0].dur > 0);
});

test('Bax BWV 846: 1-takt C4 E4 G4 C5 E5, 35 takt, oxiri C-dur', () => {
  const s = JSON.parse(readFileSync(new URL('../src/songs/bach-prelude-c.json', import.meta.url)));
  assert.deepEqual(s.notes.slice(0, 5).map((n) => n.midi), [60, 64, 67, 72, 76]);
  assert.equal(s.notes.length, 32 * 16 + 2 * 16 + 5);
  const last = s.notes.slice(-5).map((n) => n.midi % 12).sort((a, b) => a - b);
  assert.deepEqual([...new Set(last)], [0, 4, 7]);
  assert.ok(s.notes.every((n) => n.midi >= 21 && n.midi <= 108 && n.dur > 0 && n.vel > 0 && n.vel <= 1));
});
