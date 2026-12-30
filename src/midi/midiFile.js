// MIDI faylni tekshirish — sof funksiyalar (brauzer/three/audio'ga bog'liq emas, unit test qilinadi).
import { MIDI_MAX_BYTES, MIDI_MAX_NOTES } from '../config.js';

export const MAX_MIDI_BYTES = MIDI_MAX_BYTES;
export const MAX_MIDI_NOTES = MIDI_MAX_NOTES;
const MB = 1024 * 1024;
const fmtMB = (bytes) => `${(bytes / MB).toFixed(1)} MB`;
const fmtCount = (n) => n.toLocaleString('ru-RU').replace(/\s/g, ' '); // 131 000
const LIMIT = `limit ${MAX_MIDI_BYTES / MB} MB / ${MAX_MIDI_NOTES / 1000}k nota`;

/** "Fayl juda katta" tafsiloti: (1.2 MB) yoki (1.2 MB / 131 000 nota) */
export const sizeDetail = (bytes, notes) => (notes == null ? fmtMB(bytes) : `${fmtMB(bytes)} / ${fmtCount(notes)} nota`);

/** Rad etish sabablari → foydalanuvchiga ko'rinadigan xabar */
export const MESSAGES = {
  nofile: 'Fayl topilmadi — .mid yoki .midi faylni tashlang',
  ext: 'Faqat .mid yoki .midi fayl qabul qilinadi',
  size: (detail) => (detail ? `Fayl juda katta (${detail}), ${LIMIT}` : `Fayl juda katta, ${LIMIT}`),
  header: 'Fayl buzilgan: MIDI sarlavhasi (MThd) topilmadi',
  parse: "Fayl buzilgan: MIDI'ni o'qib bo'lmadi",
  notes: "MIDI'da chalinadigan nota yo'q",
  missing: "Kuy fayli yo'q",
  unknown: "Bunday kuy yo'q",
};

/** Kutilgan (foydalanuvchi faylidan kelgan) xato: reason — MESSAGES kaliti */
export class SongError extends Error {
  constructor(reason, detail) {
    const m = MESSAGES[reason];
    super(typeof m === 'function' ? m(detail) : detail ? `${m}: ${detail}` : m);
    this.name = 'SongError';
    this.reason = reason;
  }
}

/** Fayl nomi va hajmi bo'yicha tekshiruv (o'qishdan oldin). null — yaroqli, aks holda sabab kaliti */
export function checkMidiFile(file) {
  if (!file) return 'nofile';
  if (!/\.midi?$/i.test(file.name ?? '')) return 'ext';
  if (!(file.size <= MAX_MIDI_BYTES)) return 'size';
  return null;
}

/** Birinchi 4 bayt "MThd"mi (Vite yo'q faylga index.html qaytaradi — shu bilan ajratiladi) */
export function hasMidiHeader(buffer) {
  if (!buffer) return false;
  const b = ArrayBuffer.isView(buffer)
    ? new Uint8Array(buffer.buffer, buffer.byteOffset, buffer.byteLength)
    : new Uint8Array(buffer);
  return b.length >= 4 && b[0] === 0x4d && b[1] === 0x54 && b[2] === 0x68 && b[3] === 0x64;
}

/**
 * Note-on (velocity > 0) hodisalarini sanash — parse'dan oldin, chiziqli va tez (2 MB ≈ ms).
 * Buzilgan joyda to'xtaydi (parse o'zi xato beradi). Hamma kanal sanaladi — 10-kanal ham parse qilinadi (parse narxi).
 */
export function countNoteOns(buffer) {
  const b = ArrayBuffer.isView(buffer) ? new Uint8Array(buffer.buffer, buffer.byteOffset, buffer.byteLength) : new Uint8Array(buffer);
  const u32 = (i) => ((b[i] << 24) | (b[i + 1] << 16) | (b[i + 2] << 8) | b[i + 3]) >>> 0;
  let count = 0;
  let pos = 0;
  while (pos + 8 <= b.length) {
    const isTrack = b[pos] === 0x4d && b[pos + 1] === 0x54 && b[pos + 2] === 0x72 && b[pos + 3] === 0x6b; // MTrk
    const end = Math.min(b.length, pos + 8 + u32(pos + 4));
    let i = pos + 8;
    pos = end;
    if (!isTrack) continue;
    let status = 0;
    const vlq = () => {
      let v = 0;
      for (let k = 0; k < 4 && i < end; k++) {
        const x = b[i++];
        v = (v << 7) | (x & 0x7f);
        if (!(x & 0x80)) break;
      }
      return v;
    };
    while (i < end) {
      vlq(); // delta
      if (i >= end) break;
      if (b[i] & 0x80) status = b[i++];
      if (status === 0xff) {
        i++; // meta turi
        const len = vlq(); // `i += vlq()` emas: vlq() i ni o'zi suradi
        i += len;
        status = 0;
      } else if (status === 0xf0 || status === 0xf7) {
        const len = vlq();
        i += len;
        status = 0;
      } else if (status >= 0x80) {
        const type = status >> 4;
        if (type === 0x9 && b[i + 1] > 0) count++;
        i += type === 0xc || type === 0xd ? 1 : 2;
      } else break; // running status yo'q — buzilgan trek
    }
  }
  return count;
}

/** "fur_elise.mid" → "fur_elise" */
export const titleFromFileName = (name) => (name ?? '').replace(/\.midi?$/i, '') || 'MIDI fayl';
