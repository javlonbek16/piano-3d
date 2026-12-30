// Kutubxonadagi 4 kuyning o'z soddalashtirilgan pianino aranjirovkamiz (TZ F3).
// Kompozitsiyalar public domain: Pachelbel (k. 1700), Rimskiy-Korsakov (1900), Offenbax (1858), Chaykovskiy (1876).
// Notalar xotiradan, garmonik reja bo'yicha qo'lda yozilgan — tashqi MIDI/partitura ishlatilmagan.
// Ishga tushirish: npm run gen:songs
// Natija: src/songs/{canon,bumblebee,cancan,swan-lake}.js (default export — Song obyekti)
import { m, createSong, writeSong } from './lib/arrange.mjs';

const GEN = 'scripts/gen-arrangements.mjs';
const seq = (str) => str.split(' ').map(m);

// --- Pachelbel — Kanon D-dur -----------------------------------------------------------------
// Bas: D A Bm F#m G D G A (8 nota = 1 sikl). Har bas notasi — bitta "zarb" U (yarim nota sifatida yozilgan).
function canon() {
  const BPM = 66;
  const U = 60 / BPM;
  const S = createSong({ seed: 1680 });
  const BASS = seq('D3 A2 B2 F#2 G2 D2 G2 A2');
  const THIRD = [4, 4, 3, 3, 4, 4, 4, 4]; // akkord turi: major 4, minor 3
  const LINE_A = seq('F#5 E5 D5 C#5 B4 A4 B4 C#5'); // 1-skripka
  const LINE_B = seq('D5 C#5 B4 A4 G4 F#4 G4 E4'); // 2-ovoz (A bilan tersiya/seksta)
  const EIGHTHS = seq('D5 F#5 A5 G5 F#5 D5 F#5 E5 D5 B4 D5 A4 G4 B4 A4 G4');
  const SIXTEENTHS = seq(
    'D6 C#6 D6 D5 C#5 A4 E5 F#5 D5 D6 C#6 B5 C#6 F#6 A6 B6 G6 F#6 E6 G6 F#6 E6 D6 C#6 B5 A5 G5 F#5 E5 G5 F#5 E5',
  );

  // Sikl turlari: har biri (beat, t, u) uchun o'ng qo'l notalari
  const sections = [
    { rh: () => {} }, // kirish: faqat bas
    { rh: (b, t, u) => S.add(LINE_A[b], t, u, 0.55) },
    { rh: (b, t, u) => (S.add(LINE_A[b], t, u, 0.58), S.add(LINE_B[b], t, u, 0.5)) },
    { rh: (b, t, u) => [0, 1].forEach((k) => S.add(EIGHTHS[b * 2 + k], t + (k * u) / 2, u / 2, k ? 0.56 : 0.62)) },
    {
      rh: (b, t, u) => {
        [0, 1].forEach((k) => S.add(EIGHTHS[b * 2 + k] + 12, t + (k * u) / 2, u / 2, k ? 0.6 : 0.66));
        S.add(LINE_A[b], t, u, 0.5);
      },
    },
    { rh: (b, t, u) => [0, 1, 2, 3].forEach((k) => S.add(SIXTEENTHS[b * 4 + k], t + (k * u) / 4, u / 4, k ? 0.58 : 0.66)) },
    { rh: (b, t, u) => [0, 1, 2, 3].forEach((k) => S.add(SIXTEENTHS[b * 4 + k], t + (k * u) / 4, u / 4, k ? 0.62 : 0.7)) },
    { rh: (b, t, u) => (S.add(LINE_A[b], t, u, 0.6), S.add(LINE_B[b], t, u, 0.52)), rit: true },
  ];

  let t = 0;
  for (const sec of sections) {
    for (let b = 0; b < 8; b++) {
      const u = sec.rit ? U * (1 + 0.035 * b) : U;
      const root = BASS[b];
      S.pedal(t, t + u);
      S.add(root, t, u, 0.56);
      S.add(root + 7, t + u / 2, u / 2, 0.42);
      S.add(root + 12 + THIRD[b], t + u / 2, u / 2, 0.42);
      sec.rh(b, t, u);
      t += u;
    }
  }
  const fin = 4.5;
  S.pedal(t, t + fin + 0.3);
  seq('D2 A2 D3 F#4 A4 D5 F#5').forEach((n, i) => S.add(n, t + i * 0.012, fin, 0.55));
  return S.finish({ title: 'Pachelbel — Canon in D (arr.)', bpm: BPM, end: t + fin });
}

