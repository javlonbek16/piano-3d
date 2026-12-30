import { test } from 'node:test';
import assert from 'node:assert/strict';
import { KEY_OFFSETS, noteForCode, noteName, isTypingTarget, DEFAULT_BASE, LIVE_VEL } from '../src/input/keyMap.js';
import { UserPlay } from '../src/input/UserPlay.js';
import { KeyboardInput } from '../src/input/KeyboardInput.js';
import { MouseInput, orbitLock } from '../src/input/MouseInput.js';
import { orbitGate } from '../src/scene/orbitGate.js';
import { LiveVoice } from '../src/input/LiveVoice.js';

/** Soxta ovoz + vizual: hamma chaqiruvlar log'ga yoziladi */
function setup() {
  const log = [];
  const voice = {
    noteOn: (m) => log.push(['on', m]),
    noteOff: (m) => log.push(['off', m]),
    setSustain: (d) => log.push(['sustain', d]),
    allOff: () => log.push(['allOff']),
  };
  const visual = { press: (m) => log.push(['vdown', m]), release: (m) => log.push(['vup', m]) };
  const clock = { t: 0 };
  const play = new UserPlay({ voice, visual, now: () => clock.t });
  const events = []; // UserPlay hodisalari: [type, detail]
  for (const type of ['noteon', 'noteoff', 'sustain']) play.addEventListener(type, (e) => events.push([type, e.detail]));
  const kb = new KeyboardInput(play);
  const ons = () => log.filter((x) => x[0] === 'on').map((x) => x[1]);
  const offs = () => log.filter((x) => x[0] === 'off').map((x) => x[1]);
  return { log, play, kb, ons, offs, events, clock };
}

const close = (a, b, eps = 1e-12) => assert.ok(Math.abs(a - b) < eps, `${a} ≉ ${b}`);

/** Soxta KeyboardEvent */
function ev(code, extra = {}) {
  return { code, repeat: false, target: { tagName: 'BODY' }, prevented: false, preventDefault() { this.prevented = true; }, ...extra };
}
const tap = (kb, code, extra) => {
  kb.keydown(ev(code, extra));
  kb.keyup(ev(code, extra));
};

test('jadval: oq va qora klavishlar C4 dan', () => {
  const white = ['KeyA', 'KeyS', 'KeyD', 'KeyF', 'KeyG', 'KeyH', 'KeyJ', 'KeyK', 'KeyL', 'Semicolon', 'Quote'];
  assert.deepEqual(white.map((c) => noteForCode(c)), [60, 62, 64, 65, 67, 69, 71, 72, 74, 76, 77]);
  const black = ['KeyW', 'KeyE', 'KeyT', 'KeyY', 'KeyU', 'KeyO', 'KeyP'];
  assert.deepEqual(black.map((c) => noteForCode(c)), [61, 63, 66, 68, 70, 73, 75]);
  assert.equal(Object.keys(KEY_OFFSETS).length, 18);
  assert.equal(noteForCode('KeyQ'), null);
  assert.equal(DEFAULT_BASE, 60);
});

test('nota nomlari: C4, C#4, A0, C8', () => {
  assert.equal(noteName(60), 'C4');
  assert.equal(noteName(61), 'C#4');
  assert.equal(noteName(21), 'A0');
  assert.equal(noteName(108), 'C8');
  assert.equal(noteName(70), 'A#4');
});

test('klaviatura: bosish → noteOn + vizual, qo`yish → noteOff, preventDefault', () => {
  const { kb, log, play } = setup();
  const down = ev('KeyW');
  kb.keydown(down);
  assert.ok(down.prevented);
  assert.deepEqual(play.held, [61]);
  const up = ev('KeyW');
  kb.keyup(up);
  assert.ok(up.prevented);
  assert.deepEqual(log, [['on', 61], ['vdown', 61], ['off', 61], ['vup', 61]]);
  assert.deepEqual(play.held, []);
});

