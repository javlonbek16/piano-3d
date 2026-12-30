// FPP jonli barmoqlash (LiveHands): qo'l tanlash, akkord taqsimoti, 60–80 ms da yetish, qo'llar kesishmasligi.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LiveHands, LIVE_APPROACH, FINGER_OFFSET, MIN_PRESS } from '../src/pianist/liveHands.js';
import { standardKeyLayout, whiteIndex, MIN_HAND_GAP, MAX_SPAN } from '../src/pianist/plan.js';
import { RELEASE_LIFT } from '../src/pianist/handMotion.js';

const layout = standardKeyLayout();
const mk = () => new LiveHands(layout, { chestX: layout.x[60] });
const finger = (lh, t, midi) => {
  const m = lh.sample(t);
  for (let h = 0; h < 2; h++) for (let f = 0; f < 5; f++) if (m.hands[h].fingers[f].midi === midi) return { h, f: f + 1, ...m.hands[h].fingers[f] };
  return null;
};

test('jonli: C4 dan past — chap qo`l, C4 va yuqori — o`ng qo`l', () => {
  const lh = mk();
  assert.equal(lh.noteOn(59, 0.6, 0).hand, 0);
  assert.equal(lh.noteOn(60 + 12, 0.6, 1).hand, 1);
  assert.equal(lh.noteOn(60, 0.6, 2).hand, 1);
  assert.equal(lh.noteOn(36, 0.6, 3).hand, 0);
});

test('jonli: barmoq 70 ms da yetadi (60–80 ms), qo`l ko`chishi ham shu ichida; undan oldin bosmaydi', () => {
  assert.ok(LIVE_APPROACH >= 0.06 && LIVE_APPROACH <= 0.08);
  const lh = mk();
  const t0 = 10;
  const r = lh.noteOn(84, 0.7, t0); // C6 — o'ng qo'l uzoqqa ko'chadi
  const mid = finger(lh, t0 + 0.03, 84);
  assert.equal(mid.pressing, false);
  assert.ok(mid.weight > 0 && mid.height > 0, 'tushmoqda');
  const at = finger(lh, t0 + LIVE_APPROACH, 84);
  assert.equal(at.pressing, true);
  assert.equal(at.height, 0);
  const out = lh.sample(t0 + LIVE_APPROACH);
  const c = out.hands[1].center;
  assert.ok(Math.abs(c + FINGER_OFFSET[1][r.finger - 1] - whiteIndex(84)) <= 0.51, `qo'l yetib kelgan: c=${c}`);
  // Qisqa bosish (20 ms) ham ko'rinadi: barmoq yetgach ≥ MIN_PRESS bosib turadi, keyin ko'tariladi
  lh.noteOff(84, t0 + 0.02);
  assert.equal(finger(lh, t0 + LIVE_APPROACH + MIN_PRESS * 0.5, 84).pressing, true);
  assert.equal(finger(lh, t0 + LIVE_APPROACH + MIN_PRESS + RELEASE_LIFT + 0.01, 84), null, 'qo`yilgach barmoq bo`shaydi');
});

test('jonli: akkord C–E–G (o`ng) — 1, 3, 5; (chap) — 5, 3, 1; tartib saqlanadi', () => {
  const lh = mk();
  for (const [i, m] of [60, 64, 67].entries()) lh.noteOn(m, 0.6, 1 + i * 0.005);
  assert.deepEqual([60, 64, 67].map((m) => finger(lh, 1.1, m).f), [1, 3, 5]);
  for (const [i, m] of [48, 52, 55].entries()) lh.noteOn(m, 0.6, 2 + i * 0.005);
  assert.deepEqual([48, 52, 55].map((m) => finger(lh, 2.1, m).f), [5, 3, 1]);
});

test('jonli: akkord teskari tartibda kelsa ham (G, E, C) barmoqlar to`g`ri taqsimlanadi', () => {
  const lh = mk();
  for (const [i, m] of [67, 64, 60].entries()) lh.noteOn(m, 0.6, 1 + i * 0.01);
  assert.deepEqual([60, 64, 67].map((m) => finger(lh, 1.2, m).f), [1, 3, 5]);
});

test('jonli: 3–5 notali akkordlar — har nota alohida barmoqda, barmoq tartibi nota tartibiga mos', () => {
  const chords = [[60, 62, 64, 65, 67], [62, 65, 69, 72], [57, 60, 64], [55, 59, 62, 65, 67], [72, 76, 79, 84]];
  for (const ch of chords) {
    const lh = mk();
    ch.forEach((m, i) => lh.noteOn(m, 0.6, 1 + i * 0.004));
    const fs = ch.map((m) => finger(lh, 1.2, m));
    assert.ok(fs.every(Boolean), `${ch}: hammasi barmoqda`);
    // C4 dan o'tgan akkord (57, 60, 64) ikki qo'lga bo'linadi — har qo'l ichida tekshiriladi
    for (const h of [0, 1]) {
      const mine = fs.filter((x) => x.h === h);
      assert.equal(new Set(mine.map((x) => x.f)).size, mine.length, `${ch}: barmoqlar takrorlanmasin`);
      const order = mine.map((x) => FINGER_OFFSET[h][x.f - 1]);
      for (let i = 1; i < order.length; i++) assert.ok(order[i] > order[i - 1], `${ch}: tartib ${mine.map((x) => x.f)}`);
    }
    if (ch.every((m) => m >= 60)) assert.ok(fs.every((x) => x.h === 1), `${ch}: o'ng qo'l`);
  }
});