// --- Rimskiy-Korsakov — Arining parvozi (la minor) --------------------------------------------
// 2/4, o'ng qo'lda uzluksiz 16-liklar; chap qo'lda staccato bas + akkord.
function bumblebee() {
  const BPM = 152;
  const S16 = 60 / BPM / 4;
  const S = createSong({ seed: 1900 });
  const HARM = {
    Am: { bass: 'A2', fifth: 'E2', chord: 'E3 A3 C4' },
    Dm: { bass: 'D2', fifth: 'A2', chord: 'D3 F3 A3' },
    E7: { bass: 'E2', fifth: 'B2', chord: 'G#3 B3 D4' },
  };
  // Mavzu: tushuvchi xromatik 4 nota + sakrash (a1) / qaytish (a2), ildizga nisbatan yarim tonlarda
  const A1 = [0, -1, -2, -3, -4, 1, 0, -1];
  const A2 = [0, -1, -2, -3, -4, -3, -2, -1];
  const theme = (root, shape, h) => ({ rh: shape.map((d) => m(root) + d), h });
  const DESCENT = [
    { rh: seq('E6 D#6 D6 C#6 D6 C#6 C6 B5'), h: 'Am' },
    { rh: seq('C6 B5 A#5 A5 G#5 G5 F#5 F5'), h: 'Am' },
    { rh: seq('E5 D#5 D5 C#5 D5 C#5 C5 B4'), h: 'E7' },
    { rh: seq('C5 B4 A#4 A4 G#4 G4 F#4 F4'), h: 'E7' },
    { rh: seq('E4 F4 E4 D#4 E4 F4 E4 D#4'), h: 'E7' },
    { rh: seq('E4 F4 E4 D#4 E4 F4 E4 D#4'), h: 'E7' },
  ];
  const statement = (oct) => {
    const o = (n) => n.replace(/\d$/, (d) => String(Number(d) + oct));
    const pair = (root, h) => [theme(o(root), A1, h), theme(o(root), A2, h)];
    return [
      ...pair('A4', 'Am'), ...pair('A4', 'Am'),
      ...pair('D5', 'Dm'), ...pair('D5', 'Dm'),
      ...pair('A4', 'Am'), ...pair('E5', 'E7'), ...pair('A4', 'Am'),
    ].map((b) => ({ ...b, vel: oct ? 0.66 : 0.6 }));
  };
  const BRIDGE = [
    { rh: seq('A4 A#4 B4 C5 C#5 D5 D#5 E5'), h: 'Am' },
    { rh: seq('F5 F#5 G5 G#5 A5 G#5 G5 G#5'), h: 'E7' },
  ];
  const bars = [...DESCENT, ...statement(0), ...BRIDGE, ...statement(1), ...DESCENT];

  let t = 0;
  for (const { rh, h, vel = 0.6 } of bars) {
    rh.forEach((n, i) => S.add(n, t + i * S16, S16, vel + (i % 4 === 0 ? 0.08 : 0)));
    const H = HARM[h];
    S.add(H.bass, t, S16 * 1.5, 0.56);
    S.add(H.fifth, t + 4 * S16, S16 * 1.5, 0.52);
    for (const k of [2, 6]) seq(H.chord).forEach((n) => S.add(n, t + k * S16, S16 * 1.2, 0.4));
    t += 8 * S16;
  }
  // Yakun: la minor akkord, pauza, past oktava "A"
  seq('A1 A2 A4 C5 E5 A5').forEach((n) => S.add(n, t, 2 * S16, 0.72));
  t += 8 * S16;
  seq('A1 A2 A3').forEach((n) => S.add(n, t, 2 * S16, 0.7));
  t += 2 * S16;
  return S.finish({ title: 'Rimsky-Korsakov — Flight of the Bumblebee (arr.)', bpm: BPM, end: t, tail: 1 });
}

