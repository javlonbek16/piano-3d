// J. S. Bax — Prelyudiya C-dur, BWV 846 (Das Wohltemperierte Klavier I).
// Asar public domain (1722). Notalar qo'lda garmonik reja bo'yicha yozilgan,
// tashqi fayldan olinmagan. Ishga tushirish: node scripts/gen-bach-prelude.mjs
// Natija: src/songs/bach-prelude-c.json  (Song: notes[{midi,time,dur,vel}], pedals[{time,value}])
import { writeFileSync } from 'node:fs';

const PC = { C: 0, 'C#': 1, Db: 1, D: 2, 'D#': 3, Eb: 3, E: 4, F: 5, 'F#': 6, Gb: 6, G: 7, 'G#': 8, Ab: 8, A: 9, 'A#': 10, Bb: 10, B: 11 };
const m = (s) => {
  const [, n, o] = s.match(/^([A-G][#b]?)(-?\d)$/);
  return 12 * (Number(o) + 1) + PC[n];
};

// 1–32-taktlar: [n1, n2, n3, n4, n5] — har yarim taktda n1 n2 n3 n4 n5 n3 n4 n5
const BARS = [
  'C4 E4 G4 C5 E5', 'C4 D4 A4 D5 F5', 'B3 D4 G4 D5 F5', 'C4 E4 G4 C5 E5',
  'C4 E4 A4 E5 A5', 'C4 D4 F#4 A4 D5', 'B3 D4 G4 D5 G5', 'B3 C4 E4 G4 C5',
  'A3 C4 E4 G4 C5', 'D3 A3 D4 F#4 C5', 'G3 B3 D4 G4 B4', 'G3 Bb3 E4 G4 C#5',
  'F3 A3 D4 A4 D5', 'F3 Ab3 D4 F4 B4', 'E3 G3 C4 G4 C5', 'E3 F3 A3 C4 F4',
  'D3 F3 A3 C4 F4', 'G2 D3 G3 B3 F4', 'C3 E3 G3 C4 E4', 'C3 G3 Bb3 C4 E4',
  'F2 F3 A3 C4 E4', 'F#2 C3 A3 C4 Eb4', 'Ab2 F3 B3 C4 D4', 'G2 F3 G3 B3 D4',
  'G2 E3 G3 C4 E4', 'G2 D3 G3 C4 F4', 'G2 D3 G3 B3 F4', 'G2 Eb3 A3 C4 F#4',
  'G2 E3 G3 C4 G4', 'G2 D3 G3 C4 F4', 'G2 D3 G3 B3 F4', 'C2 C3 G3 Bb3 E4',
].map((b) => b.split(' ').map(m));

// 33–34-taktlar: bas ikki nota butun takt + o'ng qo'l 8-lik pauzadan keyin 14 ta 16-lik
const CODA = [
  { bass: ['C2', 'C3'], run: 'F3 A3 C4 F4 C4 A3 C4 A3 F3 A3 F3 D3 F3 D3' },
  { bass: ['C2', 'B2'], run: 'G4 B4 D5 F5 D5 B4 D5 B4 G4 B4 D4 F4 E4 D4' },
];
const FINAL = ['C2', 'C3', 'E4', 'G4', 'C5'];

const BPM = 66;
const S16 = 60 / BPM / 4; // 16-lik davomiyligi, s
const GAP = 0.02; // klavish qayta bosilishi ko'rinishi uchun

// Deterministik "jonli" velocity (seed'li)
let seed = 846;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 2 - 1;
const r3 = (x) => Math.round(x * 1000) / 1000;

const notes = [];
const pedals = [];
const add = (midi, time, dur, vel) =>
  notes.push({ midi, time: r3(time), dur: r3(dur - GAP), vel: r3(Math.min(1, Math.max(0.1, vel + rnd() * 0.04))) });
const pedalBar = (start) => {
  if (start > 0) pedals.push({ time: r3(start - 0.02), value: 0 });
  pedals.push({ time: r3(start + 0.06), value: 127 });
};

let t = 0;
for (const [n1, n2, n3, n4, n5] of BARS) {
  pedalBar(t);
  for (let half = 0; half < 2; half++) {
    const h = t + half * 8 * S16;
    add(n1, h, 8 * S16, 0.6);
    add(n2, h + S16, 7 * S16, 0.5);
    [n3, n4, n5, n3, n4, n5].forEach((n, i) => add(n, h + (2 + i) * S16, S16, i % 3 === 0 ? 0.52 : 0.45));
  }
  t += 16 * S16;
}
// Coda: biroz ritardando
CODA.forEach(({ bass, run }, ci) => {
  const s = S16 * (1.05 + ci * 0.07);
  pedalBar(t);
  add(m(bass[0]), t, 16 * s, 0.58);
  add(m(bass[1]), t + s, 15 * s, 0.48);
  run.split(' ').map(m).forEach((n, i) => add(n, t + (2 + i) * s, s, 0.47 - i * 0.004));
  t += 16 * s;
});
pedalBar(t);
const finalDur = 4.5;
FINAL.forEach((n, i) => add(m(n), t + i * 0.012, finalDur, 0.5));
t += finalDur;
pedals.push({ time: r3(t + 0.3), value: 0 });

notes.sort((a, b) => a.time - b.time || a.midi - b.midi);
const song = {
  title: 'J. S. Bach — Prelude in C major, BWV 846',
  bpm: BPM,
  duration: r3(t + 1.5),
  notes,
  pedals,
};
const out = new URL('../src/songs/bach-prelude-c.json', import.meta.url);
writeFileSync(out, JSON.stringify(song) + '\n');
console.log(`notes=${notes.length} pedals=${pedals.length} duration=${song.duration}s -> ${out.pathname}`);
