import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LiveVoice } from '../src/input/LiveVoice.js';
import { LiveKeys } from '../src/input/LiveKeys.js';
import { LIVE_VEL } from '../src/input/keyMap.js';
import { pressDepth, pressTime, RELEASE_TIME } from '../src/piano/keyMotion.js';

const close = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) < eps, `${a} ≉ ${b}`);

/** Soxta AudioEngine: instrument chaqiruvlari log'ga yoziladi */
function fakeEngine(log, { ready = true } = {}) {
  const engine = {
    mode: 'synth',
    output: ready ? { id: 'out' } : null,
    context: { currentTime: 1 },
    loads: 0,
    volume: null,
    async load() {
      this.loads++;
      this.output ??= { id: 'out' };
    },
    setVolume(v) {
      this.volume = v;
    },
    _createInstrument() {
      const inst = {
        disposed: false,
        connect(to) {
          log.push(['connect', to.id]);
          return inst;
        },
        triggerAttack: (n, t, v) => log.push(['attack', n, t, v]),
        triggerRelease: (n, t) => log.push(['release', n, t]),
        dispose() {
          inst.disposed = true;
          log.push(['dispose']);
        },
      };
      return inst;
    },
  };
  return engine;
}

const notes = (log) => log.filter((x) => x[0] === 'attack' || x[0] === 'release').map((x) => `${x[0]} ${x[1]}`);

test('LiveVoice: tayyor engine — o`z instrumenti output`ga, vel 80/127, ctx vaqti', () => {
  const log = [];
  const player = { engine: fakeEngine(log) };
  const v = new LiveVoice(player);
  v.noteOn(60);
  v.noteOff(60);
  assert.deepEqual(log, [['connect', 'out'], ['attack', 'C4', 1, LIVE_VEL], ['release', 'C4', 1]]);
});

test('LiveVoice: sustain — nota pedal qo`yilguncha chalinadi, bosib turilgani qoladi', () => {
  const log = [];
  const v = new LiveVoice({ engine: fakeEngine(log) });
  v.setSustain(true);
  v.noteOn(60);
  v.noteOff(60);
  v.noteOn(62); // hali bosib turilgan
  assert.deepEqual(notes(log), ['attack C4', 'attack D4']);
  v.setSustain(false);
  assert.deepEqual(notes(log), ['attack C4', 'attack D4', 'release C4']);
  v.noteOff(62);
  assert.deepEqual(notes(log).at(-1), 'release D4');
});

test('LiveVoice: sustain ostida qayta bosish — avval release, keyin attack', () => {
  const log = [];
  const v = new LiveVoice({ engine: fakeEngine(log) });
  v.setSustain(true);
  v.noteOn(61);
  v.noteOff(61);
  v.noteOn(61);
  const ev = log.filter((x) => x[0] !== 'connect');
  assert.deepEqual(ev.map((x) => `${x[0]} ${x[1]}`), ['attack C#4', 'release C#4', 'attack C#4']);
  assert.ok(ev[2][2] > ev[1][2]); // attack release'dan keyin
  v.allOff();
  assert.deepEqual(notes(log).at(-1), 'release C#4');
  assert.equal(v.sustain, false);
});

test('LiveVoice: engine yo`q — yaratiladi, yuklangach player.engine ga yoziladi, hali bosilgan nota chalinadi', async () => {
  const log = [];
  const player = { engine: null, volume: 0.4 };
  const created = fakeEngine(log, { ready: false });
  const v = new LiveVoice(player, { createEngine: async () => created });
  v.noteOn(60);
  v.noteOn(64);
  v.noteOff(64); // yuklanmasdan qo'yildi — chalinmaydi
  assert.deepEqual(log, []);
  await v.whenReady();
  assert.equal(player.engine, created);
  assert.equal(created.loads, 1);
  assert.equal(created.volume, 0.4);
  assert.deepEqual(notes(log), ['attack C4']);
});

test('LiveVoice: sampler yuklanayotgan engine — bufer kelguncha kutadi', async () => {
  const log = [];
  const engine = fakeEngine(log);
  engine.mode = 'sampler';
  engine.buffers = null;
  const v = new LiveVoice({ engine }, { pollMs: 1 });
  v.noteOn(60);
  const done = v.whenReady();
  await new Promise((r) => setTimeout(r, 5));
  assert.deepEqual(log, []); // _createInstrument bufersiz chaqirilmadi
  engine.buffers = {};
  await done;
  assert.deepEqual(notes(log), ['attack C4']);
});

test('LiveVoice: Player engine`i yuklanmoqda — load() qayta chaqirilmaydi (ikkinchi reverb/master yo`q), tayyor bo`lgach chalinadi', async () => {
  const log = [];
  const engine = fakeEngine(log, { ready: false });
  const v = new LiveVoice({ engine }, { pollMs: 1 });
  v.noteOn(60);
  const done = v.whenReady();
  await new Promise((r) => setTimeout(r, 5));
  engine.output = { id: 'out' }; // Player.play'dagi load() tugadi
  await done;
  assert.equal(engine.loads, 0);
  assert.deepEqual(notes(log), ['attack C4']);
});

test('LiveVoice: player.engine almashsa — eski instrument yo`q qilinib yangisida yaratiladi', () => {
  const log = [];
  const player = { engine: fakeEngine(log) };
  const v = new LiveVoice(player);
  v.noteOn(60);
  v.noteOff(60);
  player.engine = fakeEngine(log);
  player.engine.output = { id: 'out2' };
  v.noteOn(62);
  assert.deepEqual(log.slice(3).map((x) => x.slice(0, 2)), [['dispose'], ['connect', 'out2'], ['attack', 'D4']]);
});

test('LiveKeys: bosilganda chuqurlikka tushadi, qo`yilgach 0 ga qaytadi va kuzatuvdan chiqadi', () => {
  const k = new LiveKeys();
  const depth = pressDepth(LIVE_VEL);
  k.press(60, 10);
  assert.equal(k.angle(60, 10), 0);
  const mid = k.angle(60, 10 + pressTime(LIVE_VEL) / 2);
  assert.ok(mid > 0 && mid < depth);
  close(k.angle(60, 11), depth);
  k.release(60, 11);
  const up = k.angle(60, 11 + RELEASE_TIME / 2);
  assert.ok(up > 0 && up < depth);
  close(k.angle(60, 11 + RELEASE_TIME), 0);

  // apply: kuy burchagidan kattasi, tugagach kuzatuvdan chiqadi
  const pivot = { rotation: { x: 0.5 + 0.01 } }; // kuy 0.01 bosgan
  const piano = { getKey: (m) => (m === 60 ? { pivot, restRotationX: 0.5 } : null) };
  k.press(60, 20);
  k.apply(piano, 21);
  close(pivot.rotation.x, 0.5 + Math.max(0.01, depth));
  pivot.rotation.x = 0.5 + 0.2; // kuy chuqurroq — kuyniki qoladi
  k.apply(piano, 21);
  close(pivot.rotation.x, 0.7);
  k.release(60, 22);
  pivot.rotation.x = 0.5;
  k.apply(piano, 22 + RELEASE_TIME + 0.01);
  close(pivot.rotation.x, 0.5);
  assert.equal(k.keys.size, 0);
});

test('LiveKeys: tez qayta bosish joriy burchakdan davom etadi (sakramaydi)', () => {
  const k = new LiveKeys();
  k.press(60, 0);
  k.release(60, 1);
  const at = 1 + RELEASE_TIME / 3;
  const before = k.angle(60, at);
  k.press(60, at);
  close(k.angle(60, at), before);
  assert.ok(k.keys.get(60).length <= 2);
});
