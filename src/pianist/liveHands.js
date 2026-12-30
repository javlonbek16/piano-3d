// Jonli barmoqlash (FPP, foydalanuvchi chalishi): noteOn/noteOff hodisalari → HandMotion.sample() bilan bir xil
// shakldagi natija (PoseDriver.apply uchun). Kelajak noma'lum — reja yo'q, har nota kelganda qaror qilinadi.
// Soat — devor vaqti (s, performance.now()/1000; UserPlay hodisasidagi time bilan bir xil). Sof raqamlar: node testi.
//
// Qoidalar:
// - Ovoz darhol (UserPlay), barmoq LIVE_APPROACH (70 ms) da yetib boradi, qo'l ko'chishi ham shu ichida tugaydi.
// - Qo'l: C4 (SPLIT_MIDI) dan past — chap, qolgani — o'ng; qo'llar kesishadigan bo'lsa yoki qo'lda bo'sh barmoq
//   qolmasa — ikkinchi qo'l (u yetsa).
// - Qo'l faqat kerak bo'lganda suriladi: faol notalar [lo, hi] markazning ±2 oq klavishiga sig'sa qo'l turadi.
// - Barmoq: CHORD_WINDOW ichida bosilgan notalar (akkord) birga taqsimlanadi — tartib saqlanadi (o'ng qo'lda pastki
//   nota kichik raqamli barmoqda), ushlab turilgan eski notalar barmog'i o'zgarmaydi; eng yaqin bo'sh barmoq.
// - Qo'l oralig'i ≤ MAX_SPAN (oktava); oshsa eng eski ushlangan nota vizual qo'yiladi (ovoz davom etadi).
import { whiteIndex, isBlack, MIN_HAND_GAP, MAX_SPAN } from './plan.js';
import { makeXOfW, liftHeight, RELEASE_LIFT, TORSO_REACH } from './handMotion.js';

export const LIVE_APPROACH = 0.07; // barmoq tushishi (s)
export const LIVE_WRIST_SPEED = 6; // m/s — qisqa ko'chish tezroq tugaydi, uzog'i baribir ≤ LIVE_APPROACH
export const CHORD_WINDOW = 0.04; // shu oraliqdagi notalar bitta akkord
export const MIN_PRESS = 0.03; // juda qisqa bosish ham ko'rinsin: barmoq yetgach kamida 30 ms bosib turadi
export const SPLIT_MIDI = 60; // C4
// Barmoq tabiiy joyi qo'l markaziga nisbatan (oq klavish): o'ngda bosh barmoq chapda, chapda — o'ngda
export const FINGER_OFFSET = [
  [2, 1, 0, -1, -2],
  [-2, -1, 0, 1, 2],
];
const HAND_REACH = 2; // markazdan ±2 oq klavishgacha qo'l surilmaydi
const CROSS_PENALTY = 10; // barmoq tartibi nota tartibiga zid
const EDGE_BLACK_PENALTY = 0.3; // bosh/jimjiloq barmoq qora klavishda — biroz noqulay

const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
const smooth = (x) => {
  const c = clamp01(x);
  return c * c * (3 - 2 * c);
};

/** Barmoq yozuvi: bitta nota (bosish → qo'yish) */
const record = (midi, vel, on) => ({ midi, vel, on, arrive: on + LIVE_APPROACH, end: Infinity, w0: 1, h0: 0 });

export class LiveHands {
  /**
   * @param layout plan.js standardKeyLayout() shaklida (x — world, m)
   * @param opts.restCenter [chap, o'ng] boshlang'ich qo'l markazi (oq klavish indeksi); opts.chestX — torso markazi
   */
  constructor(layout, { restCenter = [whiteIndex(48), whiteIndex(72)], chestX = 0 } = {}) {
    this.layout = layout;
    this.xOfW = makeXOfW(layout);
    this.chestX = chestX;
    this.hands = [0, 1].map((h) => ({
      from: restCenter[h],
      to: restCenter[h],
      start: -Infinity,
      dur: 0,
      lift: 0,
      cur: [null, null, null, null, null], // joriy yozuv (bosilgan/qo'yilayotgan)
      prev: [null, null, null, null, null], // oldingi yozuv (qo'yilishi tugamagan bo'lishi mumkin)
    }));
    this.notes = new Map(); // midi → { h, f, rec } — ushlab turilgan (vizual) notalar
    this.out = {
      hands: [0, 1].map(() => ({
        center: 0,
        x: 0,
        lift: 0,
        depth: 0,
        fingers: [0, 1, 2, 3, 4].map(() => ({ midi: -1, height: 0, prevMidi: -1, prevHeight: 0, mix: 1, weight: 0, prio: 0, pressing: false, note: -1 })),
      })),
      torsoLean: 0,
      torsoTurn: 0,
    };
  }

