import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Player } from '../src/player/Player.js';

// Soxta AudioEngine: soat qo'lda boshqariladi, noteOn chaqiruvlari yoziladi
function fakeEngine() {
  return {
    context: { currentTime: 10 },
    outputLatency: 0.05,
    ons: [],
    async load() {},
    startSession() {},
    noteOn(midi, vel, time) { this.ons.push({ midi, time }); },
    noteOff() {},
    setPedal() {},
    allOff() {},
  };
}

const song = {
  title: 't',
  duration: 3,
  notes: [
    { midi: 60, time: 0.5, dur: 0.1, vel: 0.7 },
    { midi: 62, time: 0.97, dur: 0.1, vel: 0.7 }, // [vizual t, audio t] oralig'ida
    { midi: 64, time: 1.2, dur: 0.1, vel: 0.7 },
  ],
  pedals: [],
};

test('pauza offset audio soatidan olinadi: latency oralig`idagi nota resume`da qayta chalinmaydi', async () => {
  const p = new Player(song);
  const e = (p.engine = fakeEngine());
  await p.play(); // startCtxTime = 10.12
  e.context.currentTime = 11.12; // audio t = 1.0, vizual t = 0.95
  assert.ok(Math.abs(p.getTime() - 0.95) < 1e-9);
  p._tick();
  p.pause();
  assert.ok(Math.abs(p.offset - 1.0) < 1e-9, `offset=${p.offset}`);
  await p.play(); // startCtxTime = 11.24 − 1.0
  e.context.currentTime = 11.6; // audio t = 1.36
  p._tick();
  p.pause();
  const count = (m) => e.ons.filter((o) => o.midi === m).length;
  assert.equal(count(62), 1, '0.97 dagi nota ikki marta chalindi');
  assert.equal(count(64), 2, 'pauzada o`chirilgan (gate) 1.2 dagi nota resume`da qayta chalinishi kerak');
});

test('setSong chalish vaqtida: eski kuy darhol to`xtaydi, vaqt 0:00, keyingi play yangi kuydan', async () => {
  const p = new Player(song);
  const e = (p.engine = fakeEngine());
  let offs = 0;
  e.allOff = () => offs++;
  const events = [];
  p.addEventListener('songchange', () => events.push('song'));
  await p.play();
  e.context.currentTime = 11.0;
  p._tick();
  const other = { title: 'b', duration: 2, notes: [{ midi: 70, time: 0, dur: 0.5, vel: 0.7 }], pedals: [] };
  p.setSong(other);
  assert.equal(p.playing, false);
  assert.equal(offs, 1, 'allOff chaqirilmadi — nota osilib qolishi mumkin');
  assert.equal(p.offset, 0);
  assert.equal(p.fromTime, 0);
  assert.equal(p.getTime(), 0);
  assert.equal(p.duration, 2);
  assert.deepEqual(events, ['song']);
  const before = e.ons.length;
  await p.play();
  p._tick();
  p.pause();
  assert.deepEqual(e.ons.slice(before).map((o) => o.midi), [70]);
});