test('jonli: ushlab turilgan nota barmog`i yangi nota kelganda o`zgarmaydi; bo`sh eng yaqin barmoq', () => {
  const lh = mk();
  lh.noteOn(60, 0.6, 1);
  const f60 = finger(lh, 1.2, 60).f;
  lh.noteOn(62, 0.6, 1.5);
  assert.equal(finger(lh, 1.7, 60).f, f60);
  const f62 = finger(lh, 1.7, 62).f;
  assert.notEqual(f62, f60);
  assert.ok(FINGER_OFFSET[1][f62 - 1] > FINGER_OFFSET[1][f60 - 1], 'yuqori nota — o`ngdagi barmoq');
});

test('jonli: qo`l faqat kerak bo`lganda suriladi, faol notalar markaziga', () => {
  const lh = mk();
  lh.noteOn(72, 0.6, 1); // C5 = o'ng qo'l dam markazi
  const c0 = lh.sample(1.2).hands[1].center;
  lh.noteOff(72, 1.3);
  lh.noteOn(74, 0.6, 1.5); // D5 — ±2 ichida
  assert.equal(lh.sample(1.7).hands[1].center, c0, 'yaqin nota — qo`l turadi');
  lh.noteOff(74, 1.8);
  lh.noteOn(88, 0.6, 2); // E6 — uzoq
  const c = lh.sample(2 + LIVE_APPROACH).hands[1].center;
  assert.ok(Math.abs(c - whiteIndex(88)) <= 2, `qo'l notaga ko'chdi: ${c}`);
});

test('jonli: qo`llar hech qachon ustma-ust chiqmaydi (tasodifiy 2000 nota), oraliq ≤ oktava', () => {
  let s = 7;
  const rnd = () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 2 ** 32);
  const lh = mk();
  const held = new Set();
  let t = 0;
  for (let i = 0; i < 2000; i++) {
    t += rnd() < 0.3 ? 0.003 : 0.02 + rnd() * 0.15;
    if (held.size && rnd() < 0.45) {
      const m = [...held][Math.floor(rnd() * held.size)];
      held.delete(m);
      lh.noteOff(m, t);
    } else {
      const m = 36 + Math.floor(rnd() * 60);
      held.add(m);
      lh.noteOn(m, rnd(), t);
    }
    const out = lh.sample(t + 0.01);
    const [L, R] = out.hands;
    assert.ok(R.center - L.center >= MIN_HAND_GAP - 0.5 - 1e-9, `#${i}: L ${L.center} R ${R.center}`);
    assert.ok(L.x < R.x);
    for (let h = 0; h < 2; h++) {
      const ws = [];
      const fs = [];
      out.hands[h].fingers.forEach((fo, f) => {
        if (fo.pressing) {
          ws.push(whiteIndex(fo.midi));
          fs.push(f);
        }
      });
      if (ws.length > 1) assert.ok(Math.max(...ws) - Math.min(...ws) <= MAX_SPAN, `#${i}: oraliq ${ws}`);
    }
    // Bir nota ikki barmoqda bosilmaydi
    const pressed = out.hands.flatMap((o) => o.fingers.filter((fo) => fo.pressing).map((fo) => fo.midi));
    assert.equal(new Set(pressed).size, pressed.length, `#${i}: takror ${pressed}`);
  }
});

test('jonli: allOff — hamma barmoq ko`tariladi', () => {
  const lh = mk();
  [48, 52, 60, 64].forEach((m, i) => lh.noteOn(m, 0.6, 1 + i * 0.002));
  lh.allOff(1.2);
  const out = lh.sample(1.2 + RELEASE_LIFT + 0.01);
  assert.ok(out.hands.every((o) => o.fingers.every((fo) => fo.weight === 0)));
});

test('jonli (BUG-5): o`ng qo`l sohasida 6–7 notali akkord — ortiqcha nota chap qo`lga o`tmaydi, qo`llar kesishmaydi', () => {
  for (const chord of [[60, 62, 64, 65, 67, 69], [60, 62, 64, 65, 67, 69, 71]]) {
    const lh = mk();
    const res = chord.map((m) => lh.noteOn(m, 0.6, 1));
    res.forEach((r, i) => assert.ok(r === null || r.hand === 1, `${chord[i]} chap qo'lga berildi`));
    const [L, R] = lh.sample(1 + LIVE_APPROACH + 0.2).hands;
    assert.ok(L.x < R.x, `kesishdi: L ${L.x} R ${R.x}`);
    assert.ok(R.center - L.center >= MIN_HAND_GAP - 0.5 - 1e-9);
  }
  // Chap qo'l ham simmetrik: ortiqcha pastki nota o'ng qo'lga o'tmaydi
  const lh = mk();
  const res = [57, 55, 53, 52, 50, 48].map((m) => lh.noteOn(m, 0.6, 1));
  res.forEach((r) => assert.ok(r === null || r.hand === 0));
  const [L, R] = lh.sample(1.3).hands;
  assert.ok(L.x < R.x);
});

test('jonli (BUG-5): o`ng qo`l 5 nota ushlab turibdi, keyin yuqoriroq 6-nota — o`ng qo`lda qoladi', () => {
  const lh = mk();
  [60, 62, 64, 65, 67].forEach((m, i) => lh.noteOn(m, 0.6, 1 + i * 0.1));
  const r = lh.noteOn(69, 0.6, 2);
  assert.ok(r === null || r.hand === 1, 'yuqori nota chap qo`lga berildi');
  const [L, R] = lh.sample(2.3).hands;
  assert.ok(L.x < R.x);
});