test('Z/X oktava: suriladi va C1..C7 da cheklanadi', () => {
  const { kb, ons } = setup();
  tap(kb, 'KeyX');
  assert.equal(kb.octave, 5);
  tap(kb, 'KeyA');
  for (let i = 0; i < 10; i++) tap(kb, 'KeyX');
  assert.equal(kb.octave, 7);
  for (let i = 0; i < 10; i++) tap(kb, 'KeyZ');
  assert.equal(kb.octave, 1);
  tap(kb, 'KeyA');
  assert.deepEqual(ons(), [72, 24]);
});

test('21..108 dan tashqari nota chalinmaydi', () => {
  const { kb, ons, play } = setup();
  for (let i = 0; i < 3; i++) tap(kb, 'KeyX'); // C7 = 96
  tap(kb, 'KeyK'); // 108 — chalinadi
  tap(kb, 'KeyO'); // 109 — yo'q
  tap(kb, 'Quote'); // 113 — yo'q
  assert.deepEqual(ons(), [108]);
  assert.equal(play.press(20), false);
  assert.equal(play.press(109), false);
});

test('e.repeat: uzoq bosish bitta noteOn (AC-16)', () => {
  const { kb, ons, offs } = setup();
  kb.keydown(ev('KeyA'));
  for (let i = 0; i < 20; i++) {
    const r = ev('KeyA', { repeat: true });
    kb.keydown(r);
    assert.ok(r.prevented);
  }
  kb.keydown(ev('KeyA')); // repeat bayrog'isiz takror ham urilmaydi
  kb.keyup(ev('KeyA'));
  assert.deepEqual(ons(), [60]);
  assert.deepEqual(offs(), [60]);
});

test('matn yoziladigan joy: chalinmaydi, preventDefault yo`q', () => {
  const targets = [{ tagName: 'INPUT' }, { tagName: 'TEXTAREA' }, { tagName: 'SELECT' }, { tagName: 'DIV', isContentEditable: true }];
  for (const target of targets) {
    assert.ok(isTypingTarget(target));
    const { kb, log } = setup();
    for (const code of ['KeyA', 'Space', 'KeyX']) {
      const e = ev(code, { target });
      kb.keydown(e);
      kb.keyup(ev(code, { target }));
      assert.equal(e.prevented, false);
    }
    assert.deepEqual(log, []);
    assert.equal(kb.octave, 4);
  }
  assert.equal(isTypingTarget({ tagName: 'BUTTON' }), false);
  assert.equal(isTypingTarget(null), false);
});

test('tugma (button) ustida: chalinadi, Space preventDefault (keydown va keyup)', () => {
  const { kb, ons, log } = setup();
  const target = { tagName: 'BUTTON' };
  const d = ev('Space', { target });
  const u = ev('Space', { target });
  kb.keydown(d);
  kb.keyup(u);
  assert.ok(d.prevented && u.prevented);
  tap(kb, 'KeyA', { target });
  assert.deepEqual(ons(), [60]);
  assert.deepEqual(log.slice(0, 2), [['sustain', true], ['sustain', false]]);
});

test('ctrl/meta/alt bilan — e`tiborsiz', () => {
  for (const mod of ['ctrlKey', 'metaKey', 'altKey']) {
    const { kb, log } = setup();
    const e = ev('KeyS', { [mod]: true });
    kb.keydown(e);
    kb.keydown(ev('KeyX', { [mod]: true }));
    assert.equal(e.prevented, false);
    assert.deepEqual(log, []);
    assert.equal(kb.octave, 4);
  }
});

test('modifikator keyin bosilsa ham keyup notani tugatadi', () => {
  const { kb, offs } = setup();
  kb.keydown(ev('KeyA'));
  kb.keyup(ev('KeyA', { ctrlKey: true }));
  assert.deepEqual(offs(), [60]);
});

test('Space sustain: bosish/qo`yish UserPlay va voice ga', () => {
  const { kb, play, log } = setup();
  kb.keydown(ev('Space'));
  kb.keydown(ev('Space', { repeat: true }));
  assert.equal(play.sustain, true);
  kb.keyup(ev('Space'));
  assert.equal(play.sustain, false);
  assert.deepEqual(log, [['sustain', true], ['sustain', false]]);
});