  /** Qo'llarni berilgan markazlarga (oq klavish) sakrashsiz qo'yish — MIDI pozadan jonli rejimga o'tishda */
  reset(centers) {
    for (let h = 0; h < 2; h++) {
      const H = this.hands[h];
      H.from = H.to = centers[h];
      H.start = -Infinity;
      H.lift = 0;
      H.cur.fill(null);
      H.prev.fill(null);
    }
    this.notes.clear();
  }

  /** Qo'l markazi t da (oq klavish) */
  centerAt(h, t) {
    const H = this.hands[h];
    if (t >= H.start + H.dur) return H.to;
    return H.from + (H.to - H.from) * smooth((t - H.start) / H.dur);
  }

  /** Ushlab turilgan notalar (vizual) shu qo'lda: [{ midi, w, f, rec }] */
  _held(h) {
    const out = [];
    for (const [midi, n] of this.notes) if (n.h === h) out.push({ midi, w: whiteIndex(midi), f: n.f, rec: n.rec });
    return out;
  }

  /** @returns {{hand: 0|1, finger: 1..5} | null} — null: vizual tashlandi (ovoz baribir chalinadi) */
  noteOn(midi, vel, t) {
    if (midi < this.layout.lo || midi > this.layout.hi) return null;
    if (this.notes.has(midi)) this.noteOff(midi, t); // qayta urilish
    const w = whiteIndex(midi);
    const h = this._chooseHand(midi, w);
    const res = this._place(h, midi, w, vel, t);
    return res === null ? null : { hand: h, finger: res + 1 };
  }

  noteOff(midi, t) {
    const n = this.notes.get(midi);
    if (!n) return;
    this.notes.delete(midi);
    n.rec.end = Math.max(t, n.rec.arrive + MIN_PRESS);
  }

  /** Hammasi qo'yiladi (blur, rejim almashishi) */
  allOff(t) {
    for (const midi of [...this.notes.keys()]) this.noteOff(midi, t);
  }

  _chooseHand(midi, w) {
    let h = midi < SPLIT_MIDI ? 0 : 1;
    const o = 1 - h;
    const other = this._held(o);
    const mine = this._held(h);
    // Kesishmaslik: chap qo'l nota o'ng qo'l ushlagan notadan o'ngda (yoki aksincha) bo'lsa — o'sha qo'l oladi
    if (other.length) {
      const crosses = h === 0 ? w >= Math.min(...other.map((n) => n.w)) : w <= Math.max(...other.map((n) => n.w));
      if (crosses) return o;
    }
    // Bu qo'lda bo'sh barmoq yo'q yoki oktavadan uzoq — ikkinchi qo'l yetsa (va kesishmasa) o'sha
    const span = (list) => (list.length ? Math.max(w, ...list.map((n) => n.w)) - Math.min(w, ...list.map((n) => n.w)) : 0);
    if (mine.length >= 5 || span(mine) > MAX_SPAN) {
      const ok = other.length < 5 && span(other) <= MAX_SPAN;
      // Ikkinchi qo'l faqat o'z tomonidagi notani oladi (chap — pastdagini, o'ng — yuqoridagini), u bo'sh bo'lsa ham:
      // aks holda o'ng qo'ldan oshgan yuqori nota chap qo'lga tushib qo'llar kesishadi (BUG-5)
      const order = o === 0 ? w <= Math.min(...mine.map((n) => n.w)) : w >= Math.max(...mine.map((n) => n.w));
      if (ok && order) return o;
    }
    return h;
  }

  /** Barmoq holati t da: { weight, height, pressing } (yozuv bo'lmasa — 0) */
  _state(rec, t, out) {
    out.weight = 0;
    out.height = 0;
    out.pressing = false;
    if (!rec) return out;
    const H = liftHeight(rec.vel);
    if (t >= rec.end) {
      const v = (t - rec.end) / RELEASE_LIFT;
      if (v >= 1) return out;
      out.weight = rec.w0 * (1 - smooth(v));
      out.height = rec.h0 + (H - rec.h0) * smooth(v);
      return out;
    }
    if (t < rec.arrive) {
      const u = (t - rec.on) / (rec.arrive - rec.on);
      out.weight = smooth(u / 0.4);
      out.height = H * (1 - smooth(u));
      return out;
    }
    out.weight = 1;
    out.pressing = true;
    return out;
  }

