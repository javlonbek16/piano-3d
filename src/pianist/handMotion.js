// Qo'l va barmoq harakati — sof f(t) (three/audio'ga bog'liq emas, unit test qilinadi).
// plan() natijasidan kadrda faqat binary search bilan o'qiydi; to'plangan holat yo'q → seek/pauza/tempo bepul.
// Kadrda yangi obyekt yaratilmaydi: sample() har safar bitta oldindan ajratilgan `out` ni to'ldiradi.
//
// Barmoq: [time − a, time] da tushadi (a = 120 ms pp … 60 ms ff), t = note.time da klavish yuzasida,
// time + dur gacha bosilgan (Pianist.js uchini klavish pivot'iga biriktiradi), keyin ko'tariladi.
// Qo'l: plan bo'laklari orasida bilak yoy bo'ylab ko'chadi (2–4 sm; oraliq < 60 ms — minimal).
import { MIN_HAND_GAP } from './plan.js';

export const A_PP = 0.12;
export const A_FF = 0.06;
export const A_MIN = 0.04; // real vaqtda (s): tempo 200 % da ham tushish ≥ 40 ms
export const RELEASE_LIFT = 0.1; // qo'yilgandan keyin barmoq erkin pozaga qaytishi (s)
export const PAUSE_HOVER = 0.004; // pauzada barmoq klavish ustida turadi, bosmaydi (m)
export const SHIFT_LEAD = 0.15; // pozitsiya almashtirish onset − 150 ms dan (yoki oldingi nota qo'yilganda)
export const SHIFT_MIN = 0.06; // ko'chish kamida shuncha davom etadi (teleport yo'q)
export const SETTLE = 0.02; // qo'l onset'dan shuncha oldin joyida
export const WRIST_SPEED = 4; // m/s — uzoq sakrash shundan tezroq bo'lmaydi (erta boshlanadi)
export const ARC_MIN = 0.006; // oraliq < 60 ms — minimal ko'tarilish (m)
export const TORSO_REACH = 0.3; // qo'l ko'krak markazidan shundan uzoqda — torso og'adi (m)

/** Tushish vaqti (qo'shiq vaqtida): velocity bo'yicha, tempo bilan ≥ A_MIN real vaqt */
export const approachTime = (vel, rate = 1) => Math.max(A_PP + (A_FF - A_PP) * clamp01(vel), A_MIN * rate);
/** Barmoq ko'tarilish balandligi (m): pp 8 mm … ff 20 mm */
export const liftHeight = (vel) => 0.008 + 0.012 * clamp01(vel);

function clamp01(x) {
  return x < 0 ? 0 : x > 1 ? 1 : x;
}
const smooth = (x) => {
  const c = clamp01(x);
  return c * c * (3 - 2 * c);
};

/** Oq klavish indeksi (kasr) → world x: layout'dagi oq klavishlar x bo'yicha chiziqli interpolyatsiya */
export function makeXOfW(layout) {
  const wx = [];
  for (let m = layout.lo; m <= layout.hi; m++) if (!layout.black[m]) wx.push(layout.x[m]);
  const a = Float64Array.from(wx);
  const n = a.length;
  return (w) => {
    if (w <= 0) return a[0] + w * (a[1] - a[0]);
    if (w >= n - 1) return a[n - 1] + (w - n + 1) * (a[n - 1] - a[n - 2]);
    const i = Math.floor(w);
    return a[i] + (w - i) * (a[i + 1] - a[i]);
  };
}

/** arr ichida arr[i] ≤ v bo'lgan oxirgi indeks (yo'q bo'lsa −1) */
export function lastLE(arr, n, v) {
  let lo = 0;
  let hi = n - 1;
  let ans = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (arr[mid] <= v) {
      ans = mid;
      lo = mid + 1;
    } else hi = mid - 1;
  }
  return ans;
}

// prio — bilakni o'ziga tortish ulushi (IK): bosilgan/tushayotgan barmoq to'liq, qo'yilayotgani kam
const newFinger = () => ({ midi: -1, height: 0, prevMidi: -1, prevHeight: 0, mix: 1, weight: 0, prio: 0, pressing: false, note: -1 });

export class HandMotion {
  /**
   * @param song Song ({notes})
   * @param plan plan(song, layout) natijasi
   * @param layout klaviatura (plan.js standardKeyLayout shakli; x — world, m)
   * @param opts.restCenter [chap, o'ng] — notasi yo'q qo'l markazi (w); opts.chestX — torso markazi (world x)
   */
  constructor(song, plan, layout, { restCenter = [16, 30], chestX = -0.0587 } = {}) {
    this.notes = song.notes;
    this.layout = layout;
    this.chestX = chestX;
    this.restCenter = restCenter;
    this.xOfW = makeXOfW(layout);

    this.hands = [0, 1].map((h) => this._buildHand(plan.hands[h], plan, h));
    this.out = {
      hands: [0, 1].map(() => ({ center: 0, x: 0, lift: 0, depth: 0, fingers: [0, 1, 2, 3, 4].map(newFinger) })),
      torsoLean: 0, // −1 … 1: −X (bas) yoki +X (diskant) tomonga og'ish ulushi
      torsoTurn: 0, // −1 … 1: qo'llar o'rtasiga burilish ulushi
    };
  }

