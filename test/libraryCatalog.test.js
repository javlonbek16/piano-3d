import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  LIBRARY,
  DROPPED_ID,
  setCatalog,
  fromCatalog,
  findSong,
  allSongs,
  groupByComposer,
  searchSongs,
  durationBucket,
  filterSongs,
  playlist,
  nextSong,
  randomSong,
  formatDuration,
} from '../src/songs/library.js';
import { normalizeSearch, searchTokens } from '../src/searchText.js';

const FIXTURE = JSON.parse(readFileSync(new URL('./fixtures/catalog.sample.json', import.meta.url), 'utf8'));
const ids = (list) => list.map((s) => s.id);
setCatalog(FIXTURE);

test('fromCatalog: yozuv → {id,title,composer,composerKey,opus,durationS,src}', () => {
  assert.deepEqual(fromCatalog(FIXTURE[0]), {
    id: 'mutopia-1001',
    title: 'Invention 1',
    composer: 'Bax',
    composerKey: 'BachJS',
    opus: 'BWV 772',
    durationS: 84,
    src: '/midi/mutopia/mutopia-1001.mid',
  });
  assert.equal(fromCatalog(FIXTURE[2]).src, '/midi/mutopia/mutopia-1003.midi');
});

test('fromCatalog: yaroqsiz id / nom / fayl yo`li — null', () => {
  const ok = FIXTURE[0];
  for (const bad of [
    { ...ok, id: '' },
    { ...ok, id: 'Mutopia-1' },
    { ...ok, id: '../x' },
    { ...ok, id: 42 },
    { ...ok, id: DROPPED_ID },
    { ...ok, title: '  ' },
    { ...ok, file: '/midi/other/x.mid' },
    { ...ok, file: '/midi/mutopia/../fur_elise.mid' },
    { ...ok, file: 'https://example.com/midi/mutopia/x.mid' },
    { ...ok, file: '/midi/mutopia/X.MID' },
    { ...ok, file: '/midi/mutopia/x.mp3' },
    null,
    'mutopia-1',
  ]) {
    assert.equal(fromCatalog(bad), null, JSON.stringify(bad));
  }
  assert.equal(fromCatalog({ ...ok, durationS: 'x' }).durationS, null);
  assert.equal(fromCatalog({ ...ok, composer: '' }).composer, "Noma'lum");
});

test('setCatalog: takror id va o`rnatilgan kuy id`si tashlanadi, massiv emas — bo`sh', () => {
  try {
    assert.equal(setCatalog({}), 0);
    assert.equal(findSong('mutopia-1001'), null);
    const n = setCatalog([...FIXTURE, { ...FIXTURE[0], title: 'Takror' }, { ...FIXTURE[0], id: 'bach' }, { bad: true }]);
    assert.equal(n, FIXTURE.length);
    assert.equal(findSong('mutopia-1001').title, 'Invention 1');
    assert.equal(findSong('bach').title, 'Bax Prelyudiya C-dur');
  } finally {
    setCatalog(FIXTURE);
  }
});

test('findSong: katalog id`si topiladi, o`rnatilganlar avvalgidek', () => {
  assert.equal(findSong('mutopia-1003').composer, 'Mendelson');
  assert.equal(findSong('fur-elise').composerKey, 'BeethovenLv');
  assert.equal(findSong('mutopia-9999'), null);
});

test('allSongs: o`rnatilgan (yashirinsiz) + katalog, bastakor → nom → id tartibi', () => {
  const all = allSongs();
  assert.equal(all.length, LIBRARY.filter((s) => !s.hidden).length + FIXTURE.length);
  assert.ok(!all.some((s) => s.id === 'test'));
  for (const s of LIBRARY.filter((x) => !x.hidden)) assert.ok(s.composer && s.composerKey && s.durationS > 0, s.id);
  const groups = groupByComposer(all);
  const names = groups.map((g) => g.composer);
  assert.equal(new Set(names).size, names.length, 'bastakor guruhlari ketma-ket');
  assert.deepEqual(names, [...names].sort(new Intl.Collator('uz').compare));
  const bax = groups.find((g) => g.composer === 'Bax');
  assert.deepEqual(ids(bax.songs), ['bach', 'mutopia-1001', 'mutopia-1004']);
  const bet = groups.find((g) => g.composer === 'Betxoven');
  assert.deepEqual(ids(bet.songs), ['fur-elise', 'moonlight', 'mutopia-1002']);
  assert.equal(groups.reduce((n, g) => n + g.songs.length, 0), all.length);
  assert.equal(allSongs(), all, 'kesh');
});

test('normalizeSearch: diakritika, katta-kichik harf, apostroflar', () => {
  assert.equal(normalizeSearch('Für  Élise'), 'fur elise');
  assert.equal(normalizeSearch('Gymnopédie'), 'gymnopedie');
  for (const a of ["'", '‘', '’', 'ʻ', 'ʼ', '`']) assert.equal(normalizeSearch(`O${a}zbek`), "o'zbek");
  assert.deepEqual(searchTokens('  op.  13 '), ['op.', '13']);
  assert.deepEqual(searchTokens(''), []);
});

