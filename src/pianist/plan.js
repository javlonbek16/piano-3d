// Pianinochi rejasi — sof funksiyalar (three/audio'ga bog'liq emas, unit test qilinadi).
// Kuy yuklanganda BIR MARTA: plan(song, layout) → har nota uchun {qo'l, barmoq} + qo'l pozitsiyasi bo'laklari.
// Kadrda hech narsa hisoblanmaydi (handMotion.js faqat shu natijadan o'qiydi).
//
// Birliklar: "w" — oq klavish indeksi (A0 = 0, C8 = 51, qora klavish = ikki oq orasidagi .5).
// "u" — qo'lga yo'naltirilgan koordinata: o'ng qo'l u = w, chap qo'l u = −w; shunda ikkala qo'lda ham
// barmoq raqami u bilan o'sadi (o'ngda 1→5 yuqoriga, chapda 1→5 pastga) va narxlar bitta jadvaldan.

export const LO = 21;
export const HI = 108;
export const GROUP_WINDOW = 0.03; // ±30 ms — QO'SHIQ vaqtida (tempo guruhlashga ta'sir qilmaydi)
export const MAX_SPAN = 7; // bitta qo'l: ≤ oktava (8 oq klavish, 7 qadam) — model kafti undan kengiga yetmaydi (BUG-4)
export const MAX_NOTES = 5;
export const MIN_HAND_GAP = 4; // qo'llar markazi orasidagi eng kichik masofa (oq klavish)
export const COMFORT_SPAN = 5; // qo'l bemalol oladigan oraliq (seksta); kengrog'i — ikkinchi qo'lga berishga intiladi
export const SEG_TOLERANCE = 2; // bo'lak ichida qo'l markazi shuncha oq klavish ichida o'zgaradi (barmoq cho'zilishi)

const PC_W = [0, 0.5, 1, 1.5, 2, 3, 3.5, 4, 4.5, 5, 5.5, 6];
const BLACK_PC = [0, 1, 0, 1, 0, 0, 1, 0, 1, 0, 1, 0];

/** Oq klavish indeksi: A0 = 0, C4 = 23, C8 = 51; qora klavish — qo'shni oqlar o'rtasi */
export const whiteIndex = (midi) => Math.floor(midi / 12) * 7 + PC_W[midi % 12] - 12;
export const isBlack = (midi) => BLACK_PC[midi % 12] === 1;

// Standart klaviatura (GltfPiano va ProceduralPiano bir xil): oq qadam 23.5 mm, A0 markazi x = −0.59925.
// ProceduralPiano.KEY_DIMS/BLACK_SHIFT dan ko'chirma — bu modul three'ni import qilmasin.
const PITCH = 0.0235;
const X0 = -0.59925;
const BLACK_SHIFT = { 1: -0.0025, 3: 0.0025, 6: -0.003, 8: 0, 10: 0.003 };
export const WHITE_CONTACT = { y: 0, z: 0.15 - 0.035 }; // oq: old qirradan ~35 mm ichkarida, ustki yuza
export const BLACK_CONTACT = { y: 0.012, z: 0.0946 - 0.012 }; // qora: old qirrasidan ~12 mm ichkarida

/**
 * Klaviatura joylashuvi: har midi uchun tegish nuqtasi (world, dam holatida, m) va qora/oq.
 * Pianist.js uni haqiqiy modeldan (getKey(midi).pivot) quradi; bu — testlar va zaxira uchun standart.
 */
export function standardKeyLayout() {
  const layout = { lo: LO, hi: HI, x: new Float64Array(128), y: new Float64Array(128), z: new Float64Array(128), black: new Uint8Array(128) };
  for (let m = LO; m <= HI; m++) {
    const b = isBlack(m);
    layout.black[m] = b ? 1 : 0;
    layout.x[m] = X0 + whiteIndex(m) * PITCH + (b ? BLACK_SHIFT[m % 12] : 0);
    layout.y[m] = b ? BLACK_CONTACT.y : WHITE_CONTACT.y;
    layout.z[m] = b ? BLACK_CONTACT.z : WHITE_CONTACT.z;
  }
  return layout;
}