  _buildHand(hp, plan, h) {
    const notes = this.notes;
    const S = hp.segCount;
    // Bo'laklar orasidagi ko'chish: [start, arrive], markaz from → to, yoy balandligi
    const start = new Float64Array(S);
    const arrive = new Float64Array(S);
    const lift = new Float64Array(S);
    const dist = new Float64Array(S);
    for (let s = 0; s < S; s++) {
      if (s === 0) {
        start[s] = arrive[s] = -Infinity;
        continue;
      }
      const onset = hp.segStart[s];
      const prevEnd = hp.segEnd[s - 1];
      const d = Math.abs(this.xOfW(hp.segCenter[s]) - this.xOfW(hp.segCenter[s - 1]));
      const need = Math.max(SHIFT_MIN, d / WRIST_SPEED);
      let a = onset - SETTLE;
      let b = Math.min(Math.max(prevEnd, onset - SHIFT_LEAD), a - need);
      b = Math.max(b, arrive[s - 1]); // oldingi ko'chish tugamasdan boshlanmaydi
      if (a - b < 0.01) a = b + 0.01;
      start[s] = b;
      arrive[s] = a;
      dist[s] = d;
      lift[s] = onset - prevEnd < SHIFT_MIN ? ARC_MIN : 0.02 + 0.02 * Math.min(1, d / 0.3);
    }

    // Barmoq bo'yicha notalar (vaqt tartibida); qo'l uzoq ko'chsa ushlab turilgan nota vizual erta qo'yiladi
    const per = [[], [], [], [], []];
    for (const i of hp.notes) per[plan.finger[i] - 1].push(i);
    const fingers = per.map((list) => {
      const n = list.length;
      const f = { n, idx: Int32Array.from(list), time: new Float64Array(n), end: new Float64Array(n), vel: new Float64Array(n), midi: new Uint8Array(n) };
      for (let k = 0; k < n; k++) {
        const note = notes[list[k]];
        f.time[k] = note.time;
        f.vel[k] = note.vel;
        f.midi[k] = note.midi;
        let end = note.time + note.dur;
        // Shu nota bo'lagidan keyingi ko'chishlar: markaz 2 oq klavishdan ko'p siljisa — barmoq qo'yib yuboradi
        const s0 = lastLE(hp.segStart, S, note.time);
        for (let s = s0 + 1; s < S && start[s] < end; s++) {
          if (Math.abs(hp.segCenter[s] - hp.segCenter[Math.max(0, s0)]) > 2) {
            end = Math.max(note.time + 0.03, start[s] + 0.02);
            break;
          }
        }
        f.end[k] = end;
      }
      return f;
    });
    return { S, start, arrive, lift, dist, center: hp.segCenter, fingers };
  }

  /** Sakrashlar (reactions.js qarash uchun): har qo'l {start, arrive, dist, S} */
  get jumps() {
    return this.hands.map(({ start, arrive, dist, S }) => ({ start, arrive, dist, S }));
  }

  /**
   * t vaqtdagi poza (qo'shiq vaqti, s). fromTime dan oldingi notalar bosilmaydi (keyMotion qoidasi);
   * playing = false — poza t da qotadi, lekin barmoq klavishni bosmaydi. rate — faqat a ≥ 40 ms clamp uchun.
   * @returns this.out (har chaqiruvda qayta yoziladi)
   */
  sample(t, fromTime = -Infinity, playing = true, rate = 1) {
    const out = this.out;
    for (let h = 0; h < 2; h++) {
      const H = this.hands[h];
      const o = out.hands[h];
      // Qo'l markazi: bo'lak yoki ikki bo'lak orasidagi yoy
      let center = this.restCenter[h];
      let lift = 0;
      if (H.S) {
        const s = Math.max(0, lastLE(H.start, H.S, t));
        center = H.center[s];
        if (s > 0 && t < H.arrive[s]) {
          const u = (t - H.start[s]) / (H.arrive[s] - H.start[s]);
          center = H.center[s - 1] + (H.center[s] - H.center[s - 1]) * smooth(u);
          lift = H.lift[s] * Math.sin(Math.PI * clamp01(u));
        }
      }
      o.center = center;
      o.lift = lift;
      let wBlack = 0;
      let wSum = 0;
      for (let f = 0; f < 5; f++) {
        const fo = o.fingers[f];
        this._finger(H.fingers[f], t, fromTime, playing, rate, fo);
        if (fo.weight > 0 && fo.midi >= 0) {
          wSum += fo.weight;
          if (this.layout.black[fo.midi]) wBlack += fo.weight;
        }
      }
      // Qora klavish chalinayotganda qo'l biroz ichkariga (−Z) kiradi
      o.depth = wSum > 0 ? (-0.012 * wBlack) / Math.max(1, wSum) : 0;
    }
    // LH.x < RH.x: markazlar MIN_HAND_GAP dan yaqinlashsa — ikkalasi teng chetlashadi (uzluksiz)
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
    // Torso: qo'llar o'rtasiga burilish va chetki oktavaga og'ish (Pianist ±10° ga aylantiradi)
    const mid = (L.x + R.x) / 2 - this.chestX;
    out.torsoTurn = Math.max(-1, Math.min(1, mid / 0.35));
    const reachL = Math.max(0, this.chestX - L.x - TORSO_REACH);
    const reachR = Math.max(0, R.x - this.chestX - TORSO_REACH);
    out.torsoLean = Math.max(-1, Math.min(1, (reachR - reachL) / 0.25));
    return out;
  }