// --- Offenbax — Galop infernal (Kan-kan), Do-major ------------------------------------------
// 2/4, chap qo'lda "um-pa": zarbda bas, zarb orasida akkord.
function cancan() {
  const BPM = 150;
  const E8 = 60 / BPM / 2;
  const S = createSong({ seed: 1858 });
  const HARM = {
    C: { bass: 'C3', alt: 'G2', chord: 'E3 G3 C4' },
    G7: { bass: 'G2', alt: 'D3', chord: 'F3 G3 B3' },
  };
  // Mavzu (16 takt): [nota, 8-liklar soni]; 'r' — pauza
  const T = (s) => s.split(' ').map((x) => x.split(':')).map(([n, l]) => [n, Number(l)]);
  const HALF_A = 'C5:4 D5:1 F5:1 E5:1 D5:1 G5:2 G5:2 G5:1 A5:1 E5:1 F5:1 D5:2 D5:2 D5:1 F5:1 E5:1 D5:1';
  const THEME = T(`${HALF_A} C5:1 C6:1 B5:1 A5:1 G5:1 F5:1 E5:1 D5:1 ${HALF_A} C5:1 G4:1 D5:1 E5:1 C5:2 r:2`);
  const THEME_HARM = 'C G7 C C G7 G7 C G7 C G7 C C G7 G7 C C'.split(' ');

  // Do-majorda diatonik tersiya pastga
  const SCALE = [0, 2, 4, 5, 7, 9, 11];
  const thirdBelow = (n) => {
    const i = SCALE.indexOf(n % 12);
    const j = i - 2;
    return Math.floor(n / 12) * 12 + (j < 0 ? SCALE[j + 7] - 12 : SCALE[j]);
  };

  let t = 0;
  const lh = (h, t0, vel = 0.5) => {
    const H = HARM[h];
    S.add(H.bass, t0, E8 * 0.9, vel + 0.06);
    S.add(H.alt, t0 + 2 * E8, E8 * 0.9, vel + 0.04);
    for (const k of [1, 3]) seq(H.chord).forEach((n) => S.add(n, t0 + k * E8, E8 * 0.6, vel - 0.08));
  };
  for (const h of ['C', 'C', 'G7', 'G7']) {
    lh(h, t);
    t += 4 * E8;
  }
  const passes = [
    { vel: 0.62, extra: () => [] },
    { vel: 0.64, extra: (n) => [thirdBelow(n)] },
    { vel: 0.72, extra: (n) => [n + 12] },
  ];
  for (const { vel, extra } of passes) {
    let p = t;
    for (const [n, len] of THEME) {
      if (n !== 'r') {
        const dur = len * E8 * (len > 1 ? 0.85 : 0.75);
        const acc = Math.abs(((p - t) / E8) % 2) < 1e-6 ? 0.05 : 0;
        [m(n), ...extra(m(n))].forEach((x, i) => S.add(x, p, dur, vel + acc - i * 0.06));
      }
      p += len * E8;
    }
    THEME_HARM.forEach((h, i) => lh(h, t + i * 4 * E8, vel - 0.1));
    t += THEME_HARM.length * 4 * E8;
  }
  // Koda: C — G7 — C zarbalari, oxirida to'liq C akkord
  const stab = (rh, lhNotes, t0, vel, len = 1) => [...seq(rh), ...seq(lhNotes)].forEach((n) => S.add(n, t0, len * E8 * 0.8, vel));
  for (let i = 0; i < 2; i++) {
    stab('E5 G5 C6', 'C2 C3', t, 0.74);
    stab('B4 D5 F5 G5', 'G2', t + 2 * E8, 0.7);
    t += 4 * E8;
  }
  stab('E5 G5 C6', 'C2 C3', t, 0.76);
  t += 4 * E8;
  stab('C5 E5 G5 C6', 'C2 C3 G3', t, 0.82, 2);
  t += 2 * E8;
  return S.finish({ title: 'Offenbach — Galop infernal (Can-can) (arr.)', bpm: BPM, end: t, tail: 1.2 });
}