// ── Barmoq narxlari ─────────────────────────────────────────────────────────────
// Qulay masofa (oq klavish, |Δu|) barmoq juftlari uchun, tabiiy yo'nalishda (katta raqam → katta u)
const RANGE_LO = new Float64Array(36);
const RANGE_HI = new Float64Array(36);
[
  [1, 2, 0.5, 3.5], [1, 3, 1, 4.5], [1, 4, 2, 5.5], [1, 5, 3, 7.5],
  [2, 3, 0.5, 2], [2, 4, 1, 3], [2, 5, 2, 4.5],
  [3, 4, 0.5, 1.5], [3, 5, 1, 3],
  [4, 5, 0.5, 1.5],
].forEach(([a, b, lo, hi]) => {
  RANGE_LO[a * 6 + b] = lo;
  RANGE_HI[a * 6 + b] = hi;
});

export const COST = {
  thumbBlack: 2.5, // 1-barmoq qora klavishda
  pinkyBlack: 1, // 5-barmoq qora klavishda
  sameFinger: 2, // bitta barmoq ketma-ket boshqa klavishga
  substitute: 1, // bir klavishda barmoq almashtirish
  crossing: 1, // ruxsat etilgan kesishish (1-barmoq 3/4 ostidan yoki 3/4 1 ustidan)
  badCrossing: 8, // boshqa har qanday kesishish
  shift: 2, // pozitsiya almashtirish (qo'l sakraydi)
  held: 3, // hali bosilgan nota barmog'ini boshqa notaga olish
};

/** Qulay oraliqdan chetlanish narxi; qo'l yetmasa — pozitsiya almashtirish (katta sakrash deyarli tekis narx) */
function rangeCost(d, lo, hi) {
  if (d < lo) return (lo - d) * 1.5;
  if (d <= hi) return 0;
  const ex = d - hi;
  return ex <= 1 ? ex * 1.5 : COST.shift + 0.2 * ex;
}

/** a → b barmoq, d = u_b − u_a (qo'lga yo'naltirilgan, oq klavish) */
export function pairCost(a, b, d) {
  if (a === b) return d === 0 ? 0 : COST.sameFinger + rangeCost(Math.abs(d), 0, 0.5);
  if (d === 0) return COST.substitute;
  if (b > a) {
    if (d > 0) return rangeCost(d, RANGE_LO[a * 6 + b], RANGE_HI[a * 6 + b]);
    // orqaga, katta barmoq: faqat 3/4 bosh barmoq ustidan
    return a === 1 && (b === 3 || b === 4) ? COST.crossing + rangeCost(-d, 0.5, 2.5) : COST.badCrossing + Math.abs(d);
  }
  if (d < 0) return rangeCost(-d, RANGE_LO[b * 6 + a], RANGE_HI[b * 6 + a]);
  // oldinga, kichik barmoq: faqat bosh barmoq 3/4 ostidan (harakat yo'nalishida)
  return b === 1 && (a === 3 || a === 4) ? COST.crossing + rangeCost(d, 0.5, 2.5) : COST.badCrossing + d;
}

/**
 * Akkord barmoqlari: notalar qo'l tartibida (u o'sib boradi), birinchisiga f0.
 * Keyingisi: oldingi + oraliq (oq klavish, yaxlitlangan), qolgan notalarga joy qoladi. out[0..k) ga yoziladi.
 */
export function chordFingers(us, k, f0, out) {
  out[0] = f0;
  for (let j = 1; j < k; j++) {
    const want = out[j - 1] + Math.max(1, Math.round(us[j] - us[j - 1]));
    out[j] = Math.min(want, 5 - (k - 1 - j));
  }
  return out;
}

