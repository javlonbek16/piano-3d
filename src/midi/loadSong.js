// Song: { title, duration, notes: [{midi, time, dur, vel}], pedals: [{time, value}] } — vaqt soniyada.
import { SongError, hasMidiHeader, countNoteOns, sizeDetail } from './midiFile.js';
import { parseMidi } from './parseMidi.js';
import { SONG_MAX_SECONDS } from '../config.js';

const LO = 21;
const HI = 108;
const MIN_DUR = 0.03;
const SAME_START_S = 0.001; // bir xil balandlik shu oraliqda boshlansa — bitta nota (Player'ga zichlik bombasi yetmasin)
const fin = (x) => typeof x === 'number' && Number.isFinite(x);
// 100 soatgacha — s:dd:ss (limitga yaqin 7201 s ham "2:00:01" ko'rinsin, "2.0 soat" emas), undan ko'pi — kun
const pad2 = (n) => String(n).padStart(2, '0');
const fmtDuration = (s) => {
  if (s >= 360000) return `${Math.round(s / 86400).toLocaleString('en-US')} kun`;
  const t = Math.ceil(s); // pastga yaxlitlansa limitdan oshgan kuy "2:00:00" ko'rinardi
  return `${Math.floor(t / 3600)}:${pad2(Math.floor(t / 60) % 60)}:${pad2(t % 60)}`;
};

/**
 * Noto'g'ri qiymatlar: diapazondan tashqari nota/vaqt — tashlanadi; dur/vel — chegaralanadi.
 * Bir xil midi ±1 ms ichida boshlansa birlashtiriladi (vel — maksimal, oxiri — eng kechi): bitta klavishni
 * bir vaqtda ikki marta bosib bo'lmaydi, 100k nota delta=0 fayl esa bitta tick'da 100k noteOn berardi.
 */
const normalize = (song) => {
  let dropped = 0;
  const notes = [];
  for (const n of song.notes ?? []) {
    const midi = Math.round(n.midi);
    if (!fin(n.midi) || midi < LO || midi > HI || !fin(n.time) || n.time < 0) {
      dropped++;
      continue;
    }
    const dur = fin(n.dur) && n.dur > MIN_DUR ? n.dur : MIN_DUR;
    const vel = fin(n.vel) ? Math.min(1, Math.max(0, n.vel)) : 0.7;
    notes.push({ midi, time: n.time, dur, vel });
  }
  if (dropped) console.warn(`[song] ${dropped} ta noto'g'ri nota tashlandi`);
  notes.sort((a, b) => a.time - b.time || a.midi - b.midi);
  const last = new Map(); // midi → shu balandlikdagi oxirgi saqlangan nota
  let merged = 0;
  const uniq = [];
  for (const n of notes) {
    const k = last.get(n.midi);
    if (k && n.time - k.time <= SAME_START_S + 1e-9) {
      k.vel = Math.max(k.vel, n.vel);
      if (n.time + n.dur > k.time + k.dur) k.dur = n.time + n.dur - k.time;
      merged++;
      continue;
    }
    last.set(n.midi, n);
    uniq.push(n);
  }
  if (merged) console.warn(`[song] bir vaqtda boshlangan ${merged} ta takror nota birlashtirildi`);
  const pedals = (song.pedals ?? [])
    .filter((p) => fin(p.time) && p.time >= 0 && fin(p.value))
    .map((p) => ({ time: p.time, value: Math.min(127, Math.max(0, p.value)) }))
    .sort((a, b) => a.time - b.time);
  const end = uniq.reduce((mx, n) => Math.max(mx, n.time + n.dur), 0);
  const duration = Math.max(fin(song.duration) ? song.duration : 0, end);
  if (!(duration <= SONG_MAX_SECONDS)) throw new SongError('long', fmtDuration(duration));
  return { title: song.title ?? 'Untitled', notes: uniq, pedals, duration };
};

/**
 * MIDI fayl (ArrayBuffer) → Song. CC64 (sustain) pedals'ga o'tadi. Xato bo'lsa SongError (header | parse | notes).
 * maxNotes — drag & drop limiti (parse'dan oldin sanaladi va parse natijasida qayta tekshiriladi). Brauzerda parse Web Worker'da (katta fayl UI'ni qotirmasin — BUG-3), node testlarida shu oqimda.
 */
export async function songFromMidi(buffer, title, { maxNotes = Infinity } = {}) {
  if (!hasMidiHeader(buffer)) throw new SongError('header');
  if (Number.isFinite(maxNotes)) {
    const n = countNoteOns(buffer);
    if (n > maxNotes) throw new SongError('size', sizeDetail(buffer.byteLength, n));
  }
  let raw;
  try {
    raw = typeof Worker === 'undefined' ? await parseMidi(buffer) : await parseInWorker(buffer);
  } catch (err) {
    console.warn(`[song] MIDI o'qilmadi: ${err.message}`);
    throw new SongError('parse');
  }
  // Ikkinchi qatlam: sanagich parser'dan farq qilsa ham limitdan oshgan kuy normalize/Player'ga yetmaydi
  const parsed = raw.notes?.length ?? 0;
  if (parsed > maxNotes) throw new SongError('size', sizeDetail(buffer.byteLength, parsed));
  const song = normalize({ ...raw, title: title ?? raw.title });
  if (!song.notes.length) throw new SongError('notes');
  return song;
}

// Har parse o'z worker'ida; eskirgan natijani chaqiruvchi (main.js seq) e'tiborsiz qoldiradi.
// Bu yerda bekor qilinmaydi: fetch'lar ixtiyoriy tartibda tugaydi, "oxirgi kelgan" ≠ "oxirgi tanlangan".
function parseInWorker(buffer) {
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL('./midiWorker.js', import.meta.url), { type: 'module' });
    worker.onmessage = ({ data }) => {
      worker.terminate();
      if (data.error) reject(new Error(data.error));
      else resolve(data.song);
    };
    worker.onerror = (e) => {
      worker.terminate();
      reject(new Error(e.message || 'worker xatosi'));
    };
    worker.postMessage(buffer);
  });
}

/** Song obyekti yoki lokal URL (.json | .mid) → Song. Yo'q .mid fayl — SongError('missing') */
export async function loadSong(src, title) {
  if (typeof src !== 'string') return normalize(src);
  if (/\.midi?$/i.test(src)) {
    let buffer = null;
    try {
      const res = await fetch(src);
      if (res.ok) buffer = await res.arrayBuffer();
    } catch {
      buffer = null;
    }
    // Vite dev server yo'q faylga index.html (200) qaytaradi — MThd bo'lmasa fayl yo'q deb hisoblanadi
    if (!hasMidiHeader(buffer)) throw new SongError('missing', src);
    return songFromMidi(buffer, title);
  }
  const res = await fetch(src);
  if (!res.ok) throw new Error(`Song yuklanmadi: ${src} (${res.status})`);
  return normalize(await res.json());
}

/** t vaqtdagi CC64 qiymati (0–127) */
export function pedalValueAt(pedals, t) {
  let v = 0;
  for (const p of pedals) {
    if (p.time > t) break;
    v = p.value;
  }
  return v;
}