// --- Chaykovskiy — Oqqush ko'li, II parda sahnasi (si minor) --------------------------------
// 4/4, o'ng qo'lda goboy mavzusi, chap qo'lda 16-lik siniq akkordlar (tremolo o'rnida), har yarim taktda pedal.
function swanLake() {
  const BPM = 72;
  const E8 = 60 / BPM / 2;
  const S16 = E8 / 2;
  const S = createSong({ seed: 1876 });
  const CH = {
    Bm: 'B2 F#3 B3 D4',
    D: 'D3 A3 D4 F#4',
    G: 'G2 D3 G3 B3',
    Em: 'E2 B2 E3 G3',
    'F#7': 'F#2 C#3 E3 A#3',
  };
  // Yarim takt: bas ushlab turiladi, ustida 7 ta 16-lik
  const ARP = [1, 2, 3, 2, 1, 2, 3];
  const halfBar = (ch, t0, { vel = 0.42, tutti = false, len = 8 * S16 } = {}) => {
    const [b, ...up] = seq(CH[ch]);
    const s = len / 8;
    S.pedal(t0, t0 + len);
    S.add(b, t0, len, vel + 0.06);
    if (tutti) S.add(b - 12, t0, len, vel + 0.1);
    ARP.forEach((k, i) => S.add(up[k - 1], t0 + (i + 1) * s, s, vel - 0.04));
  };
  const PHRASE_HARM = 'Bm Bm Bm Bm D D Bm G Em Em F#7 F#7'.split(' ');
  const MEL = [
    ['F#5', 8],
    ['B4', 1], ['C#5', 1], ['D5', 1], ['E5', 1], ['F#5', 4],
    ['D5', 2], ['F#5', 4], ['D5', 2],
    ['F#5', 4], ['B4', 1], ['D5', 1], ['B4', 1], ['G4', 1],
    ['D5', 2], ['B4', 6],
    ['E5', 2], ['C#5', 2], ['A#4', 4], // F#7 taktidagi qisqa javob (bizniki)
  ];

  let t = 0;
  halfBar('Bm', t);
  halfBar('Bm', t + 8 * S16);
  t += 16 * S16;
  const phrases = [
    { vel: 0.55, oct: [0] },
    { vel: 0.6, oct: [12] },
    { vel: 0.74, oct: [0, 12], tutti: true },
  ];
  for (const { vel, oct, tutti } of phrases) {
    let p = t;
    MEL.forEach(([n, len], i) => {
      const answer = i >= MEL.length - 3;
      oct.forEach((o, j) => S.add(m(n) + o, p, len * E8, (answer ? vel - 0.12 : vel) - j * 0.05));
      p += len * E8;
    });
    PHRASE_HARM.forEach((h, i) => halfBar(h, t + i * 8 * S16, { vel: tutti ? 0.5 : 0.42, tutti }));
    t += PHRASE_HARM.length * 8 * S16;
  }
  // Yakun: Em — F#7 — Bm (sekinlashib)
  const slow = 8 * S16 * 1.15;
  [['G5', 'Em'], ['F#5', 'Em'], ['E5', 'F#7'], ['C#5', 'F#7']].forEach(([n, h], i) => {
    const t0 = t + i * (slow / 2);
    S.add(n, t0, slow / 2, 0.58 - i * 0.03);
    if (i % 2 === 0) halfBar(h, t0, { vel: 0.44, len: slow });
  });
  t += 2 * slow;
  const fin = 5;
  S.pedal(t, t + fin + 0.3);
  seq('B1 B2 F#3 B4 D5 F#5 B5').forEach((n, i) => S.add(n, t + i * 0.015, fin, 0.5));
  return S.finish({ title: 'Tchaikovsky — Swan Lake, Act II Scene (arr.)', bpm: BPM, end: t + fin });
}

writeSong(canon(), 'canon', GEN);
writeSong(bumblebee(), 'bumblebee', GEN);
writeSong(cancan(), 'cancan', GEN);
writeSong(swanLake(), 'swan-lake', GEN);
