// Song: { title, duration, notes: [{midi, time, dur, vel}], pedals: [{time, value}] } — vaqt soniyada.

const LO = 21;
const HI = 108;
const MIN_DUR = 0.03;
const fin = (x) => typeof x === 'number' && Number.isFinite(x);

/** Noto'g'ri qiymatlar: diapazondan tashqari nota/vaqt — tashlanadi; dur/vel — chegaralanadi */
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
  const pedals = (song.pedals ?? [])
    .filter((p) => fin(p.time) && p.time >= 0 && fin(p.value))
    .map((p) => ({ time: p.time, value: Math.min(127, Math.max(0, p.value)) }))
    .sort((a, b) => a.time - b.time);
  const end = notes.reduce((mx, n) => Math.max(mx, n.time + n.dur), 0);
  return { title: song.title ?? 'Untitled', notes, pedals, duration: Math.max(song.duration ?? 0, end) };
};

/** MIDI fayl (ArrayBuffer) → Song. CC64 (sustain) pedals'ga o'tadi. */
export async function songFromMidi(buffer, title) {
  // @tonejs/midi faqat MIDI fayl kerak bo'lganda yuklanadi (CJS paket: named yoki default eksport)
  const mod = await import('@tonejs/midi');
  const Midi = mod.Midi ?? mod.default.Midi;
  const midi = new Midi(buffer);
  const notes = [];
  const pedals = [];
  for (const track of midi.tracks) {
    for (const n of track.notes) notes.push({ midi: n.midi, time: n.time, dur: n.duration, vel: n.velocity });
    for (const cc of track.controlChanges[64] ?? []) pedals.push({ time: cc.time, value: Math.round(cc.value * 127) });
  }
  return normalize({ title: title ?? midi.name, notes, pedals, duration: midi.duration });
}

/** Song obyekti yoki lokal URL (.json | .mid) → Song */
export async function loadSong(src) {
  if (typeof src !== 'string') return normalize(src);
  const res = await fetch(src);
  if (!res.ok) throw new Error(`Song yuklanmadi: ${src} (${res.status})`);
  return /\.midi?$/i.test(src) ? songFromMidi(await res.arrayBuffer()) : normalize(await res.json());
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
