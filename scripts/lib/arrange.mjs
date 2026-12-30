// Aranjirovka generatorlari uchun umumiy yordamchilar (scripts/gen-arrangements.mjs).
// Song formati: { title, bpm, duration, notes:[{midi,time,dur,vel}], pedals:[{time,value}] } — vaqt soniyada.
import { writeFileSync } from 'node:fs';

const PC = { C: 0, 'C#': 1, Db: 1, D: 2, 'D#': 3, Eb: 3, E: 4, F: 5, 'F#': 6, Gb: 6, G: 7, 'G#': 8, Ab: 8, A: 9, 'A#': 10, Bb: 10, B: 11 };

/** 'F#5' → 78; son kelsa o'zi qaytadi */
export const m = (s) => {
  if (typeof s === 'number') return s;
  const [, n, o] = s.match(/^([A-G][#b]?)(-?\d)$/);
  return 12 * (Number(o) + 1) + PC[n];
};

export const r3 = (x) => Math.round(x * 1000) / 1000;

const VEL_MIN = 0.35;
const VEL_MAX = 0.85;

/**
 * Kuy yig'uvchi. add() nominal davomiylikdan GAP ayiradi (klavish qayta bosilishi ko'rinadi, Bax kabi);
 * velocity seed'li deterministik "jonli" tebranish bilan, 0.35–0.85 oralig'ida.
 */
export function createSong({ seed, gap = 0.02, jitter = 0.03 }) {
  let s = seed;
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647) * 2 - 1;
  const notes = [];
  const pedals = [];
  return {
    gap,
    add(midi, time, dur, vel) {
      const v = Math.min(VEL_MAX, Math.max(VEL_MIN, vel + rnd() * jitter));
      notes.push({ midi: m(midi), time: r3(time), dur: r3(dur - gap), vel: r3(v) });
    },
    /** Sustain pedal [t0, t1) oralig'ida: bosish akkorddan biroz keyin, qo'yish keyingisidan oldin */
    pedal(t0, t1) {
      pedals.push({ time: r3(t0 + 0.06), value: 127 }, { time: r3(t1 - 0.02), value: 0 });
    },
    /** Saralash va bir xil balandlik ustma-ustligini tuzatish: oldingi nota keyingisidan GAP oldin tugaydi */
    finish({ title, bpm, end, tail = 1.5 }) {
      notes.sort((a, b) => a.time - b.time || a.midi - b.midi);
      const last = new Map();
      const out = [];
      let cut = 0;
      for (const n of notes) {
        const p = last.get(n.midi);
        if (p && p.time + p.dur > n.time - gap) {
          if (p.time + p.dur > n.time - gap + 0.002) cut++; // 1–2 ms — faqat yaxlitlash, sanalmaydi
          const d = Math.floor((n.time - gap - p.time) * 1000) / 1000;
          if (d < 0.04) continue; // oldingisini qisqartirib bo'lmaydi — keyingisi tashlanadi
          p.dur = d;
        }
        last.set(n.midi, n);
        out.push(n);
      }
      if (cut) console.warn(`[${title}] ${cut} ta bir xil balandlik ustma-ustligi tuzatildi`);
      pedals.sort((a, b) => a.time - b.time);
      return { title, bpm, duration: r3(end + tail), notes: out, pedals };
    },
  };
}

/** Song → src/songs/<name>.js (default export; Vite ham, node --test ham import attributesiz o'qiydi) */
export function writeSong(song, name, generator) {
  const out = new URL(`../../src/songs/${name}.js`, import.meta.url);
  const head = `// Avtomatik yaratilgan: ${generator} — qo'lda tahrirlamang.\n`;
  writeFileSync(out, `${head}export default ${JSON.stringify(song)};\n`);
  console.log(`${name}: notes=${song.notes.length} pedals=${song.pedals.length} duration=${song.duration}s`);
}
