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

// ── Ovoz realizmi (31.12). Har bandni enabled:false bilan o'chirish mumkin. ──
// Velocity qatlamlari: har biri { baseUrl, maxVel (0..1, shu velocity'gacha), urls? (yo'q bo'lsa SAMPLE_URLS) }.
// Ro'yxat maxVel bo'yicha o'sib boradi; birinchi yuklanadigani — PRIMARY (o'rta), qolganlari fonda (lazy).
// Fayllari yo'q qatlam e'tiborsiz qoldiriladi (bitta warning). Hozir faqat bitta qatlam (Tone.js minimal to'plami).
// Ko'p qatlamli Salamander qo'yilsa (public/samples/salamander-vN/) — shu yerga qo'shiladi, masalan:
//   { baseUrl: '/samples/salamander-v4/', maxVel: 0.3 }, { baseUrl: '/samples/salamander-v8/', maxVel: 0.55 }, …
export const SAMPLE_LAYERS = [{ baseUrl: SAMPLE_BASE_URL, maxVel: 1 }];
export const SAMPLE_PRIMARY_LAYER = 0;

export const AUDIO_FX = {
  // 1) Velocity → tembr: lowpass cutoff = lerp_log(minHz, maxHz, vel^curve) · 2^((midi−60)/registerOct), gain = vel^gainCurve
  velocityTimbre: { enabled: true, minHz: 1100, maxHz: 17000, curve: 1.15, registerOct: 40, q: 0.6, gainCurve: 1.5, minGain: 0.02 },
  // 2) Zal reverbi: protsedural IR (ConvolverNode), equal-power aralashma; UI'da yoqish/o'chirish
  reverb: { enabled: true, decay: 2.2, wet: 0.18, preDelay: 0.018, damping: 0.6 },
  // 3) Demper: qo'yib yuborilganda so'nish vaqti (−60 dB) registr bo'yicha: bass bassS, yuqori trebleS;
  //    noDamperFrom (E6=88) va yuqorisida demper yo'q — tabiiy so'nish. disabled — hammasiga releaseS
  damper: { enabled: true, bassS: 1.1, trebleS: 0.22, noDamperFrom: 88, releaseS: 1, retriggerS: 0.04 },
  // 3b) Simpatik rezonans: sustain pedal bosilganda torlar rezonansi (yengil, protsedural IR)
  sympathetic: { enabled: true, gain: 0.07, decay: 2.2 },
  // 4) Stereo: pianinochi nuqtai nazaridan bass chapda, yuqori o'ngda; width 0..1
  stereo: { enabled: true, width: 0.45 },
  // 5) Humanize: velocity tekis fayllarda (oraliq < flatVelRange) ±timingMs va ±velocity/127; deterministik
  humanize: { enabled: true, timingMs: 8, velocity: 8, flatVelRange: 0.04 },
  // 6) Master: yumshoq kompressor + limiter (ko'p notali akkordda ham clipping yo'q)
  master: { enabled: true, preGainDb: -6, compThreshold: -20, compRatio: 2.5, limitThreshold: -3 },
  // Bir vaqtda ovozlar chegarasi (eng eskisi tez so'ndiriladi)
  maxVoices: 96,
};
