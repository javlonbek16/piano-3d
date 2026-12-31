import { test, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { Player } from '../src/player/Player.js';
import { SCHEDULER_MAX_NOTE_ONS, SCHEDULE_AHEAD_MAX_S, SCHEDULE_AHEAD_DECAY } from '../src/config.js';

// Vaqt/velocity aniq tekshiriladi — humanize o'chiq (u alohida test/audioModel.test.js da)
const NO_HUMANIZE = { humanize: { enabled: false } };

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
    setVolume(v) { this.volume = v; },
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
  const p = new Player(song, NO_HUMANIZE);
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
  const p = new Player(song, NO_HUMANIZE);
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

// Muvaffaqiyatsiz test ham setInterval'ni osiltirib qoldirmasin
const made = [];
const mk = (sng) => {
  const p = new Player(sng, NO_HUMANIZE);
  made.push(p);
  return p;
};
afterEach(() => made.splice(0).forEach((p) => p._stopAudio()));

const long = {
  title: 'l',
  duration: 10,
  notes: [0, 2, 4, 6, 8].map((t) => ({ midi: 60 + t, time: t, dur: 0.5, vel: 0.7 })),
  pedals: [],
};
const ons = (e, m) => e.ons.filter((o) => o.midi === m).map((o) => o.time);
const near = (a, b, msg) => assert.ok(Math.abs(a - b) < 1e-6, `${msg}: ${a} ≠ ${b}`);

test('tempo 200 %: notalar 2 baravar tez, kuy yarim vaqtda tugaydi; 50 % — 2 baravar sekin', async () => {
  for (const [rate, k] of [[2, 0.5], [0.5, 2]]) {
    const p = mk(long);
    const e = (p.engine = fakeEngine());
    p.setRate(rate);
    await p.play(); // song 0 = ctx 10.12
    for (let c = 10; c < 10.12 + 10 * k + 0.5; c += 0.02) {
      e.context.currentTime = c;
      if (p.playing) p._tick();
    }
    near(ons(e, 64)[0], 10.12 + 4 * k, `rate ${rate}: 4 s dagi nota`);
    assert.equal(p.playing, false, `rate ${rate}: kuy tugamadi`);
    assert.ok(Math.abs(e.context.currentTime - (10.12 + 10 * k)) < 0.6);
    p.engine.context.currentTime = 0; // keyingi aylanish uchun toza
  }
});

test('chalish vaqtida tempo: rejalangan oyna saqlanadi, keyingi notalar yangi tempda, soat uzluksiz', async () => {
  const p = mk(long);
  const e = (p.engine = fakeEngine());
  await p.play(); // song 0 = ctx 10.12
  e.context.currentTime = 11.12; // song 1.0, horizon 1.25
  p._tick();
  const before = p._audioTime();
  p.setRate(2);
  near(p._audioTime(), before, 'tempo almashganda soat sakramasin');
  // 1.25 gacha eski tempda (ctx 11.37), keyin 2×: 2 s dagi nota ctx 11.37 + 0.75/2
  e.context.currentTime = 11.6;
  p._tick();
  near(ons(e, 62)[0], 11.37 + 0.375, '2 s dagi nota');
  e.context.currentTime = 12.4; // song 1.25 + (12.4−11.37)·2 = 3.31
  near(p._audioTime(), 3.31, 'yangi tempdagi soat');
  p.setRate(1); // horizon = songAt(12.4+0.25) — keyingi tick'dan
  p._tick();
  p.pause();
  assert.equal(p.rate, 1);
});

test('seek: chalayotganda eski sessiya o`chadi va yangi joydan; pauzada faqat offset', async () => {
  const p = mk(long);
  const e = (p.engine = fakeEngine());
  let offs = 0;
  e.allOff = () => offs++;
  p.seek(3.5);
  assert.equal(p.getTime(), 3.5);
  assert.equal(p.fromTime, 3.5);
  await p.play(); // song 3.5 = ctx 10.12
  e.context.currentTime = 10.5;
  p._tick();
  near(ons(e, 64)[0], 10.62, '4 s dagi nota seek joyidan');
  assert.equal(ons(e, 62).length, 0, 'seek oldidagi nota chalinmasin');
  e.context.currentTime = 10.7;
  p.seek(7.9); // song 7.9 = ctx 10.82
  assert.equal(offs, 1);
  assert.equal(p.playing, true);
  assert.equal(p.fromTime, 7.9);
  p._tick();
  near(ons(e, 68)[0], 10.92, '8 s dagi nota');
  p.seek(99);
  assert.equal(p.offset, 10, 'davomiylikdan oshmasin');
  assert.equal(p.playing, false, 'oxiriga seek — to`xtaydi');
});

test('BUG-1 o`lchovi: scheduler kechiksa kech hodisalar sanaladi', async () => {
  const p = mk(long);
  const e = (p.engine = fakeEngine());
  await p.play();
  e.context.currentTime = 10.5;
  p._tick();
  e.context.currentTime = 12.42; // 2 s dagi nota (ctx 12.12) dan 300 ms o'tib birinchi tick
  p._tick();
  assert.equal(p.timing.late, 1);
  assert.ok(Math.abs(p.timing.lateMaxMs - 300) < 1e-6, `lateMaxMs=${p.timing.lateMaxMs}`);
  p.setVolume(0.3);
  assert.equal(e.volume, 0.3);
  p.pause();
});

test('zichlik chegarasi: bitta tick`da ≤ SCHEDULER_MAX_NOTE_ONS noteOn, qolgani keyingi tick`da; tugagan nota tashlanadi', async () => {
  const N = SCHEDULER_MAX_NOTE_ONS;
  // 2.5·N nota 0.5 s atrofida (har biri 0.1 ms farq bilan — normalize'dan o'tmagan xom ro'yxat)
  const dense = {
    title: 'd',
    duration: 5,
    notes: Array.from({ length: Math.round(2.5 * N) }, (_, i) => ({ midi: 21 + (i % 88), time: 0.5 + i * 1e-4, dur: 0.5, vel: 0.5 })),
    pedals: [],
  };
  const p = mk(dense);
  const e = (p.engine = fakeEngine());
  await p.play(); // song 0 = ctx 10.12
  assert.equal(e.ons.length, 0);
  e.context.currentTime = 10.5; // horizon 0.63 — hammasi oynada
  p._tick();
  assert.equal(e.ons.length, N, '1-tick');
  p._tick();
  assert.equal(e.ons.length, 2 * N, '2-tick');
  e.context.currentTime = 10.9; // song 0.78: qolganlari kechikib chalinadi (hali tugamagan)
  p._tick();
  assert.equal(e.ons.length, dense.notes.length, 'hech biri tashlanmadi');
  assert.ok(e.ons.slice(2 * N).every((o) => o.time === 10.9), 'kech nota now da');
  assert.equal(p.timing.capped, 2);
  assert.equal(p.timing.dropped, 0);

  // Tugash vaqti o'tib ketgan noteOn chalinmaydi, lekin sanaladi
  const q = mk(dense);
  const f = (q.engine = fakeEngine());
  await q.play();
  f.context.currentTime = 10.5;
  q._tick();
  f.context.currentTime = 11.2; // song 1.08 > 0.5 + 0.5: qolgan notalar tugagan
  q._tick();
  assert.equal(f.ons.length, N);
  assert.equal(q.timing.dropped, dense.notes.length - N);
});

// BUG-1: zich kuy — har 50 ms nota, 6 s
const dense = {
  title: 'd',
  duration: 6,
  notes: Array.from({ length: 120 }, (_, i) => ({ midi: 40 + (i % 40), time: i * 0.05, dur: 0.04, vel: 0.6 })),
  pedals: [],
};

test('BUG-1: tick uzilishi (sekin kadr) oynani kengaytiradi — keyingi shunday uzilishda kech nota yo`q', async () => {
  const p = mk(dense);
  const e = (p.engine = fakeEngine());
  await p.play(); // song 0 = ctx 10.12
  let c = 10;
  const step = (dt) => {
    c += dt;
    e.context.currentTime = c;
    p._tick();
  };
  for (let i = 0; i < 10; i++) step(0.025);
  assert.equal(p.timing.late, 0, 'oddiy tick`larda kech nota bo`lmasin');
  step(0.3); // birinchi 300 ms kadr: oyna 0.25 — kech notalar bo'ladi
  const lateFirst = p.timing.late;
  assert.ok(lateFirst > 0, 'birinchi uzilishda kech nota kutilgan');
  near(p.ahead, 1.5 * 0.3 + 0.05, 'oyna 1.5·uzilish + 50 ms');
  for (let k = 0; k < 8; k++) {
    step(0.025);
    step(0.3); // SwiftShader: muntazam sekin kadrlar
  }
  assert.equal(p.timing.late, lateFirst, 'kengaygan oynada yangi kech nota bo`lmasin');
  assert.ok(p.timing.aheadMaxMs >= 500 - 1e-6);
  p.pause();
});

test('BUG-1: oyna SCHEDULE_AHEAD_MAX_S dan oshmaydi va uzilish yo`qolsa sekin qaytadi', async () => {
  const p = mk(dense);
  const e = (p.engine = fakeEngine());
  await p.play();
  e.context.currentTime = 12; // 2 s uzilish
  p._tick();
  near(p.ahead, SCHEDULE_AHEAD_MAX_S, 'yuqori chegara');
  p.pause();
  await p.play(); // seek/pauza'dan keyin ham oyna saqlanadi
  near(p.ahead, SCHEDULE_AHEAD_MAX_S, 'sessiyalar orasida saqlanadi');
  let c = e.context.currentTime;
  for (let i = 0; i < 40; i++) {
    c += 0.025;
    e.context.currentTime = c;
    p._tick();
  }
  near(p.ahead, SCHEDULE_AHEAD_MAX_S - 40 * 0.025 * SCHEDULE_AHEAD_DECAY, '1 s silliq tick — sekin qisqaradi');
  p.pause();
});

test('BUG-1: pauza/seek`dan keyin navbatda qolgan eski tick nota chalmaydi', async () => {
  const p = mk(dense);
  const e = (p.engine = fakeEngine());
  await p.play();
  e.context.currentTime = 10.3;
  p._tick();
  p.pause();
  const n = e.ons.length;
  e.context.currentTime = 11;
  p._tick(); // Worker xabari pauzadan keyin kelgan
  assert.equal(e.ons.length, n, 'pauzadan keyin nota rejalandi');
  assert.equal(p.playing, false);
});

test('BUG-1: scheduler taymeri — stop`dan keyin eski id`li tick o`tmaydi (Worker soxtasi)', async () => {
  const workers = [];
  globalThis.Worker = class {
    constructor() { workers.push(this); this.sent = []; }
    postMessage(m) { this.sent.push(m); }
    terminate() { this.dead = true; }
  };
  try {
    const { createSchedulerTimer } = await import('../src/player/schedulerTimer.js');
    let ticks = 0;
    const t = createSchedulerTimer(() => ticks++, 25);
    const w = workers[0];
    t.start();
    const { id } = w.sent.at(-1);
    w.onmessage({ data: id });
    assert.equal(ticks, 1);
    t.stop();
    w.onmessage({ data: id }); // stop'dan oldin navbatga tushgan xabar
    assert.equal(ticks, 1, 'eski tick o`tdi');
    t.start();
    w.onmessage({ data: id }); // eski sessiya id'si
    assert.equal(ticks, 1, 'oldingi sessiya tick`i yangi sessiyada o`tdi');
    w.onmessage({ data: w.sent.at(-1).id });
    assert.equal(ticks, 2);
    t.dispose();
    assert.equal(w.dead, true);
  } finally {
    delete globalThis.Worker;
  }
});

test('ended: faqat kuy o`z-o`zidan oxiriga yetganda (pauza, oxiriga seek, setSong — yo`q)', async () => {
  const p = mk(long);
  const e = (p.engine = fakeEngine());
  let ended = 0;
  p.addEventListener('ended', () => ended++);
  await p.play(); // song 0 = ctx 10.12
  e.context.currentTime = 12;
  p._tick();
  p.pause();
  p.seek(10);
  await p.play(); // offset = duration → boshidan
  p.seek(99);
  p.setSong(long);
  assert.equal(ended, 0);
  await p.play();
  e.context.currentTime += 11;
  p._tick();
  assert.equal(p.playing, false);
  assert.equal(p.offset, 10);
  assert.equal(ended, 1);
  p._tick(); // navbatda qolgan tick qayta chiqarmasin
  assert.equal(ended, 1);
});
