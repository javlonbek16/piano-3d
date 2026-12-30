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

// O'z aranjirovkamiz (scripts/gen-arrangements.mjs): node'da yuklanadi va Player uchun xavfsiz
for (const id of ['canon', 'bumblebee', 'cancan', 'swan-lake']) {
  test(`aranjirovka ${id}: yuklanadi, 30–90 s, 21..108, bir xil balandlik ustma-ust emas, zichlik < 32`, async () => {
    assert.equal(typeof findSong(id).src, 'function');
    const song = await loadEntry(id);
    assert.ok(song.notes.length > 50, `${id}: notes=${song.notes.length}`);
    assert.ok(song.duration >= 30 && song.duration <= 90, `${id}: duration=${song.duration}`);
    const last = new Map();
    let prevTime = -1;
    for (const n of song.notes) {
      assert.ok(n.midi >= 21 && n.midi <= 108, `${id}: midi=${n.midi}`);
      assert.ok(n.dur > 0.03, `${id}: dur=${n.dur} @${n.time}`);
      assert.ok(n.vel >= 0.35 && n.vel <= 0.85, `${id}: vel=${n.vel}`);
      assert.ok(n.time >= prevTime);
      prevTime = n.time;
      const p = last.get(n.midi);
      if (p) assert.ok(p.time + p.dur <= n.time + 1e-9, `${id}: ${n.midi} ustma-ust @${n.time}`);
      last.set(n.midi, n);
    }
    let maxOn = 0;
    for (let i = 0, j = 0; i < song.notes.length; i++) {
      while (song.notes[i].time - song.notes[j].time >= 0.025) j++;
      maxOn = Math.max(maxOn, i - j + 1);
    }
    assert.ok(maxOn < 32, `${id}: 25 ms ichida ${maxOn} noteOn`);
  });
}