test('searchSongs: diakritika, apostrof, ko`p so`z (AND), opus, lotin kaliti', () => {
  const all = allSongs();
  assert.deepEqual(ids(searchSongs(all, 'fur elise')), ['fur-elise']);
  assert.deepEqual(ids(searchSongs(all, 'GYMNOPEDIE')), ['gymnopedie']);
  assert.deepEqual(ids(searchSongs(all, 'pathetique')), ['mutopia-1002']);
  assert.deepEqual(ids(searchSongs(all, "qo'shig'i")), ['mutopia-1003']);
  assert.deepEqual(ids(searchSongs(all, 'qoʻshigʻi bahor')), ['mutopia-1003']);
  assert.deepEqual(ids(searchSongs(all, 'bwv 772')), ['mutopia-1001']);
  assert.deepEqual(ids(searchSongs(all, 'op. 62')), ['mutopia-1003']);
  assert.deepEqual(ids(searchSongs(all, 'betxoven sonata')), ['moonlight', 'mutopia-1002']);
  assert.deepEqual(ids(searchSongs(all, 'bax partita')), ['mutopia-1004']);
  assert.deepEqual(ids(searchSongs(all, 'chopin')), ['chopin-nocturne']);
  assert.deepEqual(searchSongs(all, 'yoq-narsa'), []);
  assert.deepEqual(searchSongs(all, '   '), all);
  assert.notEqual(searchSongs(all, ''), all, 'nusxa');
});

test('durationBucket / filterSongs / playlist: qisqa <180, o`rta 180–600, uzun >600; qidiruv bilan AND', () => {
  assert.equal(durationBucket(179), 'short');
  assert.equal(durationBucket(180), 'medium');
  assert.equal(durationBucket(600), 'medium');
  assert.equal(durationBucket(601), 'long');
  assert.equal(durationBucket(null), null);
  assert.equal(durationBucket(0), null);
  const all = allSongs();
  assert.deepEqual(ids(filterSongs(all, { bucket: 'long' })), ['mutopia-1004']);
  assert.deepEqual(ids(filterSongs(all, { query: 'bax', bucket: 'short' })), ['bach', 'mutopia-1001']);
  assert.deepEqual(ids(filterSongs(all, { query: 'betxoven', bucket: 'medium' })), ['moonlight', 'mutopia-1002']);
  assert.equal(filterSongs(all, { query: 'bax', bucket: 'all' }).length, 3);
  assert.equal(filterSongs(all).length, all.length);
  assert.deepEqual(ids(playlist(all, { query: 'bax', bucket: 'long' })), ['mutopia-1004']);
  assert.equal(playlist(all, { query: 'yoq-narsa', bucket: 'all' }), all, 'bo`sh filtr — butun ro`yxat');
});

test('nextSong: keyingisi, oxiridan keyin boshiga; noma`lum/tashlangan — birinchisi', () => {
  const all = allSongs();
  assert.equal(nextSong(all, all[0].id), all[1].id);
  assert.equal(nextSong(all, all.at(-1).id), all[0].id);
  assert.equal(nextSong(all, DROPPED_ID), all[0].id);
  assert.equal(nextSong(all, 'nope'), all[0].id);
  const bax = filterSongs(all, { query: 'bax' });
  assert.equal(nextSong(bax, 'mutopia-1004'), 'bach');
  assert.equal(nextSong(bax, 'fur-elise'), 'bach', 'filtrdan tashqaridagi joriy — birinchisi');
  assert.equal(nextSong([], 'bach'), null);
});

test('randomSong: >1 bo`lsa hech qachon joriysi emas; rnd chegaralari', () => {
  const all = allSongs();
  for (const r of [0, 0.25, 0.5, 0.999999, 1]) {
    for (const s of all) {
      const id = randomSong(all, s.id, () => r);
      assert.ok(id && id !== s.id, `${s.id} → ${id} (r=${r})`);
    }
  }
  assert.equal(randomSong(all, 'bach', () => 0), all.find((s) => s.id !== 'bach').id);
  assert.equal(randomSong([findSong('bach')], 'bach'), 'bach', 'bitta kuy — o`zi');
  assert.equal(randomSong([], 'bach'), null);
  const seen = new Set();
  for (let i = 0; i < 400; i++) seen.add(randomSong(all, 'bach'));
  assert.ok(!seen.has('bach'));
  assert.equal(seen.size, all.length - 1);
});

test('formatDuration: m:ss, 1 soatdan h:mm:ss, noma`lum — bo`sh', () => {
  assert.equal(formatDuration(0), '0:00');
  assert.equal(formatDuration(65), '1:05');
  assert.equal(formatDuration(1799.6), '30:00');
  assert.equal(formatDuration(3599), '59:59');
  assert.equal(formatDuration(3600), '1:00:00');
  assert.equal(formatDuration(3725), '1:02:05');
  assert.equal(formatDuration(null), '');
  assert.equal(formatDuration(NaN), '');
});