/** Akkord ichida: qo'l sakray olmaydi — qulay oraliqdan oshish qattiq jazolanadi */
function chordCost(a, b, d) {
  const lo = RANGE_LO[a * 6 + b];
  const hi = RANGE_HI[a * 6 + b];
  return d > hi ? (d - hi) * 3 : d < lo ? (lo - d) * 1.5 : 0;
}

const blackPenalty = (black, f) => (black ? (f === 1 ? COST.thumbBlack : f === 5 ? COST.pinkyBlack : 0) : 0);

/**
 * Bitta qo'l uchun Viterbi. ev: hodisalar (akkord/nota) — har biri uchun notalar qo'l tartibida.
 * Holat = hodisaning birinchi notasi barmog'i (1..5), O(E·25·k).
 * @returns fingers Uint8Array — evNotes tartibida
 */
function viterbi(evStart, evTime, evEnd, us, blacks, E) {
  const total = evStart[E] ?? 0;
  const fingers = new Uint8Array(total);
  if (!E) return fingers;
  const back = new Uint8Array(E * 5);
  let prev = new Float64Array(5);
  let cur = new Float64Array(5);
  const fa = new Uint8Array(5);
  const fb = new Uint8Array(5);
  const usTmp = new Float64Array(5);
  const curF = new Uint8Array(25); // joriy hodisa barmoqlari har holat uchun

  const emission = (e, f0) => {
    const s = evStart[e];
    const k = evStart[e + 1] - s;
    if (f0 > 6 - k) return Infinity;
    for (let j = 0; j < k; j++) usTmp[j] = us[s + j];
    chordFingers(usTmp, k, f0, fa);
    let c = 0;
    for (let j = 0; j < k; j++) {
      c += blackPenalty(blacks[s + j], fa[j]);
      if (j) c += chordCost(fa[j - 1], fa[j], us[s + j] - us[s + j - 1]);
    }
    return c;
  };

  for (let f = 1; f <= 5; f++) prev[f - 1] = emission(0, f);
  for (let e = 1; e < E; e++) {
    const ps = evStart[e - 1];
    const pk = evStart[e] - ps;
    const s = evStart[e];
    const k = evStart[e + 1] - s;
    // Oldingi hodisaning joriy birinchi notaga eng yaqin notasi (holatga bog'liq emas)
    let jn = 0;
    for (let j = 1; j < pk; j++) if (Math.abs(us[ps + j] - us[s]) < Math.abs(us[ps + jn] - us[s])) jn = j;
    const d = us[s] - us[ps + jn];
    const relief = evTime[e] - evTime[e - 1] >= 0.4 ? 0.4 : 1; // vaqt ko'p — qo'l bemalol ko'chadi
    const em5 = [0, 0, 0, 0, 0];
    for (let f = 1; f <= 5; f++) {
      em5[f - 1] = emission(e, f);
      if (em5[f - 1] !== Infinity) for (let j = 0; j < k; j++) curF[(f - 1) * 5 + j] = fa[j];
    }
    for (let j = 0; j < pk; j++) usTmp[j] = us[ps + j];
    for (let f = 1; f <= 5; f++) {
      const em = em5[f - 1];
      let best = Infinity;
      let arg = 0;
      if (em !== Infinity) {
        for (let p = 1; p <= 5; p++) {
          const base = prev[p - 1];
          if (base === Infinity) continue;
          chordFingers(usTmp, pk, p, fb);
          let c = base + pairCost(fb[jn], f, d) * relief;
          // Oldingi hodisaning hali bosilgan notasi barmog'i band — uni erta qo'yish narxi
          for (let j = 0; j < pk; j++) {
            if (evEnd[ps + j] <= evTime[e] + 0.01) continue;
            for (let q = 0; q < k; q++) if (curF[(f - 1) * 5 + q] === fb[j] && us[s + q] !== us[ps + j]) c += COST.held;
          }
          if (c < best) {
            best = c;
            arg = p;
          }
        }
      }
      cur[f - 1] = best + em;
      back[e * 5 + f - 1] = arg;
    }
    // Hammasi Infinity bo'lmasin (k > 5 bo'lmaydi — bo'lish bosqichida kesilgan)
    [prev, cur] = [cur, prev];
  }
  let f = 1;
  for (let p = 2; p <= 5; p++) if (prev[p - 1] < prev[f - 1]) f = p;
  for (let e = E - 1; e >= 0; e--) {
    const s = evStart[e];
    const k = evStart[e + 1] - s;
    for (let j = 0; j < k; j++) usTmp[j] = us[s + j];
    chordFingers(usTmp, k, f, fa);
    for (let j = 0; j < k; j++) fingers[s + j] = fa[j];
    if (e) f = back[e * 5 + f - 1];
  }
  return fingers;
}