test('bosib turib oktava o`zgarsa — aynan bosilgan nota tugaydi', () => {
  const { kb, ons, offs } = setup();
  kb.keydown(ev('KeyA')); // 60
  tap(kb, 'KeyX');
  kb.keydown(ev('KeyS')); // 74
  kb.keyup(ev('KeyA'));
  kb.keyup(ev('KeyS'));
  assert.deepEqual(ons(), [60, 74]);
  assert.deepEqual(offs(), [60, 74]);
});

test('blur: hamma nota va sustain qo`yib yuboriladi, keyin keyup hech narsa qilmaydi', () => {
  const { kb, play, log } = setup();
  kb.keydown(ev('KeyA'));
  kb.keydown(ev('KeyD'));
  kb.keydown(ev('Space'));
  play.press(30, 'mouse');
  kb.reset();
  play.releaseAll();
  assert.deepEqual(play.held, []);
  assert.equal(play.sustain, false);
  assert.deepEqual(log.slice(-4), [['allOff'], ['vup', 60], ['vup', 64], ['vup', 30]]);
  const n = log.length;
  kb.keyup(ev('KeyA'));
  kb.keyup(ev('Space'));
  assert.equal(log.length, n);
  kb.keydown(ev('KeyA')); // qayta bosish ishlaydi
  assert.deepEqual(log.at(-2), ['on', 60]);
});

test('ikki manba bitta klavishda: nota bitta, oxirgisi qo`yganda tugaydi', () => {
  const { play, ons, offs } = setup();
  play.press(60, 'key:KeyA');
  play.press(60, 'mouse');
  play.release(60, 'key:KeyA');
  assert.deepEqual(offs(), []);
  play.release(60, 'mouse');
  assert.deepEqual(ons(), [60]);
  assert.deepEqual(offs(), [60]);
});

test('sichqoncha: bosish, sudrash (glissando), klavishdan chiqish, qaytish, qo`yish', () => {
  const { play, log } = setup();
  let under = 60; // kursor ostidagi klavish
  const orbit = [];
  const mouse = new MouseInput(play, { pick: () => under, setOrbit: (on) => orbit.push(on) });
  const p = (extra = {}) => ({ pointerId: 1, button: 0, clientX: 0, clientY: 0, ...extra });

  assert.equal(mouse.down(p()), true);
  assert.deepEqual(orbit, [false]);
  mouse.move(p()); // o'sha klavish — hech narsa
  under = 62;
  mouse.move(p());
  mouse.move(p({ pointerId: 2 })); // boshqa pointer — e'tiborsiz
  under = null;
  mouse.move(p()); // klavishdan chiqdi — nota tugaydi, bosish davom etadi
  assert.deepEqual(play.held, []);
  under = 64;
  mouse.move(p());
  mouse.up(p());
  assert.deepEqual(orbit, [false, true]);
  assert.deepEqual(log.filter((x) => x[0] === 'on' || x[0] === 'off'), [
    ['on', 60], ['off', 60], ['on', 62], ['off', 62], ['on', 64], ['off', 64],
  ]);
  mouse.move(p()); // qo'yilgandan keyin harakat — hech narsa
  assert.deepEqual(play.held, []);
});

test('sichqoncha: o`ng tugma, bo`sh joy — chalinmaydi, kamera o`chirilmaydi; canvas`dan chiqish tugatadi', () => {
  const { play } = setup();
  let under = null;
  const orbit = [];
  const mouse = new MouseInput(play, { pick: () => under, setOrbit: (on) => orbit.push(on) });
  assert.equal(mouse.down({ pointerId: 1, button: 0 }), false);
  under = 60;
  assert.equal(mouse.down({ pointerId: 1, button: 2 }), false);
  assert.deepEqual(orbit, []);
  mouse.down({ pointerId: 1, button: 0 });
  assert.deepEqual(play.held, [60]);
  mouse.end(); // pointerleave
  assert.deepEqual(play.held, []);
  assert.deepEqual(orbit, [false, true]);
  mouse.up({ pointerId: 1 }); // keyingi pointerup — hech narsa
  assert.deepEqual(orbit, [false, true]);
});

