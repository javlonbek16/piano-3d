// MIDI faylni tekshirish — sof funksiyalar (brauzer/three/audio'ga bog'liq emas, unit test qilinadi).

export const MAX_MIDI_BYTES = 5 * 1024 * 1024;

/** Rad etish sabablari → foydalanuvchiga ko'rinadigan xabar */
export const MESSAGES = {
  nofile: 'Fayl topilmadi — .mid yoki .midi faylni tashlang',
  ext: 'Faqat .mid yoki .midi fayl qabul qilinadi',
  size: 'Fayl juda katta: 5 MB dan oshmasligi kerak',
  header: 'Fayl buzilgan: MIDI sarlavhasi (MThd) topilmadi',
  parse: "Fayl buzilgan: MIDI'ni o'qib bo'lmadi",
  notes: "MIDI'da chalinadigan nota yo'q",
  missing: "Kuy fayli yo'q",
  unknown: "Bunday kuy yo'q",
};

/** Kutilgan (foydalanuvchi faylidan kelgan) xato: reason — MESSAGES kaliti */
export class SongError extends Error {
  constructor(reason, detail) {
    super(detail ? `${MESSAGES[reason]}: ${detail}` : MESSAGES[reason]);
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

/** "fur_elise.mid" → "fur_elise" */
export const titleFromFileName = (name) => (name ?? '').replace(/\.midi?$/i, '') || 'MIDI fayl';
