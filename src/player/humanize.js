// MIDI humanize: tekis velocity'li (sekvenser/notatsiyadan eksport qilingan) fayllarga kichik tasodifiy
// vaqt (±timingMs) va velocity (±velocity/127) og'ishlari. Dinamikasi bor (ijrochi yozgan) fayllarga tegilmaydi.
// Deterministik: urug' kuy nomi va notalaridan — bir kuy har safar bir xil eshitiladi.
import { AUDIO_FX } from '../config.js';
import { mulberry32 } from '../audio/pianoModel.js';

/** Velocity oralig'i (max − min) chegaradan kichik bo'lsa — tekis (dinamikasiz) */
export function isFlatVelocity(notes, flatRange = AUDIO_FX.humanize.flatVelRange) {
  if (notes.length < 2) return false;
  let lo = Infinity;
  let hi = -Infinity;
  for (const n of notes) {
    if (n.vel < lo) lo = n.vel;
    if (n.vel > hi) hi = n.vel;
  }
  return hi - lo < flatRange;
}

function seedOf(song) {
  let h = 2166136261;
  const s = `${song.title ?? ''}|${song.notes.length}|${song.duration}`;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

/**
 * Song notalari → humanize qilingan nusxa [{midi, time, dur, vel}] (asl Song o'zgarmaydi; vizual asl vaqtda qoladi).
 * Tekis bo'lmasa yoki o'chirilgan bo'lsa — asl massiv qaytadi.
 * Bir akkord (bir vaqtda boshlangan notalar) umumiy siljish + kichik ichki yoyilish oladi: akkord "sochilib" ketmaydi.
 */
export function humanizeNotes(song, fx = AUDIO_FX.humanize) {
  const notes = song.notes;
  if (!fx.enabled || !isFlatVelocity(notes, fx.flatVelRange)) return notes;
  const rand = mulberry32(seedOf(song));
  const tj = fx.timingMs / 1000;
  const vj = fx.velocity / 127;
  const out = [];
  let groupTime = -Infinity;
  let groupShift = 0;
  for (const n of notes) {
    if (n.time - groupTime > 0.002) {
      groupTime = n.time;
      groupShift = (rand() * 2 - 1) * tj;
    }
    const spread = (rand() * 2 - 1) * tj * 0.25;
    const time = Math.max(0, n.time + groupShift + spread);
    const vel = Math.min(1, Math.max(0.05, n.vel + (rand() * 2 - 1) * vj));
    out.push({ midi: n.midi, time, dur: n.dur, vel, orig: n.time });
  }
  // Bir xil balandlikdagi ketma-ket notalar: tartib saqlanadi va oldingisining oxiri keyingisining boshidan
  // oshmaydi (aks holda kechikkan note-off yangi urilgan notani o'chirib qo'yadi)
  const byMidi = new Map();
  for (const n of out) {
    const prev = byMidi.get(n.midi);
    if (prev) {
      if (n.time <= prev.time + 0.005) n.time = Math.max(n.orig, prev.time + 0.005);
      if (prev.time + prev.dur > n.time - 0.001) prev.dur = Math.max(0.01, n.time - 0.001 - prev.time);
    }
    byMidi.set(n.midi, n);
  }
  for (const n of out) delete n.orig;
  return out;
}
