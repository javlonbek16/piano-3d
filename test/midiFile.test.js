import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MAX_MIDI_BYTES, MAX_MIDI_NOTES, SongError, checkMidiFile, hasMidiHeader, titleFromFileName, sizeDetail, countNoteOns } from '../src/midi/midiFile.js';
import { songFromMidi, loadSong } from '../src/midi/loadSong.js';
import { parseMidi } from '../src/midi/parseMidi.js';

const MTHD = [0x4d, 0x54, 0x68, 0x64, 0, 0, 0, 6];
const bytes = (arr) => new Uint8Array(arr).buffer;
const html = new TextEncoder().encode('<!doctype html><html></html>').buffer;

test('fayl nomi va hajmi: .mid/.midi (katta-kichik harf farqsiz) va ≤ 5 MB qabul qilinadi', () => {
  assert.equal(checkMidiFile({ name: 'a.mid', size: 100 }), null);
  assert.equal(checkMidiFile({ name: 'A.MIDI', size: MAX_MIDI_BYTES }), null);
  assert.equal(checkMidiFile({ name: 'notes.txt', size: 100 }), 'ext');
  assert.equal(checkMidiFile({ name: 'song.mid.txt', size: 100 }), 'ext');
  assert.equal(checkMidiFile({ name: 'mid', size: 100 }), 'ext');
  assert.equal(checkMidiFile({ name: 'big.mid', size: MAX_MIDI_BYTES + 1 }), 'size');
  assert.equal(checkMidiFile({ name: 'big.txt', size: MAX_MIDI_BYTES + 1 }), 'ext');
  assert.equal(checkMidiFile(null), 'nofile');
});

test('MThd sarlavhasi: MIDI ha, HTML/bo`sh/qisqa yo`q', () => {
  assert.equal(hasMidiHeader(bytes(MTHD)), true);
  assert.equal(hasMidiHeader(new Uint8Array([0, ...MTHD]).subarray(1)), true);
  assert.equal(hasMidiHeader(html), false);
  assert.equal(hasMidiHeader(new ArrayBuffer(0)), false);
  assert.equal(hasMidiHeader(bytes([0x4d, 0x54, 0x68])), false);
  assert.equal(hasMidiHeader(null), false);
});

test('SongError: reason va o`zbekcha xabar', () => {
  const e = new SongError('missing', '/midi/x.mid');
  assert.equal(e.reason, 'missing');
  assert.equal(e.message, "Kuy fayli yo'q: /midi/x.mid");
  assert.equal(new SongError('size').message, 'Fayl juda katta, limit 2 MB / 100k nota');
  assert.equal(new SongError('size', sizeDetail(3.4 * 1024 * 1024)).message, 'Fayl juda katta (3.4 MB), limit 2 MB / 100k nota');
  assert.equal(sizeDetail(1.25 * 1024 * 1024, 131000), '1.3 MB / 131 000 nota');
});

test('fayl nomidan sarlavha', () => {
  assert.equal(titleFromFileName('fur_elise.mid'), 'fur_elise');
  assert.equal(titleFromFileName('X.MIDI'), 'X');
  assert.equal(titleFromFileName('.mid'), 'MIDI fayl');
});

test('songFromMidi: MThd bo`lmasa parse qilinmaydi — SongError(header)', async () => {
  await assert.rejects(songFromMidi(html, 't'), (e) => e instanceof SongError && e.reason === 'header');
});

test('loadSong(.mid): index.html (200), 404 va tarmoq xatosi — SongError(missing)', async (t) => {
  const orig = globalThis.fetch;
  t.after(() => {
    globalThis.fetch = orig;
  });
  const cases = [
    async () => ({ ok: true, status: 200, arrayBuffer: async () => html }),
    async () => ({ ok: false, status: 404, arrayBuffer: async () => html }),
    async () => {
      throw new TypeError('Failed to fetch');
    },
  ];
  for (const fake of cases) {
    globalThis.fetch = fake;
    await assert.rejects(loadSong('/midi/fur_elise.mid', 'Für Elise'), (e) => e instanceof SongError && e.reason === 'missing');
  }
});

// MThd + bitta MTrk: running status, meta, sysex, 10-kanal va velocity 0 (note-off) bilan
const midiBytes = (events) => {
  const trk = [...events, 0x00, 0xff, 0x2f, 0x00];
  const len = trk.length;
  return bytes([0x4d, 0x54, 0x68, 0x64, 0, 0, 0, 6, 0, 0, 0, 1, 0, 96, 0x4d, 0x54, 0x72, 0x6b, len >>> 24, (len >> 16) & 255, (len >> 8) & 255, len & 255, ...trk]);
};

