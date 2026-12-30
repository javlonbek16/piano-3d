// Reaksiya qatlami — sof f(t, seed) (three/audio'ga bog'liq emas, unit test qilinadi).
// Tasodif Math.random emas: seed'li value-noise (seed = hash(song.title) ⊕ ?seed=) → seek'da ham bir xil.
// Musiqaga bog'liq hammasi qo'shiq vaqti t dan: tebranish/irg'ash, yuz, qarash, oxiridagi ta'zim.
// Nafas va ko'z qisish devor soatidan (wall, performance.now) — pauzada ham tirik ko'rinsin; ular musiqaga
// sinxron emas, shuning uchun seek/tempo'ga ta'sir qilmaydi (fraza chegarasidagi ko'z qisish — t dan).
import { lastLE } from './handMotion.js';

export const GRID_HZ = 10;
export const WINDOW = 2; // tezlik/zichlik oynasi (s)
export const BLINK_TIME = 0.12;
export const PHRASE_GAP = 0.6;
export const END_DELAY = 1; // oxirgi notadan keyin
export const LAP_TIME = 1.2;
export const BOW_AT = 1.6; // END_DELAY dan keyin ta'zim boshlanishi
export const BOW_TIME = 2.6;
export const LOOK_AHEAD = 0.3;
const MAX_GRID = 3 * 3600 * GRID_HZ; // ≤ 3 soat (108k katak, ~1.7 MB)