  /** Bitta barmoq holati (fo ga yoziladi) */
  _finger(F, t, fromTime, playing, rate, fo) {
    fo.midi = fo.prevMidi = fo.note = -1;
    fo.height = fo.prevHeight = 0;
    fo.mix = 1;
    fo.weight = 0;
    fo.prio = 0;
    fo.pressing = false;
    if (!F.n) return;
    // Tushishi boshlangan oxirgi nota (a ≤ A_PP, shuning uchun t + A_PP gacha qidiriladi)
    let k = lastLE(F.time, F.n, t + A_PP);
    while (k >= 0 && t < F.time[k] - this._a(F, k, rate)) k--;
    if (k < 0) return;
    // Oldingi nota (shu barmoq) qo'yilishi tugamagan bo'lsa — undan uzluksiz o'tiladi
    const prevW = k > 0 ? this._release(F, k - 1, t, fromTime, rate) : 0;
    if (prevW > 0) {
      fo.prevMidi = F.midi[k - 1];
      fo.prevHeight = this._relH;
    }
    if (F.time[k] < fromTime) {
      // Pauza/seek'dan oldingi nota bosilmaydi; faqat oldingisining qo'yilishi qoladi
      fo.weight = prevW;
      fo.prio = 0.2 * prevW;
      fo.midi = fo.prevMidi;
      fo.height = fo.prevHeight;
      fo.prevMidi = -1;
      return this._pause(fo, playing);
    }
    const time = F.time[k];
    const a = this._a(F, k, rate);
    const H = liftHeight(F.vel[k]);
    const end = this._visEnd(F, k, rate);
    fo.midi = F.midi[k];
    fo.note = F.idx[k];
    if (t < time) {
      const u = (t - (time - a)) / a;
      const wCur = smooth(u / 0.4);
      fo.height = H * (1 - smooth(u));
      fo.weight = Math.max(wCur, prevW);
      fo.prio = Math.max(wCur, 0.2 * prevW);
      fo.mix = prevW > 0 ? Math.max(wCur / (wCur + prevW), smooth(u)) : 1;
    } else if (t < end) {
      fo.weight = 1;
      fo.prio = 1;
      fo.pressing = true;
      fo.prevMidi = -1;
    } else {
      const w = this._release(F, k, t, fromTime, rate);
      fo.weight = w;
      fo.prio = 0.2 * w;
      fo.height = this._relH;
      fo.prevMidi = -1;
      if (w === 0) fo.midi = fo.note = -1;
    }
    return this._pause(fo, playing);
  }

  _pause(fo, playing) {
    if (!playing) {
      fo.pressing = false;
      fo.height = Math.max(fo.height, PAUSE_HOVER);
      fo.prevHeight = Math.max(fo.prevHeight, PAUSE_HOVER);
    }
  }

  _a(F, k, rate) {
    const a = approachTime(F.vel[k], rate);
    // Shu barmoq oldingi notasi juda yaqin — tushish qisqaradi (lekin ≥ A_MIN real vaqt)
    return k > 0 ? Math.max(A_MIN * rate, Math.min(a, (F.time[k] - F.time[k - 1]) * 0.5)) : a;
  }

  /** Vizual qo'yish: nota oxiri yoki shu barmoq keyingi notasi tushishi boshlanishi (qaysi oldin) */
  _visEnd(F, k, rate) {
    let end = F.end[k];
    if (k + 1 < F.n) end = Math.min(end, F.time[k + 1] - this._a(F, k + 1, rate));
    return Math.max(end, F.time[k] + 0.001);
  }

  /** k-nota qo'yilgandan keyingi og'irlik (1 → 0, RELEASE_LIFT ichida); balandlik this._relH ga */
  _release(F, k, t, fromTime, rate) {
    this._relH = 0;
    if (F.time[k] < fromTime) return 0;
    const end = this._visEnd(F, k, rate);
    if (t < end) {
      // Hali bosilgan (keyingi nota tushishi boshlangan payt) — to'liq og'irlik
      return t >= F.time[k] ? 1 : 0;
    }
    const v = (t - end) / RELEASE_LIFT;
    if (v >= 1) return 0;
    this._relH = liftHeight(F.vel[k]) * smooth(v);
    return 1 - smooth(v);
  }
}