const brief = (events) => events.map(([type, d]) => (type === 'sustain' ? `sustain ${d.down}` : `${type} ${d.midi} ${d.source}`));

test('hodisalar: noteon {midi, velocity, source, time}, noteoff {midi, source, time}, sustain {down, time}', () => {
  const { kb, events, clock } = setup();
  clock.t = 5;
  kb.keydown(ev('KeyA'));
  clock.t = 5.5;
  kb.keydown(ev('Space'));
  clock.t = 6;
  kb.keyup(ev('KeyA')); // sustain bosiq — noteoff baribir shu paytda chiqadi
  clock.t = 7;
  kb.keyup(ev('Space'));
  assert.deepEqual(events, [
    ['noteon', { midi: 60, velocity: LIVE_VEL, source: 'keyboard', time: 5 }],
    ['sustain', { down: true, time: 5.5 }],
    ['noteoff', { midi: 60, source: 'keyboard', time: 6 }],
    ['sustain', { down: false, time: 7 }],
  ]);
  close(LIVE_VEL, 80 / 127);
});

test('hodisalar chiqmaydi: diapazondan tashqari, e.repeat, input, modifikator, ikkinchi manba', () => {
  const { kb, play, events } = setup();
  for (let i = 0; i < 3; i++) tap(kb, 'KeyX');
  tap(kb, 'Quote'); // 113
  kb.keydown(ev('KeyA')); // 96
  kb.keydown(ev('KeyA', { repeat: true }));
  kb.keydown(ev('KeyS', { target: { tagName: 'INPUT' } }));
  kb.keydown(ev('KeyD', { ctrlKey: true }));
  play.press(96, 'mouse'); // allaqachon bosilgan
  play.release(96, 'mouse');
  assert.deepEqual(brief(events), ['noteon 96 keyboard']);
  play.press(20);
  assert.deepEqual(brief(events), ['noteon 96 keyboard']);
});

test('hodisalar: glissando — eskisiga noteoff, yangisiga noteon; blur — hamma ushlanganga noteoff', () => {
  const { play, kb, events } = setup();
  let under = 60;
  const mouse = new MouseInput(play, { pick: () => under, setOrbit: () => {} });
  mouse.down({ pointerId: 1, button: 0 });
  under = 62;
  mouse.move({ pointerId: 1 });
  kb.keydown(ev('KeyD')); // 64
  kb.keydown(ev('Space'));
  play.press(70); // dev
  assert.deepEqual(brief(events), ['noteon 60 mouse', 'noteoff 60 mouse', 'noteon 62 mouse', 'noteon 64 keyboard', 'sustain true', 'noteon 70 dev']);
  events.length = 0;
  mouse.end();
  kb.reset();
  play.releaseAll();
  assert.deepEqual(brief(events), ['noteoff 62 mouse', 'noteoff 64 keyboard', 'noteoff 70 dev', 'sustain false']);
  events.length = 0;
  play.releaseAll(); // takror — hodisa yo'q
  assert.deepEqual(events, []);
});

test('ref-count: klaviatura + sichqoncha bitta midi — noteon/ovoz birinchisida, noteoff/release oxirgisida', () => {
  const { play, kb, events, ons, offs } = setup();
  const mouse = new MouseInput(play, { pick: () => 60, setOrbit: () => {} });
  kb.keydown(ev('KeyA')); // 60, birinchi manba — klaviatura
  mouse.down({ pointerId: 1, button: 0 });
  kb.keyup(ev('KeyA'));
  assert.deepEqual(play.held, [60]);
  assert.deepEqual(offs(), []);
  mouse.up({ pointerId: 1 });
  assert.deepEqual(ons(), [60]);
  assert.deepEqual(offs(), [60]);
  assert.deepEqual(brief(events), ['noteon 60 keyboard', 'noteoff 60 mouse']);

  // teskari tartib: sichqoncha birinchi, klaviatura oxirgi
  events.length = 0;
  mouse.down({ pointerId: 2, button: 0 });
  kb.keydown(ev('KeyA'));
  mouse.up({ pointerId: 2 });
  kb.keyup(ev('KeyA'));
  assert.deepEqual(brief(events), ['noteon 60 mouse', 'noteoff 60 keyboard']);
});

