import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MAX_MIDI_BYTES, SongError, checkMidiFile, hasMidiHeader, titleFromFileName } from '../src/midi/midiFile.js';
import { songFromMidi, loadSong } from '../src/midi/loadSong.js';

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
  assert.equal(new SongError('size').message, 'Fayl juda katta: 5 MB dan oshmasligi kerak');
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
