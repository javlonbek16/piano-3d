// Umumiy sozlamalar. Sample fayllar repoda YO'Q (Javlonbek "ha"si bilan qo'yiladi):
// fayllar public/samples/salamander/ ga qo'yilgach USE_SAMPLES = true — Sampler rejimi yoqiladi.
export const USE_SAMPLES = false;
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
// Audio rejalashtirish oynasi
export const SCHEDULE_AHEAD_S = 0.25;
export const SCHEDULER_INTERVAL_MS = 25;