/** FNV-1a 32 bit */
export function hashString(s) {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** (seed, i) → [0, 1) — butun son xeshi */
export function rand01(seed, i) {
  let x = (seed ^ Math.imul(i | 0, 0x9e3779b1)) >>> 0;
  x = Math.imul(x ^ (x >>> 16), 0x85ebca6b);
  x = Math.imul(x ^ (x >>> 13), 0xc2b2ae35);
  return ((x ^ (x >>> 16)) >>> 0) / 4294967296;
}

/** Silliq value-noise [0, 1): butun nuqtalarda rand01, orasida smoothstep */
export function valueNoise(seed, x) {
  const i = Math.floor(x);
  const f = x - i;
  const s = f * f * (3 - 2 * f);
  const a = rand01(seed, i);
  return a + (rand01(seed, i + 1) - a) * s;
}

const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
const smooth = (x) => {
  const c = clamp01(x);
  return c * c * (3 - 2 * c);
};
/** Ko'z qisish shakli: 50 ms yopiladi, 70 ms ochiladi */
const blinkShape = (d) => (d < 0 || d >= BLINK_TIME ? 0 : d < 0.05 ? d / 0.05 : 1 - (d - 0.05) / 0.07);

export class Reactions {
  /**
   * @param song Song ({title, notes})
   * @param jumps HandMotion.jumps — qo'l sakrashlari (qarash uchun), ixtiyoriy
   * @param seed ?seed= qiymati (butun son)
   */
  constructor(song, jumps = null, seed = 0) {
    this.seed = (hashString(String(song.title ?? '')) ^ (seed >>> 0)) >>> 0;
    this.jumps = jumps;
    const notes = song.notes;
    const N = notes.length;
    // Onset guruhlari (30 ms) — vaqt, o'rtacha va max velocity, nota soni
    const gt = [];
    const gv = [];
    const gn = [];
    let lastEnd = -Infinity;
    for (let i = 0; i < N; ) {
      const t0 = notes[i].time;
      let j = i;
      let sum = 0;
      let mx = 0;
      while (j < N && notes[j].time - t0 <= 0.03) {
        sum += notes[j].vel;
        mx = Math.max(mx, notes[j].vel);
        lastEnd = Math.max(lastEnd, notes[j].time + notes[j].dur);
        j++;
      }
      gt.push(t0);
      gv.push(mx);
      gn.push(j - i);
      i = j;
    }
    this.lastEnd = N ? lastEnd : Infinity; // notasiz kuyda ta'zim yo'q
    const G = gt.length;

    // Energiya (o'rtacha velocity) va zichlik (onset/s) — 10 Hz to'r, ikki marta silliqlangan
    const T = N ? lastEnd + WINDOW : 0;
    // Himoya: loadSong davomiylikni ≤ 2 soat qiladi; to'g'ridan-to'g'ri berilgan Song ham to'rni portlatmasin
    const n = Math.min(Math.ceil(T * GRID_HZ), MAX_GRID) + 2;
    let energy = new Float64Array(n);
    let density = new Float64Array(n);
    let lo = 0;
    let hi = 0;
    let vsum = 0;
    for (let g = 0; g < n; g++) {
      const tau = g / GRID_HZ;
      while (hi < G && gt[hi] <= tau) vsum += gv[hi++];
      while (lo < hi && gt[lo] < tau - WINDOW) vsum -= gv[lo++];
      const cnt = hi - lo;
      energy[g] = cnt ? vsum / cnt : 0;
      density[g] = cnt / WINDOW;
    }
    for (let pass = 0; pass < 2; pass++) {
      energy = boxBlur(energy, 5);
      density = boxBlur(density, 5);
    }
    this.energyGrid = energy;
    this.densityGrid = density;

    // Beat: qo'shni onset oraliqlari medianasi, 0.4–0.8 s ga 2^k bilan keltiriladi
    const ioi = [];
    for (let g = 1; g < G; g++) if (gt[g] - gt[g - 1] > 0.05) ioi.push(gt[g] - gt[g - 1]);
    ioi.sort((a, b) => a - b);
    let beat = ioi.length ? ioi[ioi.length >> 1] : 0.5;
    while (beat < 0.4) beat *= 2;
    while (beat > 0.8) beat /= 2;
    this.beat = beat;

    // Bosh irg'ash: kuchli zarb (akkord yoki forte, mahalliy energiyadan baland), oralig'i ≥ 2 s, seed bo'yicha ~60 %
    const nods = [];
    const nodV = [];
    let lastNod = -Infinity;
    for (let g = 0; g < G; g++) {
      const strong = gv[g] >= 0.75 || (gn[g] >= 2 && gv[g] >= this.energyAt(gt[g]) + 0.1);
      if (!strong || gt[g] - lastNod < 2) continue;
      if (rand01(this.seed ^ 0x6e6f64, g) > 0.6) continue;
      nods.push(gt[g]);
      nodV.push(gv[g]);
      lastNod = gt[g];
    }
    this.nodT = Float64Array.from(nods);
    this.nodV = Float64Array.from(nodV);

    // Fraza chegarasi: tovush to'xtab, keyingi onset 0.6 s dan keyin — ko'z qisish
    const pb = [];
    let cover = -Infinity;
    for (let i = 0; i < N; i++) {
      if (i && notes[i].time - cover > PHRASE_GAP) pb.push(cover + 0.1);
      cover = Math.max(cover, notes[i].time + notes[i].dur);
    }
    this.phraseBlinks = Float64Array.from(pb);

    this.out = {
      swaySlow: { time: 0, weight: 0 },
      swayFast: { time: 0, weight: 0 },
      nod: { time: 0, weight: 0 },
      breathRate: 1, // idle_breath klipi tezligi (1 = 15/min)
      blink: 0,
      morph: { mouth_serious: 0, mouth_focused: 0, brow_down: 0, brow_up: 0, mouth_smile: 0, jaw_open: 0 },
      lookHand: 0.6, // 0 — chap qo'lga, 1 — o'ng qo'lga
      lookDesk: 0, // nota tokchasiga qarash ulushi
      lap: { time: 0, weight: 0 },
      bow: { time: 0, weight: 0 },
      ik: 1, // qo'l IK og'irligi (oxirida 0 — hands_lap klipi)
    };
  }

  _grid(arr, t) {
    const x = t * GRID_HZ;
    if (!(x > 0)) return arr[0] ?? 0;
    const i = Math.floor(x);
    if (i >= arr.length - 1) return arr[arr.length - 1] ?? 0;
    return arr[i] + (x - i) * (arr[i + 1] - arr[i]);
  }

  energyAt(t) {
    return this._grid(this.energyGrid, t);
  }

  densityAt(t) {
    return this._grid(this.densityGrid, t);
  }

  /**
   * @param t qo'shiq vaqti (s)
   * @param wall devor soati (s) — faqat ko'z qisish uchun
   * @param endT oxirgi ketma-ketlik vaqti (odatda t; kuy tugab to'xtagach Pianist devor soati bilan davom ettiradi)
   * @param playing pauzada fraza ko'z qisishi qotib qolmasin
   * @returns this.out (har chaqiruvda qayta yoziladi)
   */
  sample(t, wall, endT = t, playing = true) {
    const o = this.out;
    const seed = this.seed;
    const energy = this.energyAt(t);
    const density = this.densityAt(t);
    const act = Math.min(1, density / 1.5); // musiqa bormi

    // Oxiri: hands_lap → tabassum → bow_seated (bir marta, sof f(endT))
    const u = endT - (this.lastEnd + END_DELAY);
    const bowW = smooth((u - BOW_AT) / 0.3);
    o.lap.time = Math.min(LAP_TIME, Math.max(0, u));
    o.lap.weight = u > 0 ? smooth(u / 0.3) * (1 - bowW) : 0;
    o.bow.time = Math.min(BOW_TIME, Math.max(0, u - BOW_AT));
    o.bow.weight = bowW;
    o.ik = u > 0 ? 1 - smooth(u / 0.5) : 1;
    const endSmile = smooth((u - LAP_TIME) / 0.5);
    const live = o.ik; // oxirida musiqa reaksiyalari so'nadi

    // Tebranish: amplituda — 2 s oynadagi velocity, chastota — beat; zich/tez joyda sway_fast
    const amp = act * (0.3 + 0.7 * energy) * (0.8 + 0.4 * valueNoise(seed ^ 0x73, t * 0.1)) * live;
    const fast = clamp01((density - 3) / 5);
    o.swaySlow.weight = Math.min(1, amp * (1 - fast));
    o.swayFast.weight = Math.min(1, amp * fast * 0.7);
    o.swaySlow.time = ((t / (4 * this.beat)) % 1) * 4; // sway_slow 4 s = 4 beat
    o.swayFast.time = ((t / (2 * this.beat)) % 1) * 1; // sway_fast 1 s = 2 beat

    // Irg'ash: oxirgi nod hodisasidan 0.4 s ichida
    o.nod.weight = 0;
    o.nod.time = 0;
    const k = lastLE(this.nodT, this.nodT.length, t);
    if (k >= 0 && t - this.nodT[k] < 0.4) {
      o.nod.time = t - this.nodT[k];
      o.nod.weight = (0.6 + 0.4 * this.nodV[k]) * live;
    }

    o.breathRate = (12 + 4 * energy * act) / 15; // 12–16 / min

    // Ko'z qisish: devor soati — har 4 s katakda bitta, katak ichida [0, 2) s → oralig'i 2–6 s
    let blink = 0;
    const cell = Math.floor(wall / 4);
    for (let c = cell - 1; c <= cell; c++) blink = Math.max(blink, blinkShape(wall - (c * 4 + 2 * rand01(seed ^ 0x626c, c))));
    if (playing) {
      const j = lastLE(this.phraseBlinks, this.phraseBlinks.length, t);
      if (j >= 0) blink = Math.max(blink, blinkShape(t - this.phraseBlinks[j]));
    }
    o.blink = blink;

    // Yuz: asos serious; zich/forte → focused + brow_down; sokin lirik → yengil tabassum
    const focus = clamp01(act * (energy * 1.2 - 0.2) + clamp01((density - 4) / 6) * 0.3) * live;
    const lyric = act * (1 - energy) * (density < 3 ? 1 : 0.5) * live;
    const smile = clamp01(0.25 * lyric * (0.6 + 0.4 * valueNoise(seed ^ 0x736d, t * 0.2)) + 0.8 * endSmile);
    const m = o.morph;
    m.mouth_smile = smile;
    m.mouth_serious = 0.35 * (1 - smile) * (1 - endSmile);
    m.mouth_focused = 0.7 * focus;
    m.brow_down = 0.5 * focus;
    m.brow_up = 0.3 * lyric * smooth((valueNoise(seed ^ 0x6272, t * 0.3) - 0.6) / 0.2);
    m.jaw_open = 0.08 * focus;

    // Qarash: 300 ms ichida sakraydigan qo'lga; ba'zan nota tokchasiga
    const aL = this._anticipation(0, t);
    const aR = this._anticipation(1, t);
    const base = 0.6; // odatda kuy (o'ng qo'l) tomonga
    o.lookHand = clamp01(base + (1 - base) * aR - base * aL);
    const glance = smooth((valueNoise(seed ^ 0x6465, t * 0.15) - 0.8) / 0.1);
    o.lookDesk = glance * (1 - Math.max(aL, aR)) * live;
    return o;
  }

  /** Qo'l sakrashi oldidan qarash: [start − 300 ms, start] da ko'tariladi, arrive + 0.4 s gacha so'nadi */
  _anticipation(h, t) {
    const J = this.jumps?.[h];
    if (!J || !J.S) return 0;
    let a = 0;
    const k = lastLE(J.start, J.S, t + LOOK_AHEAD);
    for (let j = Math.max(1, k - 1); j <= k; j++) {
      if (J.dist[j] < 0.08) continue; // kichik ko'chishga qaralmaydi
      const up = smooth((t - (J.start[j] - LOOK_AHEAD)) / LOOK_AHEAD);
      const down = 1 - smooth((t - J.arrive[j]) / 0.4);
      a = Math.max(a, Math.min(up, down));
    }
    return a;
  }
}

/** Box blur, radius r (chetlarda qisqa oyna) */
function boxBlur(a, r) {
  const n = a.length;
  const out = new Float64Array(n);
  const pre = new Float64Array(n + 1);
  for (let i = 0; i < n; i++) pre[i + 1] = pre[i] + a[i];
  for (let i = 0; i < n; i++) {
    const lo = Math.max(0, i - r);
    const hi = Math.min(n, i + r + 1);
    out[i] = (pre[hi] - pre[lo]) / (hi - lo);
  }
  return out;
}
