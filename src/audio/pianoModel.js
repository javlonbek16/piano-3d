// Pianino ovozining sof (Web Audio'siz) modeli: velocity → tembr/gain, demper, stereo, qatlam tanlash, protsedural IR'lar.
// Node testlarida ham ishlaydi (AudioContext kerak emas).
import { AUDIO_FX } from '../config.js';

const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
const LO = 21;
const HI = 108;

/** Deterministik PRNG (mulberry32): 0..1 */
export function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Reverb equal-power aralashmasi: wet 0..1 → [dry, wet] gain; o'chiq — [1, 0] */
export const reverbMix = (on, wet) => (on ? [Math.cos((wet * Math.PI) / 2), Math.sin((wet * Math.PI) / 2)] : [1, 0]);

/** Lowpass cutoff (Hz): piano — yumshoq-to'q, forte — yorqin; yuqori registr yorqinroq. */
export function cutoffHz(midi, vel, fx = AUDIO_FX.velocityTimbre) {
  const v = clamp(vel, 0, 1) ** fx.curve;
  const base = fx.minHz * (fx.maxHz / fx.minHz) ** v;
  return clamp(base * 2 ** ((midi - 60) / fx.registerOct), 200, 20000);
}

/** Velocity → gain (0..1): vel^gainCurve, juda past velocity ham eshitiladi (minGain). */
export function velocityGain(vel, fx = AUDIO_FX.velocityTimbre) {
  return Math.max(fx.minGain, clamp(vel, 0, 1) ** fx.gainCurve);
}

/** Demper so'nishi (−60 dB gacha, s): bass sekin, yuqori tez; noDamperFrom va yuqorisi — Infinity (demper yo'q). */
export function damperReleaseS(midi, fx = AUDIO_FX.damper) {
  if (!fx.enabled) return fx.releaseS;
  if (midi >= fx.noDamperFrom) return Infinity;
  const k = clamp((midi - LO) / (fx.noDamperFrom - 1 - LO), 0, 1);
  return fx.bassS * (fx.trebleS / fx.bassS) ** k; // logarifmik o'tish
}

/** Stereo pan (−1 chap … +1 o'ng): pianinochi nuqtai nazaridan bass chapda. */
export function panFor(midi, fx = AUDIO_FX.stereo) {
  if (!fx.enabled) return 0;
  return clamp(((midi - (LO + HI) / 2) / ((HI - LO) / 2)) * fx.width, -1, 1);
}

/**
 * Velocity uchun qatlam indeksi. layers — maxVel bo'yicha o'suvchi; loaded(i) — qatlam yuklanganmi.
 * Mos qatlam hali yuklanmagan bo'lsa — eng yaqin yuklangani (avval pastroq/yuqoriroq navbatma-navbat). Hech biri yo'q — -1.
 */
export function layerIndex(vel, layers, loaded = () => true) {
  let want = layers.findIndex((l) => vel <= l.maxVel);
  if (want < 0) want = layers.length - 1;
  for (let d = 0; d < layers.length; d++) {
    if (want - d >= 0 && loaded(want - d)) return want - d;
    if (want + d < layers.length && loaded(want + d)) return want + d;
  }
  return -1;
}

/** Eng yaqin sample (midi ro'yxati o'suvchi) */
export function nearestSample(midi, sampleMidis) {
  let best = sampleMidis[0];
  for (const m of sampleMidis) if (Math.abs(m - midi) < Math.abs(best - midi)) best = m;
  return best;
}

/**
 * Zal reverbi IR'i (stereo): pre-delay, bir nechta erta aks-sado, keyin eksponensial so'nuvchi shovqin.
 * damping — vaqt o'tishi bilan yuqori chastotalar tezroq so'nadi (bir qutbli lowpass koeffitsiyenti o'sadi).
 * @returns [Float32Array, Float32Array]
 */
