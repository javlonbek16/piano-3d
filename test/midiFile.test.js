import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MAX_MIDI_BYTES, SongError, checkMidiFile, hasMidiHeader, titleFromFileName, sizeDetail, countNoteOns } from '../src/midi/midiFile.js';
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