// Qo'l holati bo'lish uchun: oxirgi markaz (pos) va hali bosilgan/yaqinda qo'yilgan notalar oralig'i
const RECENT = 0.25; // shu vaqt ichida qo'yilgan nota ham qo'l "band" oralig'iga kiradi

/** Qo'lning g[a..b] qismini olish narxi (ws balandlik bo'yicha) */
function handCost(st, a, b, nHeld) {
  if (st.lo <= st.hi) {
    const span = Math.max(b, st.hi) - Math.min(a, st.lo);
    if (span <= MAX_SPAN) return 0.3 * Math.max(0, st.lo - b, a - st.hi) + 0.5 * Math.max(0, span - COMFORT_SPAN);
    // Qo'l ko'chishi kerak: ushlab turgan notalar erta qo'yiladi
    return COST.shift + 0.5 * Math.abs((a + b) / 2 - (st.lo + st.hi) / 2) + 1.5 * nHeld;
  }
  return 0.5 * Math.abs((a + b) / 2 - st.pos);
}

/** Ikki qo'l orasidagi bo'lish: g[0..s) chapga, g[s..m) o'ngga (ws balandlik bo'yicha tartiblangan) */
function splitGroup(ws, m, L, R) {
  let best = Infinity;
  let bestS = 0;
  let bestValid = false;
  for (let s = 0; s <= m; s++) {
    const nl = s;
    const nr = m - s;
    const spanL = nl ? ws[s - 1] - ws[0] : 0;
    const spanR = nr ? ws[m - 1] - ws[s] : 0;
    const valid = nl <= MAX_NOTES && nr <= MAX_NOTES && spanL <= MAX_SPAN && spanR <= MAX_SPAN;
    let cL = L.pos;
    let cR = R.pos;
    let c = 0;
    if (nl) {
      cL = (ws[0] + ws[s - 1]) / 2;
      c += handCost(L, ws[0], ws[s - 1], L.held) + Math.max(0, ws[s - 1] - 25) * 0.1; // chap qo'l yuqori registrda biroz qimmat
      c += Math.max(0, spanL - COMFORT_SPAN);
    }
    if (nr) {
      cR = (ws[s] + ws[m - 1]) / 2;
      c += handCost(R, ws[s], ws[m - 1], R.held) + Math.max(0, 21 - ws[s]) * 0.1;
      c += Math.max(0, spanR - COMFORT_SPAN);
    }
    // LH.x < RH.x: bo'sh qo'l yo'ldan chetlashadi — shu masofa ham narx
    if (cR - cL < MIN_HAND_GAP) c += (MIN_HAND_GAP - (cR - cL)) * (nl && nr ? 4 : 0.5);
    if (!valid) c += 1000 + Math.max(0, nl - MAX_NOTES, nr - MAX_NOTES) * 10 + Math.max(0, spanL - MAX_SPAN, spanR - MAX_SPAN);
    if (c < best) {
      best = c;
      bestS = s;
      bestValid = valid;
    }
  }
  return { s: bestS, valid: bestValid };
}