  /** Yozuvni t da to'xtatish (barmoq boshqa notaga ketadi): joriy holatidan ko'tariladi */
  _cancel(rec, t) {
    if (!rec || rec.end <= t) return;
    const s = this._state(rec, t, {});
    rec.w0 = s.weight;
    rec.h0 = s.height;
    rec.end = t;
  }

  _place(h, midi, w, vel, t) {
    const H = this.hands[h];
    let held = this._held(h);
    // Akkord: yaqinda bosilganlar qayta taqsimlanadi; eskilari (fixed) barmog'ida qoladi
    const isGroup = (n) => n.rec.on >= t - CHORD_WINDOW;
    let fixed = held.filter((n) => !isGroup(n)).sort((a, b) => a.rec.on - b.rec.on);
    let group = held.filter(isGroup).concat([{ midi, w, f: -1, rec: null }]);
    const range = (list) => [Math.min(...list.map((n) => n.w)), Math.max(...list.map((n) => n.w))];
    const dropFixed = (n) => {
      this._cancelNote(n.midi, t);
      fixed = fixed.filter((x) => x !== n);
    };
    // Oraliq va barmoq soni: eng eski ushlangan notalar vizual qo'yiladi
    while (fixed.length) {
      const [lo, hi] = range(fixed.concat(group));
      if (hi - lo <= MAX_SPAN && fixed.length + group.length <= 5) break;
      dropFixed(fixed[0]);
    }
    if (group.length > 5) return null; // 6-nota akkordda — vizual tashlanadi
    {
      const [lo, hi] = range(group);
      if (hi - lo > MAX_SPAN) {
        // Akkordning o'zi oktavadan keng: yangi notaga eng uzoq nota(lar) qo'yiladi
        group = group.filter((n) => n.rec === null || Math.abs(n.w - w) <= MAX_SPAN);
        for (const n of held.filter(isGroup)) if (!group.includes(n)) this._cancelNote(n.midi, t);
      }
    }

    // Yangi qo'l markazi: hozirgi manzil, faol notalar ±HAND_REACH ga sig'adigan qilib eng kam siljish
    const all = fixed.concat(group);
    const [lo, hi] = range(all);
    const c0 = H.to;
    const c = hi - lo <= 2 * HAND_REACH ? Math.min(Math.max(c0, hi - HAND_REACH), lo + HAND_REACH) : (lo + hi) / 2;

    // Barmoqlar: bo'sh barmoqlar ichidan tartibni saqlaydigan eng arzon tanlov (C(≤5, k) ≤ 10 variant)
    const off = FINGER_OFFSET[h];
    const used = new Set(fixed.map((n) => n.f));
    const free = [0, 1, 2, 3, 4].filter((f) => !used.has(f)).sort((a, b) => off[a] - off[b]);
    group.sort((a, b) => a.w - b.w || a.midi - b.midi);
    const k = group.length;
    let best = null;
    let bestCost = Infinity;
    const pick = [];
    const visit = (i, from) => {
      if (pick.length === k) {
        let cost = 0;
        for (let j = 0; j < k; j++) {
          const f = pick[j];
          const n = group[j];
          cost += Math.abs(c + off[f] - n.w);
          if ((f === 0 || f === 4) && isBlack(n.midi)) cost += EDGE_BLACK_PENALTY;
          for (const x of fixed) if ((off[f] - off[x.f]) * (n.w - x.w) < 0) cost += CROSS_PENALTY;
        }
        if (cost < bestCost - 1e-9) {
          bestCost = cost;
          best = pick.slice();
        }
        return;
      }
      for (let q = from; q <= free.length - (k - pick.length); q++) {
        pick.push(free[q]);
        visit(i + 1, q + 1);
        pick.pop();
      }
    };
    visit(0, 0);
    if (!best) return null;

    // Qo'l ko'chishi (≤ LIVE_APPROACH): joriy joyidan yangi markazga
    if (Math.abs(c - H.to) > 1e-6) {
      const from = this.centerAt(h, t);
      const dx = Math.abs(this.xOfW(c) - this.xOfW(from));
      H.from = from;
      H.to = c;
      H.start = t;
      H.dur = Math.min(LIVE_APPROACH, Math.max(0.03, dx / LIVE_WRIST_SPEED));
      H.lift = Math.abs(c - from) > 3 ? 0.012 : 0;
    }

    // Taqsimlash: akkord notalari barmog'i o'zgarsa — eski barmoq ko'tariladi, yangisi shu paytdan tushadi
    let newFinger = -1;
    for (let j = 0; j < k; j++) {
      const n = group[j];
      const f = best[j];
      if (n.rec && n.f === f) continue;
      let rec;
      if (n.rec) {
        this._cancelNote(n.midi, t);
        rec = record(n.midi, n.rec.vel, n.rec.on);
        rec.arrive = Math.max(rec.arrive, t + LIVE_APPROACH * 0.5);
      } else rec = record(midi, vel, t);
      this._assign(h, f, rec, t);
      this.notes.set(n.midi, { h, f, rec });
      if (n.midi === midi) newFinger = f;
    }
    return newFinger >= 0 ? newFinger : null;
  }