test('hodisalar sinxron: ovoz engine yuklanishini kutmaydi', () => {
  const player = { engine: null };
  const voice = new LiveVoice(player, { createEngine: () => new Promise(() => {}) }); // hech qachon yuklanmaydi
  const play = new UserPlay({ voice, visual: { press() {}, release() {} }, now: () => 1 });
  const got = [];
  play.addEventListener('noteon', (e) => got.push(`on ${e.detail.midi}`));
  play.addEventListener('noteoff', (e) => got.push(`off ${e.detail.midi}`));
  play.press(60, 'mouse');
  assert.deepEqual(got, ['on 60']);
  play.release(60, 'mouse');
  assert.deepEqual(got, ['on 60', 'off 60']);
});

test('orbitLock: bosish kamerani o`chiradi, qo`yish yoqadi; FPP sababi bilan birga yagona darvozada; null — tegilmaydi', () => {
  const on = { enabled: true };
  const lockOn = orbitLock(on);
  lockOn(false);
  assert.equal(on.enabled, false);
  lockOn(false); // takror
  lockOn(true);
  assert.equal(on.enabled, true);

  const fpp = { enabled: true };
  orbitGate(fpp).set('fpp', true); // FPP rejimi
  const lockFpp = orbitLock(fpp);
  lockFpp(false);
  lockFpp(true);
  assert.equal(fpp.enabled, false, 'FPP`da bosishdan keyin ham o`chiq');
  lockFpp(true); // bosishsiz tiklash — hech narsa
  assert.equal(fpp.enabled, false);

  assert.doesNotThrow(() => {
    const none = orbitLock(null);
    none(false);
    none(true);
  });

  // MouseInput bilan: bosish → o'chadi, qo'yish → darvoza bo'yicha
  const { play } = setup();
  const mouse = new MouseInput(play, { pick: () => 60, setOrbit: orbitLock(fpp) });
  mouse.down({ pointerId: 1, button: 0 });
  mouse.up({ pointerId: 1 });
  assert.equal(fpp.enabled, false);
  const mouse2 = new MouseInput(play, { pick: () => 60, setOrbit: orbitLock(on) });
  mouse2.down({ pointerId: 1, button: 0 });
  assert.equal(on.enabled, false);
  mouse2.end();
  assert.equal(on.enabled, true);
});

test('orbit (review): bosib turganda FPP yoqilsa/o`chirilsa — orbit oxirida to`g`ri holatda', () => {
  const { play } = setup();
  // 1) bosish → FPP yoqildi → qo'yish: FPP'da o'chiq qoladi; FPP o'chirilsa — yoqiladi
  const c1 = { enabled: true };
  const m1 = new MouseInput(play, { pick: () => 60, setOrbit: orbitLock(c1) });
  m1.down({ pointerId: 1, button: 0 });
  orbitGate(c1).set('fpp', true);
  m1.up({ pointerId: 1 });
  assert.equal(c1.enabled, false, 'FPP`da yoniq qolib ketdi');
  orbitGate(c1).set('fpp', false);
  assert.equal(c1.enabled, true, 'oddiy rejimda o`chiq qolib ketdi');
  // 2) FPP'da bosish → FPP'dan chiqildi (hali bosilgan) → qo'yish: yoqiladi
  const c2 = { enabled: true };
  orbitGate(c2).set('fpp', true);
  const m2 = new MouseInput(play, { pick: () => 62, setOrbit: orbitLock(c2) });
  m2.down({ pointerId: 1, button: 0 });
  orbitGate(c2).set('fpp', false);
  assert.equal(c2.enabled, false, 'bosib turganda kamera aylanmasin');
  m2.up({ pointerId: 1 });
  assert.equal(c2.enabled, true, 'oddiy rejimda o`chiq qolib ketdi');
});
