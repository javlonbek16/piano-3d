// Umumiy sozlamalar. Sample fayllar repoda YO'Q (Javlonbek "ha"si bilan qo'yiladi):
// fayllar public/samples/salamander/ ga qo'yilgach USE_SAMPLES = true — Sampler rejimi yoqiladi.
export const USE_SAMPLES = true;
export const SAMPLE_BASE_URL = '/samples/salamander/';
// Salamander nomlash: har kichik tertsiya (A, C, D#, F#), A0…C8
export const SAMPLE_URLS = (() => {
  const urls = { A0: 'A0.mp3', C8: 'C8.mp3' };
  for (let o = 1; o <= 7; o++) {
    for (const [note, file] of [['C', 'C'], ['D#', 'Ds'], ['F#', 'Fs'], ['A', 'A']]) {
      urls[`${note}${o}`] = `${file}${o}.mp3`;
    }
  }
  return urls;
})();

// Vizual kechikish tuzatish (ms): klavish ovozdan oldin/keyin ko'rinsa sozlanadi
export const VISUAL_OFFSET_MS = 0;
// Audio rejalashtirish oynasi (BUG-1, docs/decisions.md 30.12): boshlang'ich/minimal oyna SCHEDULE_AHEAD_S,
// tick'lar orasidagi uzilish (sekin kadr, band main thread) oshsa oyna 1.5·uzilish + 50 ms gacha darhol kengayadi,
// SCHEDULE_AHEAD_MAX_S dan oshmaydi; uzilishlar yo'qolsa sekin (SCHEDULE_AHEAD_DECAY s / s) qaytadi.
// Kengroq oyna = tempo o'zgarishi shuncha kech kuchga kiradi; pauza/seek gate bilan darhol jim bo'ladi.
export const SCHEDULE_AHEAD_S = 0.25;
export const SCHEDULE_AHEAD_MAX_S = 1.0;
export const SCHEDULE_AHEAD_DECAY = 0.02;
// Taymer Web Worker'da (fon tab'da setInterval 1 s gacha sekinlashadi); Worker yo'q muhitda — setInterval
export const SCHEDULER_INTERVAL_MS = 25;
// Bitta tick'da ko'pi bilan shuncha noteOn (zich fayl tab'ni qotirmasin); qolgani keyingi tick'ga o'tadi.
// 128 × 40 tick/s ≈ 5000 nota/s — oddiy kuyda (akkord ≤ 10, oynada ≤ ~100 nota) hech qachon tegmaydi.
export const SCHEDULER_MAX_NOTE_ONS = 128;

// Drag & drop MIDI limiti (team-lead qarori 30.12, qaytarish mumkin): oshsa parse qilinmaydi (BUG-3)
export const MIDI_MAX_BYTES = 2 * 1024 * 1024;
export const MIDI_MAX_NOTES = 100_000;
// Kuy davomiyligi chegarasi (review 30.12): buzilgan/maxsus MIDI (PPQ=1, tempo 0xFFFFFF) milliardlab soniya bersa
// reaksiya to'ri (10 Hz) cheksiz xotira oladi — oshsa SongError('long'), joriy kuy saqlanadi
export const SONG_MAX_SECONDS = 2 * 3600;