test('countNoteOns: running status, meta/sysex o`tkaziladi, vel 0 sanalmaydi, 10-kanal ham sanaladi', () => {
  const b = midiBytes([
    0x00, 0xff, 0x03, 0x02, 0x41, 0x42, // meta (trek nomi)
    0x00, 0x90, 60, 100, // note-on
    0x10, 62, 90, // running status note-on
    0x10, 60, 0, // running status, vel 0 = note-off
    0x00, 0xf0, 0x03, 1, 2, 0xf7, // sysex
    0x00, 0xc0, 5, // program change (1 bayt)
    0x00, 0x99, 36, 100, // 10-kanal — sanaladi (parse uni ham o'qiydi)
    0x81, 0x00, 0x91, 64, 80, // 2 baytli delta, 2-kanal note-on
  ]);
  assert.equal(countNoteOns(b), 4);
});

test('songFromMidi maxNotes: limitdan ko`p nota — parse qilinmaydi, SongError(size) nota soni bilan', async () => {
  const b = midiBytes([0x00, 0x90, 60, 100, 0x10, 62, 90, 0x10, 64, 90]);
  await assert.rejects(songFromMidi(b, 't', { maxNotes: 2 }), (e) => e.reason === 'size' && /\/ 3 nota\), limit/.test(e.message));
});

// Reviewer: meta/sysex'dan keyin running status saqlanadi (midi-file parser kabi) — limitni chetlab o'tish yopildi
const rsAfter = (sep, n, ch = 0) => [0x00, 0x90 | ch, 60, 64, 0x00, ...sep, ...Array.from({ length: n }, () => [0x00, 60, 64, 0x00, 60, 0]).flat()];
const META = [0xff, 0x01, 0x00];
const SYSEX = [0xf0, 0x01, 0xf7];
const ESC = [0xf7, 0x01, 0x00];

test('countNoteOns: meta/sysex running status`ni uzmaydi — parser bilan bir xil sanaydi', async () => {
  for (const sep of [META, SYSEX, ESC]) {
    const b = midiBytes(rsAfter(sep, 50));
    assert.equal(countNoteOns(b), 51, `ajratgich ${sep.map((x) => x.toString(16))}`);
    assert.equal((await parseMidi(b)).notes.length, 50); // 51 note-on, 50 note-off → parser 50 juft
  }
  // 5 baytli VLQ delta: parser 4 baytda to'xtamaydi
  const v = midiBytes([0x00, 0x90, 60, 64, 0x80, 0x80, 0x80, 0x80, 0x00, 60, 0, 0x00, 62, 64, 0x00, 62, 0]);
  assert.equal(countNoteOns(v), 2);
  assert.equal((await parseMidi(v)).notes.length, 2);
  // trek oxirida velocity'siz note-on ham sanaladi (yuqori chegara)
  assert.equal(countNoteOns(bytes([...MTHD, 0, 0, 0, 1, 0, 96, 0x4d, 0x54, 0x72, 0x6b, 0, 0, 0, 3, 0x00, 0x90, 60])), 1);
});

test('songFromMidi: meta/sysex + running status 150 000 nota — parse qilinmaydi; 99 999 — sanoq bo`yicha o`tadi', async () => {
  for (const [sep, ch] of [[META, 0], [META, 9], [SYSEX, 0], [ESC, 0]]) {
    const b = midiBytes(rsAfter(sep, 150_000, ch));
    assert.equal(countNoteOns(b), 150_001);
    await assert.rejects(songFromMidi(b, 't', { maxNotes: MAX_MIDI_NOTES }), (e) => e.reason === 'size' && /150 001 nota/.test(e.message));
  }
  assert.equal(countNoteOns(midiBytes(rsAfter(META, 99_999))), MAX_MIDI_NOTES);
});