/**
 * Song → reja. layout: standardKeyLayout() shaklida (faqat black ishlatiladi; tegish nuqtasi handMotion'da).
 * @returns {{ hand: Int8Array, finger: Uint8Array, dropped: number, hands: object[] }}
 *   hand[i]: 0 chap, 1 o'ng, −1 vizual tashlangan (ovoz baribir chalinadi); finger[i]: 1..5.
 *   hands[h]: { notes (Int32Array, vaqt bo'yicha), segStart/segEnd (Float64Array — birinchi onset / oxirgi qo'yish),
 *   segCenter (qo'l markazi, w), segCount }
 */
export function plan(song, layout = standardKeyLayout()) {
  const notes = song.notes;
  const N = notes.length;
  const hand = new Int8Array(N).fill(-1);
  const finger = new Uint8Array(N);
  let dropped = 0;

  // 1) Guruhlash (±30 ms) va qo'llarga bo'lish
  const ws = new Float64Array(64);
  let order = new Int32Array(64);
  // Dam pozasi ~C3 / C5. recent: [w, end] juftlari (halqa emas — eskilari har guruhda tozalanadi)
  const st = [0, 1].map((h) => ({ pos: whiteIndex(h ? 72 : 48), lo: Infinity, hi: -Infinity, held: 0, recent: [] }));
  // Qo'l bo'yicha hodisalar (vaqt tartibida): har hodisa = shu qo'lning bir guruhdagi notalari
  const evNotes = [[], []];
  const evBounds = [[0], [0]];
  const evTimes = [[], []];

  for (let i = 0; i < N; ) {
    const t0 = notes[i].time;
    let j = i;
    while (j < N && notes[j].time - t0 <= GROUP_WINDOW) j++;
    const m = j - i;
    if (order.length < m) order = new Int32Array(m * 2);
    for (let k = 0; k < m; k++) order[k] = i + k;
    // balandlik bo'yicha (insertion sort — guruh kichik)
    for (let a = 1; a < m; a++) {
      const v = order[a];
      let b = a - 1;
      while (b >= 0 && notes[order[b]].midi > notes[v].midi) {
        order[b + 1] = order[b];
        b--;
      }
      order[b + 1] = v;
    }
    // Bir xil klavish ikki marta (turli kanal) — vizual bitta, qolgani tashlanadi
    let mm = 0;
    for (let k = 0; k < m; k++) {
      if (mm && notes[order[mm - 1]].midi === notes[order[k]].midi) {
        dropped++;
        continue;
      }
      order[mm++] = order[k];
    }
    const wsA = mm <= ws.length ? ws : new Float64Array(mm);
    for (let k = 0; k < mm; k++) wsA[k] = whiteIndex(notes[order[k]].midi);
    for (const hs of st) {
      // Band oraliq: hali bosilgan yoki RECENT ichida qo'yilgan notalar
      hs.recent = hs.recent.filter((r) => r[1] > t0 - RECENT);
      hs.lo = Infinity;
      hs.hi = -Infinity;
      hs.held = 0;
      for (const [w, end] of hs.recent) {
        hs.lo = Math.min(hs.lo, w);
        hs.hi = Math.max(hs.hi, w);
        if (end > t0) hs.held++;
      }
    }
    const { s, valid } = splitGroup(wsA, mm, st[0], st[1]);

    for (let h = 0; h < 2; h++) {
      const from = h ? s : 0;
      const to = h ? mm : s;
      if (from === to) continue;
      // Ortiqchasi tashlanadi: chap qo'l eng past (bas), o'ng qo'l eng baland (kuy) notani saqlaydi
      const keep = [];
      if (valid) for (let k = from; k < to; k++) keep.push(order[k]);
      else if (h === 0) {
        for (let k = from; k < to; k++) if (keep.length < MAX_NOTES && wsA[k] - wsA[from] <= MAX_SPAN) keep.push(order[k]);
      } else {
        for (let k = to - 1; k >= from; k--) if (keep.length < MAX_NOTES && wsA[to - 1] - wsA[k] <= MAX_SPAN) keep.push(order[k]);
        keep.reverse();
      }
      dropped += to - from - keep.length;
      // Qo'l tartibi: o'ng — balandlik o'sishi, chap — kamayishi
      if (h === 0) keep.reverse();
      for (const n of keep) {
        hand[n] = h;
        evNotes[h].push(n);
        st[h].recent.push([whiteIndex(notes[n].midi), notes[n].time + notes[n].dur]);
      }
      evBounds[h].push(evNotes[h].length);
      evTimes[h].push(t0);
      const lo = whiteIndex(notes[keep[h ? 0 : keep.length - 1]].midi);
      const hi = whiteIndex(notes[keep[h ? keep.length - 1 : 0]].midi);
      st[h].pos = (lo + hi) / 2;
      // Ko'chgan qo'l eski notalarini qo'yadi (vizual): band oraliq faqat yangi guruh
      if (Math.max(hi, st[h].hi) - Math.min(lo, st[h].lo) > MAX_SPAN) st[h].recent = st[h].recent.slice(-keep.length);
    }
    // Bo'sh qo'l chetlashadi
    if (st[1].pos - st[0].pos < MIN_HAND_GAP) {
      if (s === 0) st[0].pos = st[1].pos - MIN_HAND_GAP;
      else if (s === mm) st[1].pos = st[0].pos + MIN_HAND_GAP;
    }
    i = j;
  }

  // 2) Har qo'l: Viterbi + pozitsiya bo'laklari
  const hands = [0, 1].map((h) => {
    const E = evTimes[h].length;
    const evStart = Int32Array.from(evBounds[h]);
    const evTime = Float64Array.from(evTimes[h]);
    const idx = Int32Array.from(evNotes[h]);
    const us = new Float64Array(idx.length);
    const ends = new Float64Array(idx.length);
    const blacks = new Uint8Array(idx.length);
    const sign = h ? 1 : -1;
    for (let k = 0; k < idx.length; k++) {
      const midi = notes[idx[k]].midi;
      us[k] = sign * whiteIndex(midi);
      ends[k] = notes[idx[k]].time + notes[idx[k]].dur;
      blacks[k] = layout.black[midi];
    }
    const fing = viterbi(evStart, evTime, ends, us, blacks, E);
    for (let k = 0; k < idx.length; k++) finger[idx[k]] = fing[k];

    // Hodisaning qo'l markazi: u_j − (f_j − 3), o'rtacha; bo'lak — markaz SEG_TOLERANCE ichida qolguncha
    const segStart = [];
    const segEnd = [];
    const segCenter = [];
    let lo = Infinity;
    let hi = -Infinity;
    let end = 0;
    let first = 0;
    const close = () => {
      segStart.push(evTime[first]);
      segEnd.push(end);
      segCenter.push((sign * (lo + hi)) / 2);
    };
    for (let e = 0; e < E; e++) {
      let c = 0;
      let eEnd = 0;
      const s0 = evStart[e];
      const k = evStart[e + 1] - s0;
      for (let j = 0; j < k; j++) {
        c += us[s0 + j] - (fing[s0 + j] - 3);
        const n = notes[idx[s0 + j]];
        eEnd = Math.max(eEnd, n.time + n.dur);
      }
      c /= k;
      if (e > 0 && (Math.max(hi, c) - Math.min(lo, c) > SEG_TOLERANCE)) {
        close();
        lo = hi = c;
        end = eEnd;
        first = e;
      } else {
        lo = Math.min(lo, c);
        hi = Math.max(hi, c);
        end = Math.max(end, eEnd);
      }
    }
    if (E) close();

    // Vaqt bo'yicha tartib (hodisa ichida qo'l tartibi — vaqt ±30 ms farq qilishi mumkin)
    const byTime = Int32Array.from(idx).sort((a, b) => notes[a].time - notes[b].time || a - b);
    return {
      notes: byTime,
      segStart: Float64Array.from(segStart),
      segEnd: Float64Array.from(segEnd),
      segCenter: Float64Array.from(segCenter),
      segCount: segStart.length,
    };
  });

  return { hand, finger, dropped, hands };
}
