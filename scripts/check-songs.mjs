#!/usr/bin/env node
// Reliz tekshiruvi (docs/qa/release-library-checklist.md, M bo'limi): kutubxona (src/songs/library.js) + Mutopia katalogi
// (src/songs/catalog.json) dagi HAR kuy loyiha parseri bilan o'qiladi. Xato bo'lsa exit 1.
//   - fayl bor va nomi registri aynan mos (Netlify katta-kichik harfni farqlaydi);
//   - ≤ 2 MB, ≤ 100k nota, ≤ 2 soat, nota > 0; tashlangan (diapazondan tashqari) va birlashtirilgan notalar soni;
//   - public/midi/ dagi yetim (hech qaysi kuy ishlatmaydigan) va dublikat (sha256) fayllar; jami hajm.
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { LIBRARY } from '../src/songs/library.js';
import { songFromMidi, loadSong } from '../src/midi/loadSong.js';
import { MIDI_MAX_BYTES, MIDI_MAX_NOTES, SONG_MAX_SECONDS } from '../src/config.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PUBLIC = path.join(ROOT, 'public');
const catalogPath = path.join(ROOT, 'src/songs/catalog.json');
const CATALOG = existsSync(catalogPath) ? JSON.parse(readFileSync(catalogPath, 'utf8')) : [];

const entries = new Map();
for (const s of LIBRARY) entries.set(s.id, { id: s.id, src: s.src });
for (const e of CATALOG) if (!entries.has(e.id)) entries.set(e.id, { id: e.id, src: e.file, tempoScale: e.tempoScale });

/** Registrga sezgir mavjudlik: har papka bosqichida nom aynan shunday bo'lishi kerak */
function existsExact(rel) {
  let dir = PUBLIC;
  for (const part of rel.split('/').filter(Boolean)) {
    if (!existsSync(dir) || !readdirSync(dir).includes(part)) return false;
    dir = path.join(dir, part);
  }
  return true;
}

let errors = 0;
const fail = (id, msg) => {
  errors++;
  console.log(`XATO  ${id}: ${msg}`);
};

const used = new Set();
let total = 0;
let count = 0;
for (const { id, src, tempoScale } of entries.values()) {
  let warnDropped = 0;
  let warnMerged = 0;
  const warn = console.warn;
  console.warn = (msg) => {
    const s = String(msg);
    warnDropped += Number(/(\d+) ta noto'g'ri nota tashlandi/.exec(s)?.[1] ?? 0);
    warnMerged += Number(/(\d+) ta takror nota birlashtirildi/.exec(s)?.[1] ?? 0);
  };
  try {
    let song;
    let bytes = 0;
    if (typeof src === 'function') {
      // JSON modul (Vite'da import) node'da import atributisiz yuklanmaydi — fayldan o'qiladi
      const json = /import\(['"](\.\/[\w.-]+\.json)['"]\)/.exec(src.toString())?.[1];
      const data = json ? JSON.parse(readFileSync(path.join(ROOT, 'src/songs', json), 'utf8')) : (await src()).default;
      song = await loadSong(data);
    } else {
      if (!existsExact(src)) {
        fail(id, `fayl yo'q yoki registr mos emas: public${src}`);
        continue;
      }
      const buf = readFileSync(path.join(PUBLIC, src));
      bytes = buf.length;
      used.add(path.join(PUBLIC, src));
      if (bytes > MIDI_MAX_BYTES) fail(id, `> 2 MB (${bytes})`);
      song = await songFromMidi(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength), id, { maxNotes: MIDI_MAX_NOTES });
    }
    if (!song.notes.length) fail(id, "nota yo'q");
    // tempoScale (catalog.json): ilova vaqtlarni shunga bo'ladi — chalinadigan davomiylik ham ≤ 2 soat bo'lsin
    const k = Number(tempoScale ?? 1);
    if (!(k >= 0.25 && k <= 4)) fail(id, `tempoScale noto'g'ri: ${tempoScale}`);
    else if (!(song.duration / k <= SONG_MAX_SECONDS)) fail(id, `tempoScale bilan > 2 soat (${Math.round(song.duration / k)} s)`);
    total += bytes;
    count++;
    const extra = [warnDropped && `tashlandi ${warnDropped}`, warnMerged && `birlashtirildi ${warnMerged}`].filter(Boolean).join(', ');
    console.log(`ok    ${id.padEnd(16)} ${String(song.notes.length).padStart(6)} nota ${String(Math.round(song.duration)).padStart(5)} s ${String(bytes).padStart(8)} B${extra ? `  (${extra})` : ''}`);
  } catch (err) {
    fail(id, err.message);
  } finally {
    console.warn = warn;
  }
}

// yetim va dublikat .mid fayllar
const hashes = new Map();
const walk = (dir) => readdirSync(dir).flatMap((f) => (statSync(path.join(dir, f)).isDirectory() ? walk(path.join(dir, f)) : [path.join(dir, f)]));
for (const f of walk(path.join(PUBLIC, 'midi')).filter((f) => /\.midi?$/i.test(f))) {
  if (!used.has(f)) fail(path.relative(ROOT, f), 'yetim fayl (hech qaysi kuy ishlatmaydi)');
  const h = createHash('sha256').update(readFileSync(f)).digest('hex');
  if (hashes.has(h)) fail(path.relative(ROOT, f), `dublikat: ${path.relative(ROOT, hashes.get(h))}`);
  else hashes.set(h, f);
}

console.log(`\nkuylar: ${count}/${entries.size}, .mid jami ${(total / 1024 / 1024).toFixed(2)} MB, xato: ${errors}`);
process.exit(errors ? 1 : 0);
