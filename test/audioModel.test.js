import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  cutoffHz, velocityGain, damperReleaseS, panFor, layerIndex, nearestSample, reverbIR, resonanceIR, mulberry32, reverbMix,
} from '../src/audio/pianoModel.js';
import { toMidi } from '../src/audio/PianoVoices.js';
import { humanizeNotes, isFlatVelocity } from '../src/player/humanize.js';
import { AUDIO_FX, SAMPLE_LAYERS } from '../src/config.js';

test('velocity → tembr: forte yorqinroq va balandroq, yuqori registr yorqinroq', () => {
  assert.ok(cutoffHz(60, 0.2) < cutoffHz(60, 0.5));
  assert.ok(cutoffHz(60, 0.5) < cutoffHz(60, 1));
  assert.ok(cutoffHz(36, 0.6) < cutoffHz(84, 0.6));
  assert.ok(cutoffHz(60, 1) <= 20000 && cutoffHz(21, 0) >= 200);
  assert.ok(velocityGain(0.3) < velocityGain(0.7));
  assert.ok(velocityGain(0) >= AUDIO_FX.velocityTimbre.minGain);
  assert.equal(velocityGain(1), 1);
});

test('demper: bass sekin, yuqori tez so`nadi; E6+ da demper yo`q; o`chirilsa — bir xil release', () => {
  assert.ok(damperReleaseS(28) > damperReleaseS(60));
  assert.ok(damperReleaseS(60) > damperReleaseS(84));
  assert.equal(damperReleaseS(AUDIO_FX.damper.noDamperFrom), Infinity);
  assert.equal(damperReleaseS(100), Infinity);
  const off = { ...AUDIO_FX.damper, enabled: false };
  assert.equal(damperReleaseS(28, off), off.releaseS);
  assert.equal(damperReleaseS(100, off), off.releaseS);
});

test('stereo: bass chapda, yuqori o`ngda, kenglik chegarasida; o`chirilsa markaz', () => {
  assert.ok(panFor(21) < 0 && panFor(108) > 0);
  assert.ok(Math.abs(panFor(21)) <= AUDIO_FX.stereo.width + 1e-9);
  assert.equal(panFor(21, { enabled: false, width: 1 }), 0);
});

test('qatlam tanlash: velocity bo`yicha; yuklanmagan qatlam o`rniga eng yaqini', () => {
  const layers = [{ maxVel: 0.3 }, { maxVel: 0.6 }, { maxVel: 1 }];
  assert.equal(layerIndex(0.1, layers), 0);
  assert.equal(layerIndex(0.5, layers), 1);
  assert.equal(layerIndex(0.9, layers), 2);
  assert.equal(layerIndex(0.9, layers, (i) => i === 1), 1);
  assert.equal(layerIndex(0.9, layers, () => false), -1);
  assert.equal(layerIndex(0.5, SAMPLE_LAYERS), 0);
  assert.equal(SAMPLE_LAYERS.at(-1).maxVel, 1, 'oxirgi qatlam 1 gacha qoplaydi');
});

test('nota nomlari va eng yaqin sample', () => {
  assert.equal(toMidi('C4'), 60);
  assert.equal(toMidi('D#4'), 63);
  assert.equal(toMidi('Ds4'), 63);
  assert.equal(toMidi('F#1'), 30);
  assert.equal(toMidi('A0'), 21);
  assert.equal(toMidi('C8'), 108);
  assert.equal(toMidi(61), 61);
  assert.equal(nearestSample(62, [57, 60, 63, 66]), 63);
});

test('protsedural IR: chekli, normallashgan, deterministik', () => {
  const [l, r] = reverbIR(48000, { decay: 2.2, preDelay: 0.018, damping: 0.6 });
  assert.equal(l.length, Math.ceil(48000 * 2.218));
  assert.ok(l.every(Number.isFinite) && r.every(Number.isFinite));
  assert.ok(l.slice(0, 800).every((x) => x === 0), 'pre-delay jim');
  const tail = l.slice(-4800).reduce((m, x) => Math.max(m, Math.abs(x)), 0);
  const head = l.slice(2000, 6800).reduce((m, x) => Math.max(m, Math.abs(x)), 0);
  assert.ok(tail < head / 100, 'dum so`nadi');
  assert.deepEqual(reverbIR(8000, {})[0], reverbIR(8000, {})[0]);
  const t0 = performance.now();
  const res = resonanceIR(48000, { decay: 2.2 });
  assert.ok(performance.now() - t0 < 1500, 'rezonans IR tez generatsiya');
  assert.ok(res.every(Number.isFinite));
  assert.ok(res.some((x) => x !== 0));
});

test('reverb aralashmasi: equal-power, o`chiq — faqat dry', () => {
  const [d, w] = reverbMix(true, 0.18);
  assert.ok(Math.abs(d * d + w * w - 1) < 1e-9);
  assert.deepEqual(reverbMix(false, 0.18), [1, 0]);
});

test('humanize: tekis velocity — ±timing va ±velocity chegarada, deterministik; dinamikali fayl o`zgarmaydi', () => {
  const rnd = mulberry32(3);
  const flat = {
    title: 'flat', duration: 20,
    notes: Array.from({ length: 200 }, (_, i) => ({ midi: 48 + (i % 24), time: Math.floor(i / 2) * 0.25, dur: 0.24, vel: 0.7 })),
  };
  assert.ok(isFlatVelocity(flat.notes));
  const h = humanizeNotes(flat);
  assert.notEqual(h, flat.notes);
  const fx = AUDIO_FX.humanize;
  let moved = 0;
  for (let i = 0; i < h.length; i++) {
    const dt = Math.abs(h[i].time - flat.notes[i].time);
    assert.ok(dt <= (fx.timingMs * 1.25) / 1000 + 0.0051, `timing ${dt}`);
    assert.ok(Math.abs(h[i].vel - 0.7) <= fx.velocity / 127 + 1e-9);
    if (dt > 0.0005) moved++;
  }
  assert.ok(moved > h.length / 2, 'ko`pchilik nota siljigan');
  assert.deepEqual(humanizeNotes(flat), h, 'deterministik');
  assert.equal(flat.notes[0].vel, 0.7, 'asl Song o`zgarmaydi');
  // bir xil balandlik: oldingisi keyingisi boshlanishidan oldin tugaydi
  const byMidi = new Map();
  for (const n of [...h].sort((a, b) => a.time - b.time)) {
    const p = byMidi.get(n.midi);
    if (p) assert.ok(p.time + p.dur < n.time, 'same-midi overlap');
    byMidi.set(n.midi, n);
  }

  const dyn = { title: 'dyn', duration: 5, notes: flat.notes.slice(0, 40).map((n) => ({ ...n, vel: 0.3 + 0.6 * rnd() })) };
  assert.equal(humanizeNotes(dyn), dyn.notes);
  assert.equal(humanizeNotes(flat, { ...fx, enabled: false }), flat.notes);
});
