import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LIBRARY, DEFAULT_SONG_ID, findSong, visibleSongs, loadEntry } from '../src/songs/library.js';
import { SongError } from '../src/midi/midiFile.js';

test('kutubxona: TZ F3 dagi 11 kuy, id takrorlanmaydi, .mid fayllar /midi/ ichida', () => {
  const visible = LIBRARY.filter((s) => !s.hidden);
  assert.equal(visible.length, 11);
  assert.equal(new Set(LIBRARY.map((s) => s.id)).size, LIBRARY.length);
  for (const s of LIBRARY) {
    assert.ok(s.title, s.id);
    if (typeof s.src === 'string') assert.match(s.src, /^\/midi\/[a-z0-9_]+\.mid$/);
  }
  assert.equal(findSong(DEFAULT_SONG_ID).title, 'Bax Prelyudiya C-dur');
  assert.equal(typeof findSong('bach').src, 'function');
});

test('qidiruv: noma`lum id → null, test yozuvi yashirin', () => {
  assert.equal(findSong('nope'), null);
  assert.equal(findSong('test').hidden, true);
  assert.ok(!visibleSongs('bach').some((s) => s.id === 'test'));
  assert.ok(visibleSongs('test').some((s) => s.id === 'test'));
  assert.equal(visibleSongs('bach').length, 11);
});

test('loadEntry: noma`lum id — SongError(unknown)', async () => {
  await assert.rejects(loadEntry('nope'), (e) => e instanceof SongError && e.reason === 'unknown');
});