  /** Nota vizual qo'yiladi (barmoq ko'tariladi), ovozga ta'sir yo'q */
  _cancelNote(midi, t) {
    const n = this.notes.get(midi);
    if (!n) return;
    this.notes.delete(midi);
    this._cancel(n.rec, t);
  }

  _assign(h, f, rec, t) {
    const H = this.hands[h];
    const old = H.cur[f];
    if (old) {
      // Shu barmoqdagi eski nota hali ushlangan bo'lsa — vizual qo'yiladi (barmoq yangi notaga ketadi)
      for (const [m, n] of this.notes) if (n.rec === old) this.notes.delete(m);
      this._cancel(old, t);
      H.prev[f] = old;
    }
    H.cur[f] = rec;
  }

  /** t (devor vaqti, s) dagi poza — HandMotion.sample() bilan bir xil shakl; this.out qayta yoziladi */
  sample(t) {
    const out = this.out;
    const s = {};
    const p = {};
    for (let h = 0; h < 2; h++) {
      const H = this.hands[h];
      const o = out.hands[h];
      o.center = this.centerAt(h, t);
      const u = H.dur > 0 ? (t - H.start) / H.dur : 1;
      o.lift = u >= 0 && u < 1 ? H.lift * Math.sin(Math.PI * u) : 0;
      let wBlack = 0;
      let wSum = 0;
      for (let f = 0; f < 5; f++) {
        const fo = o.fingers[f];
        const cur = H.cur[f];
        this._state(cur, t, s);
        this._state(H.prev[f], t, p);
        fo.midi = fo.note = fo.prevMidi = -1;
        fo.height = fo.prevHeight = 0;
        fo.mix = 1;
        fo.pressing = s.pressing;
        if (s.weight <= 0 && p.weight <= 0) {
          fo.weight = fo.prio = 0;
          if (cur && t >= cur.end + RELEASE_LIFT) H.cur[f] = null;
          continue;
        }
        if (s.weight > 0 || (cur && t < cur.arrive)) {
          fo.midi = fo.note = cur.midi;
          fo.height = s.height;
          const approaching = t < cur.arrive && t < cur.end;
          if (approaching && p.weight > 0) {
            fo.prevMidi = H.prev[f].midi;
            fo.prevHeight = p.height;
            const uu = (t - cur.on) / (cur.arrive - cur.on);
            fo.mix = Math.max(s.weight / (s.weight + p.weight), smooth(uu));
          }
          fo.weight = Math.max(s.weight, approaching ? p.weight : 0);
          fo.prio = s.pressing ? 1 : approaching ? Math.max(s.weight, 0.2 * p.weight) : 0.2 * s.weight;
        } else {
          // Faqat oldingi nota qo'yilmoqda
          fo.midi = fo.note = H.prev[f].midi;
          fo.height = p.height;
          fo.weight = p.weight;
          fo.prio = 0.2 * p.weight;
        }
        if (fo.midi >= 0 && fo.weight > 0) {
          wSum += fo.weight;
          if (this.layout.black[fo.midi]) wBlack += fo.weight;
        }
      }
      o.depth = wSum > 0 ? (-0.012 * wBlack) / Math.max(1, wSum) : 0;
    }
    // Qo'llar ustma-ust chiqmaydi (HandMotion bilan bir xil qoida)
    const L = out.hands[0];
    const R = out.hands[1];
    if (R.center - L.center < MIN_HAND_GAP - 0.5) {
      const mid = (L.center + R.center) / 2;
      const g = (MIN_HAND_GAP - 0.5) / 2;
      L.center = mid - g;
      R.center = mid + g;
    }
    L.x = this.xOfW(L.center);
    R.x = this.xOfW(R.center);
    const mid = (L.x + R.x) / 2 - this.chestX;
    out.torsoTurn = Math.max(-1, Math.min(1, mid / 0.35));
    const reachL = Math.max(0, this.chestX - L.x - TORSO_REACH);
    const reachR = Math.max(0, R.x - this.chestX - TORSO_REACH);
    out.torsoLean = Math.max(-1, Math.min(1, (reachR - reachL) / 0.25));
    return out;
  }
}