export function reverbIR(sampleRate, { decay = 2.2, preDelay = 0.018, damping = 0.6 } = {}, seed = 1) {
  const rand = mulberry32(seed);
  const len = Math.ceil(sampleRate * (preDelay + decay));
  const pre = Math.floor(sampleRate * preDelay);
  const out = [new Float32Array(len), new Float32Array(len)];
  const early = [0.007, 0.011, 0.017, 0.023, 0.031, 0.041, 0.053];
  for (let ch = 0; ch < 2; ch++) {
    const d = out[ch];
    let lp = 0;
    for (let i = pre; i < len; i++) {
      const t = (i - pre) / sampleRate;
      const env = Math.exp((-6.9 * t) / decay);
      // lowpass koeffitsiyenti: boshida ochiq (~0.05), oxirida yopiq (damping)
      const a = 0.05 + damping * Math.min(1, t / decay);
      lp += (1 - a) * ((rand() * 2 - 1) - lp);
      const fadeIn = Math.min(1, t / 0.012); // diffuz dum yumshoq boshlansin
      d[i] = lp * env * fadeIn * 0.6;
    }
    for (const [k, e] of early.entries()) {
      const at = pre + Math.floor(sampleRate * (e + (ch ? 0.0013 * (k % 3) : 0.0009 * (k % 2))));
      if (at < len) d[at] += (rand() < 0.5 ? -1 : 1) * 0.5 * 0.8 ** k;
    }
  }
  // Energiya bo'yicha normallashtirish: wet daraja IR uzunligiga bog'liq bo'lmasin
  let sum = 0;
  for (const d of out) for (const x of d) sum += x * x;
  const g = 1 / Math.sqrt(sum / 2 || 1);
  for (const d of out) for (let i = 0; i < d.length; i++) d[i] *= g;
  return out;
}

/**
 * Simpatik rezonans IR'i (mono): har tor (A0…C8) asosiy tonining va 2–3 garmonikasining so'nuvchi sinusoidalari yig'indisi.
 * Konvolyutsiya torlarga mos chastotalarni kuchaytiradi — pedal bosilganda "ochiq torlar" g'uvullashi.
 * Rekurrent oscillator (sin hisoblanmaydi) — ~20 ms.
 */
export function resonanceIR(sampleRate, { decay = 2.2 } = {}, seed = 7) {
  const rand = mulberry32(seed);
  const len = Math.ceil(sampleRate * decay);
  const d = new Float32Array(len);
  const nyq = sampleRate / 2;
  for (let m = LO; m <= HI; m++) {
    const f0 = 440 * 2 ** ((m - 69) / 12);
    for (let h = 1; h <= 3; h++) {
      const f = f0 * h * Math.sqrt(1 + 0.0004 * h * h); // tor qattiqligi (inharmonicity) — yengil
      if (f > Math.min(nyq * 0.9, 6000)) break;
      // bass torlari uzoqroq, yuqorilari tezroq so'nadi
      const tau = (decay / 6.9) * (1.6 - (m - LO) / (HI - LO)) / h ** 0.5;
      const r = Math.exp(-1 / (sampleRate * tau));
      const w = (2 * Math.PI * f) / sampleRate;
      const c = 2 * r * Math.cos(w);
      const amp = 1 / h;
      const ph = rand() * 2 * Math.PI;
      let y1 = amp * Math.sin(ph);
      let y2 = amp * Math.sin(ph - w) / r;
      for (let i = 0; i < len; i++) {
        const y = c * y1 - r * r * y2;
        d[i] += y;
        y2 = y1;
        y1 = y;
        if (i > 64 && Math.abs(y) < 1e-5 && Math.abs(y2) < 1e-5) break;
      }
    }
  }
  let sum = 0;
  for (const x of d) sum += x * x;
  const g = 1 / Math.sqrt(sum || 1);
  for (let i = 0; i < len; i++) d[i] *= g;
  return d;
}