test('songFromMidi: parse natijasi limitdan oshsa ham SongError(size) — sanagichdan keyingi ikkinchi qatlam', async (t) => {
  const orig = globalThis.Worker;
  t.after(() => {
    globalThis.Worker = orig;
  });
  // Soxta worker: sanagich 1 ta ko'radi, "parser" 3 ta nota qaytaradi
  globalThis.Worker = class {
    postMessage() {
      const notes = [60, 62, 64].map((midi) => ({ midi, time: 0, dur: 0.5, vel: 0.5 }));
      queueMicrotask(() => this.onmessage({ data: { song: { title: '', notes, pedals: [], duration: 1 } } }));
    }
    terminate() {}
  };
  const b = midiBytes([0x00, 0x90, 60, 100]);
  assert.equal(countNoteOns(b), 1);
  await assert.rejects(songFromMidi(b, 't', { maxNotes: 2 }), (e) => e.reason === 'size' && /\/ 3 nota\), limit/.test(e.message));
  assert.equal((await songFromMidi(b, 't', { maxNotes: 3 })).notes.length, 3);
});

test('normalize: bir xil midi ±1 ms ichida boshlansa birlashadi (vel va oxiri — maksimal), boshqalari saqlanadi', async () => {
  const notes = [
    { midi: 60, time: 1, dur: 0.2, vel: 0.3 },
    { midi: 60, time: 1.0008, dur: 0.5, vel: 0.9 }, // birlashadi: oxiri 1.5008
    { midi: 60, time: 1, dur: 0.1, vel: 0.5 }, // birlashadi
    { midi: 64, time: 1, dur: 0.2, vel: 0.4 }, // boshqa balandlik — alohida
    { midi: 60, time: 1.002, dur: 0.2, vel: 0.6 }, // 2 ms keyin — qayta urilish, alohida
    ...Array.from({ length: 100_000 }, () => ({ midi: 72, time: 3, dur: 0.1, vel: 0.5 })), // delta=0 bombasi
  ];
  const song = await loadSong({ title: 't', notes, pedals: [] });
  assert.equal(song.notes.length, 4);
  const [a, b, c, d] = song.notes;
  assert.deepEqual([a.midi, a.time, a.vel], [60, 1, 0.9]);
  assert.ok(Math.abs(a.dur - 0.5008) < 1e-9, `dur=${a.dur}`);
  assert.deepEqual([b.midi, b.time, b.dur], [64, 1, 0.2]);
  assert.deepEqual([c.midi, c.time, c.vel], [60, 1.002, 0.6]);
  assert.deepEqual([d.midi, d.time, d.dur], [72, 3, 0.1]);
});

// Review 30.12: PPQ=1, tempo 0xFFFFFF (16.7 s/chorak), delta 0x0FFFFFFF → ~4.5e9 s — reaksiya to'ri xotirani yeb qo'yardi
function hugeDurationMidi() {
  const trk = [0x00, 0xff, 0x51, 0x03, 0xff, 0xff, 0xff, 0x00, 0x90, 0x3c, 0x40, 0xff, 0xff, 0xff, 0x7f, 0x80, 0x3c, 0x00, 0x00, 0xff, 0x2f, 0x00];
  const head = [0x4d, 0x54, 0x68, 0x64, 0, 0, 0, 6, 0, 0, 0, 1, 0, 1];
  const len = trk.length;
  return new Uint8Array([...head, 0x4d, 0x54, 0x72, 0x6b, 0, 0, len >> 8, len & 0xff, ...trk]).buffer;
}

test('review: davomiyligi > 2 soat kuy — SongError(long), xotira portlamaydi; 2 soatgacha — qabul', async () => {
  await assert.rejects(songFromMidi(hugeDurationMidi(), 'katta'), (e) => e instanceof SongError && e.reason === 'long' && /2 soat/.test(e.message));
  // Nit (QA): limitga yaqin davomiylik "(2.0 soat), limit 2 soat" emas, aniq s:dd:ss
  await assert.rejects(loadSong({ notes: [{ midi: 60, time: 7201, dur: 1, vel: 0.5 }], pedals: [] }), (e) => e.reason === 'long' && e.message.includes('(2:00:02)') && !e.message.includes('2.0 soat'));
  await assert.rejects(loadSong({ notes: [{ midi: 60, time: 7199.5, dur: 0.6, vel: 0.5 }], pedals: [] }), (e) => e.message.includes('(2:00:01)'));
  await assert.rejects(loadSong({ duration: 1e12, notes: [{ midi: 60, time: 0, dur: 1, vel: 0.5 }], pedals: [] }), (e) => e.reason === 'long');
  const ok = await loadSong({ notes: [{ midi: 60, time: 7000, dur: 1, vel: 0.5 }], pedals: [] });
  assert.equal(ok.duration, 7001);
});
