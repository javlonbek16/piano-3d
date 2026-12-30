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
  long: (detail) => `Kuy juda uzun${detail ? ` (${detail})` : ''}, limit 2 soat`,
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
 * midi-file parser'i (@tonejs/midi ichida) bilan bir xil o'qiydi, aks holda limitni chetlab o'tish mumkin:
 * - running status faqat kanal hodisasidan olinadi; meta (FF) va sysex (F0/F7) uni O'ZGARTIRMAYDI
 *   (avval 0 ga tushirilardi: `90 3C 40`, `FF 01 00`, keyin `00 3C 40…` — 1 nota sanalib, parse ~349k ko'rardi);
 * - VLQ uzunligi cheklanmagan (parser 4 baytda to'xtamaydi), arifmetika ham parser'nikidek (32-bit);
 * - trek oxirida velocity bayti yo'q note-on sanaladi (parser uni noteOn deb oladi) — ortiqcha sanash xavfsiz.
 * Buzilgan joyda to'xtaydi (parse o'zi xato beradi). Hamma kanal sanaladi — 10-kanal ham parse qilinadi (parse narxi).
 * Natija yuqori chegara; songFromMidi parse'dan keyin ham qayta tekshiradi.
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
    let status = 0; // oxirgi KANAL hodisasi statusi (parser: lastEventTypeByte, har trekda yangidan)
    const vlq = () => {
      let v = 0;
      while (i < end) {
        const x = b[i++];
        if (!(x & 0x80)) return v + x;
        v = (v + (x & 0x7f)) << 7;
      }
      return v;
    };
    while (i < end) {
      vlq(); // delta
      if (i >= end) break;
      const type = b[i];
      if (type === 0xff || type === 0xf0 || type === 0xf7) {
        i += type === 0xff ? 2 : 1; // FF + meta turi | F0/F7
        const len = vlq(); // `i += vlq()` emas: vlq() i ni o'zi suradi
        if (!(len >= 0)) break; // 32-bit toshib ketgan uzunlik — buzilgan trek
        i += len;
        continue; // running status saqlanadi
      }
      if (type >= 0xf0) break; // F1…FE — parser xato beradi
      if (type & 0x80) {
        status = type;
        i++;
      } else if (!status) break; // running status yo'q — buzilgan trek
      const kind = status >> 4;
      if (kind === 0x9 && (i + 1 >= end || b[i + 1] > 0)) count++;
      i += kind === 0xc || kind === 0xd ? 1 : 2;
    }
  }
  return count;
}

/** "fur_elise.mid" → "fur_elise" */
export const titleFromFileName = (name) => (name ?? '').replace(/\.midi?$/i, '') || 'MIDI fayl';
