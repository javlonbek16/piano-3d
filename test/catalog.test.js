// Mutopia katalogi (tools/fetch-mutopia.mjs → src/songs/catalog.json, public/midi/mutopia/, docs/licenses.md 5.1)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { parseLicenses } from '../src/ui/licensesData.js';
import { fromCatalog, scaleSongTempo } from '../src/songs/library.js';
import { MIDI_MAX_BYTES, MIDI_MAX_NOTES, SONG_MAX_SECONDS } from '../src/config.js';
import {
  validateMidi,
  mapLicence,
  clean,
  duplicatesLibrary,
  selectPieces,
  updateLicensesMd,
  EXISTING_IDS,
  TOTAL_MAX_BYTES,
  readZipMidis,
  concatMidis,
  pickZipParts,
  TEMPO_FIX,
} from '../tools/fetch-mutopia.mjs';
import { deflateRawSync } from 'node:zlib';

/** Test uchun minimal zip yozuvchi (method 8) */
function makeZip(files) {
  const locals = [];
  const central = [];
  let offset = 0;
  for (const [name, data, fakeSize] of files) {
    const comp = deflateRawSync(data);
    const n = Buffer.from(name, 'latin1');
    const lh = Buffer.alloc(30);
    lh.writeUInt32LE(0x04034b50, 0);
    lh.writeUInt16LE(8, 8);
    lh.writeUInt32LE(comp.length, 18);
    lh.writeUInt32LE(fakeSize ?? data.length, 22);
    lh.writeUInt16LE(n.length, 26);
    const ch = Buffer.alloc(46);
    ch.writeUInt32LE(0x02014b50, 0);
    ch.writeUInt16LE(8, 10);
    ch.writeUInt32LE(comp.length, 20);
    ch.writeUInt32LE(fakeSize ?? data.length, 24);
    ch.writeUInt16LE(n.length, 28);
    ch.writeUInt32LE(offset, 42);
    locals.push(lh, n, comp);
    central.push(ch, n);
    offset += 30 + n.length + comp.length;
  }
  const cd = Buffer.concat(central);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(files.length, 8);
  eocd.writeUInt16LE(files.length, 10);
  eocd.writeUInt32LE(cd.length, 12);
  eocd.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, cd, eocd]);
}

const root = new URL('../', import.meta.url);
const CATALOG = JSON.parse(readFileSync(new URL('src/songs/catalog.json', root), 'utf8'));
const MD = readFileSync(new URL('docs/licenses.md', root), 'utf8');
const KEYS = ['id', 'title', 'composer', 'composerKey', 'opus', 'durationS', 'tempoScale', 'notes', 'license', 'licenseUrl', 'maintainer', 'sourceUrl', 'file', 'bytes'];
const num = (e) => Number(e.id.slice('mutopia-'.length));

test('katalog: sxema, noyob id, faqat PD / CC BY / CC BY-SA, CC uchun maintainer majburiy', () => {
  assert.ok(Array.isArray(CATALOG) && CATALOG.length >= 100, `kuylar: ${CATALOG.length}`);
  assert.equal(new Set(CATALOG.map((e) => e.id)).size, CATALOG.length);
  for (const e of CATALOG) {
    assert.deepEqual(Object.keys(e), KEYS, e.id);
    assert.match(e.id, /^mutopia-[1-9]\d*$/);
    const n = num(e);
    assert.ok(!EXISTING_IDS.has(n), `${e.id} kutubxonada bor`);
    assert.equal(e.file, `/midi/mutopia/${n}.mid`);
    assert.equal(e.sourceUrl, `https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=${n}`);
    for (const k of ['title', 'composer', 'composerKey']) assert.ok(typeof e[k] === 'string' && e[k].trim(), `${e.id}.${k}`);
    for (const k of ['title', 'composer', 'opus', 'maintainer']) assert.doesNotMatch(e[k], /[|<>\u0000-\u001f]/, `${e.id}.${k}`);
    assert.match(e.composerKey, /^[A-Za-z-]+$/);
    assert.match(e.license, /^(Public Domain|CC BY(-SA)? \d\.\d)$/, e.id);
    assert.doesNotMatch(e.license, /NC|ND/);
    if (e.license === 'Public Domain') assert.equal(e.licenseUrl, null);
    else {
      const [, sa, v] = /^CC BY(-SA)? (\d\.\d)$/.exec(e.license);
      assert.equal(e.licenseUrl, `https://creativecommons.org/licenses/by${sa ? '-sa' : ''}/${v}/`);
      assert.ok(e.maintainer.trim(), `${e.id}: CC — maintainer majburiy`);
    }
    assert.ok(Number.isInteger(e.durationS) && e.durationS >= 30 && e.durationS <= SONG_MAX_SECONDS, `${e.id}: ${e.durationS}`);
    assert.ok(Number.isInteger(e.notes) && e.notes > 0 && e.notes <= MIDI_MAX_NOTES, `${e.id}: ${e.notes}`);
    assert.ok(Number.isInteger(e.bytes) && e.bytes > 0 && e.bytes <= MIDI_MAX_BYTES, `${e.id}: ${e.bytes}`);
  }
});

test('katalog: tartib barqaror (bastakor → nom → id), bastakordan ≤ 20, bitta bastakor bitta yozilishda', () => {
  for (let i = 1; i < CATALOG.length; i++) {
    const a = CATALOG[i - 1];
    const b = CATALOG[i];
    const ok = a.composer < b.composer || (a.composer === b.composer && (a.title < b.title || (a.title === b.title && num(a) < num(b))));
    assert.ok(ok, `${a.id} → ${b.id}`);
  }
  const per = new Map();
  const nameOf = new Map();
  for (const e of CATALOG) {
    per.set(e.composer, (per.get(e.composer) ?? 0) + 1);
    assert.equal(nameOf.get(e.composerKey) ?? e.composer, e.composer, e.composerKey);
    nameOf.set(e.composerKey, e.composer);
  }
  for (const [c, n] of per) assert.ok(n <= 20, `${c}: ${n}`);
  for (const [key, name] of [['BachJS', 'Bax'], ['BeethovenLv', 'Betxoven'], ['MozartWA', 'Motsart'], ['ChopinFF', 'Shopen'], ['SatieE', 'Sati'], ['JoplinS', 'Joplin']]) {
    if (nameOf.has(key)) assert.equal(nameOf.get(key), name, 'mavjud kuylar bilan bir xil guruh');
  }
});

test('katalog: uzun asarlar (team-lead 30.12) — ≥ 40 % > 5 daq, 10–15 ta > 10 daq', () => {
  const long5 = CATALOG.filter((e) => e.durationS > 300).length;
  const long10 = CATALOG.filter((e) => e.durationS > 600).length;
  assert.ok(long5 >= 0.4 * CATALOG.length, `>5 daq: ${long5}/${CATALOG.length}`);
  assert.ok(long10 >= 10 && long10 <= 15, `>10 daq: ${long10}`);
});

test('fayllar: har biri bor, hajmi katalogdagidek, yetim fayl yo`q, jami ≤ 10 MB', () => {
  const dir = new URL('public/midi/mutopia/', root);
  const files = readdirSync(dir).filter((f) => !f.startsWith('.'));
  assert.deepEqual(files.sort(), CATALOG.map((e) => `${num(e)}.mid`).sort());
  let total = 0;
  for (const e of CATALOG) {
    const size = statSync(new URL(`public${e.file}`, root)).size;
    assert.equal(size, e.bytes, e.id);
    total += size;
  }
  assert.ok(total <= TOTAL_MAX_BYTES, `jami ${total}`);
});

test('fayllar: loyiha parseri bilan o`qiladi — drum yo`q, 21..108, notalar soni va (tempoScale bilan) davomiylik katalogdagidek', async () => {
  for (const e of CATALOG) {
    const v = await validateMidi(readFileSync(new URL(`public${e.file}`, root)));
    assert.ok(v.ok, `${e.id}: ${v.reason}`);
    assert.equal(v.notes, e.notes, e.id);
    assert.equal(Math.round(v.duration / e.tempoScale), e.durationS, e.id);
    // standart 60 BPM fayl faqat qo'lda ko'rib chiqilgan bo'lsa kiradi (team-lead qarori c, 30.12)
    const n = num(e);
    if (v.defaultTempo) assert.ok(TEMPO_FIX.has(n), `${e.id}: standart tempo, TEMPO_FIX'da yo'q`);
    assert.equal(e.tempoScale, TEMPO_FIX.has(n) ? Math.round(TEMPO_FIX.get(n) * 1000) / 1000 : 1, e.id);
  }
});

test('tempoScale: fromCatalog o`tkazadi (0.25..4, aks holda yo`q), scaleSongTempo vaqtlarni bo`ladi', () => {
  const ok = { id: 'mutopia-1', title: 'X', file: '/midi/mutopia/1.mid' };
  assert.equal(fromCatalog({ ...ok, tempoScale: 2 }).tempoScale, 2);
  for (const bad of [1, 0, -1, 10, 'x', null, undefined]) assert.equal(fromCatalog({ ...ok, tempoScale: bad }).tempoScale, undefined, String(bad));
  const song = { title: 'X', notes: [{ midi: 60, time: 2, dur: 1, vel: 0.5 }, { midi: 62, time: 4, dur: 0.04, vel: 0.5 }], pedals: [{ time: 3, value: 127 }], duration: 6 };
  const fast = scaleSongTempo(song, 2);
  assert.deepEqual(fast.notes.map((n) => [n.time, n.dur]), [[1, 0.5], [2, 0.03]]);
  assert.deepEqual(fast.pedals, [{ time: 1.5, value: 127 }]);
  assert.equal(fast.duration, 3);
  assert.equal(song.notes[0].time, 2, 'asl Song o`zgarmaydi');
  assert.equal(scaleSongTempo(song, 1), song);
});

test('litsenziyalar paneli: har kuy "Kuylar: <bastakor>" guruhida, havola (Mutopia id) va litsenziya mos, ortiqcha qator yo`q', () => {
  const rows = parseLicenses(MD).filter((r) => r.group.startsWith('Kuylar: '));
  assert.equal(rows.length, CATALOG.length);
  const byUrl = new Map(rows.map((r) => [r.url, r]));
  assert.equal(byUrl.size, rows.length, 'havola takrorlanmaydi');
  for (const e of CATALOG) {
    const r = byUrl.get(e.sourceUrl);
    assert.ok(r, `${e.id}: panelda yo'q`);
    assert.equal(r.group, `Kuylar: ${e.composer}`);
    assert.equal(r.license, e.license);
    if (e.maintainer) assert.ok(r.author.includes(e.maintainer), e.id);
  }
});

test('mapLicence: PD, CC BY, CC BY-SA qabul; NC, ND, noma`lum — rad', () => {
  assert.deepEqual(mapLicence('Public Domain'), { license: 'Public Domain', licenseUrl: null });
  assert.deepEqual(mapLicence('Creative Commons Attribution 3.0'), { license: 'CC BY 3.0', licenseUrl: 'https://creativecommons.org/licenses/by/3.0/' });
  assert.deepEqual(mapLicence('Creative Commons Attribution-ShareAlike 2.5'), { license: 'CC BY-SA 2.5', licenseUrl: 'https://creativecommons.org/licenses/by-sa/2.5/' });
  for (const bad of ['Creative Commons Attribution-NonCommercial 3.0', 'Creative Commons Attribution-NoDerivs 3.0', 'Creative Commons Attribution-NonCommercial-ShareAlike 4.0', 'All rights reserved', '']) {
    assert.equal(mapLicence(bad), null, bad);
  }
});

test('clean: teg, entity (ikki marta kodlangan ham), `|` va boshqaruv belgilari olib tashlanadi', () => {
  assert.equal(clean('Breitkopf &amp;amp; H&#228;rtel'), 'Breitkopf & Härtel');
  assert.equal(clean('<b>A</b> | B\n\tC &lt;script&gt;'), 'A B C script');
  assert.equal(clean('x'.repeat(500)).length, 160);
});

test('duplicatesLibrary: kutubxonadagi kuyning boshqa nashri kirmaydi', () => {
  assert.ok(duplicatesLibrary('BeethovenLv', 'Für Elise', 'WoO 59'));
  assert.ok(duplicatesLibrary('MozartWA', 'Rondo Alla Turca', 'KV 331'));
  assert.ok(duplicatesLibrary('ChopinFF', 'Nocturne', 'Op. 9, No. 2'));
  assert.ok(duplicatesLibrary('JoplinS', 'The Entertainer', ''));
  assert.ok(!duplicatesLibrary('ChopinFF', 'Nocturne', 'Op. 9, No. 1'));
  assert.ok(!duplicatesLibrary('BeethovenLv', 'Sonata No. 8 (Pathétique)', 'Op. 13'));
});

test('selectPieces: deterministik, 10+ daqiqalilar va 5+ daqiqalilar kvotasi, byudjetda avval qisqalar chiqadi', () => {
  const cands = [];
  let id = 1;
  for (const [key, count] of [['BachJS', 40], ['ChopinFF', 40], ['BeethovenLv', 40], ['MozartWA', 40], ['SchubertF', 40], ['JoplinS', 40], ['GriegE', 40], ['LisztF', 40]]) {
    for (let i = 0; i < count; i++, id++) {
      const durationS = [60, 150, 240, 400, 520, 700, 900][i % 7];
      cands.push({ id, key, durationS, bytes: 30_000, score: (i * 7) % 5 });
    }
  }
  const a = selectPieces(cands, { target: 100 });
  const b = selectPieces([...cands].reverse(), { target: 100 });
  assert.deepEqual(a.map((c) => c.id), b.map((c) => c.id));
  assert.equal(a.length, 100);
  const long10 = a.filter((c) => c.durationS > 600).length;
  assert.ok(long10 >= 10 && long10 <= 15, `long10 ${long10}`);
  assert.ok(a.filter((c) => c.durationS > 300).length >= 45);
  // byudjet 80 kuyga yetadi — chiqarilganlar faqat qisqa (≤ 5 daq) kuylar
  const small = selectPieces(cands, { target: 100, budget: 80 * 30_000 });
  assert.equal(small.length, 80);
  const removed = a.filter((c) => !small.includes(c));
  assert.ok(removed.every((c) => c.durationS <= 300));
});

test('updateLicensesMd: qayta ishlatilsa natija o`zgarmaydi, qatorlar "Kuylar"dan keyin', () => {
  const md = '<!-- panel:start -->\n| Guruh | A | B | C | D |\n|---|---|---|---|---|\n| Kuylar | X | Y | Public Domain | — |\n| 3D modellar | M | N | O | — |\n<!-- panel:end -->\n';
  const e = [{ composer: 'Bax', title: 'Invention 1', opus: 'BWV 772', maintainer: 'Z', license: 'CC BY 4.0', sourceUrl: 'https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=1' }];
  const once = updateLicensesMd(md, e);
  assert.equal(updateLicensesMd(once, e), once);
  const rows = parseLicenses(once);
  assert.deepEqual(rows.map((r) => r.group), ['Kuylar', 'Kuylar: Bax', '3D modellar']);
  assert.equal(rows[1].title, 'Bax, Invention 1, BWV 772');
  assert.equal(rows[1].author, 'Mutopia Project, Z');
});

test('readZipMidis: faqat .mid, tabiiy tartib (2 < 10), zip-bomba (> 2 MB) rad', () => {
  const mid = readFileSync(new URL('public/midi/fur_elise.mid', root));
  const parts = readZipMidis(makeZip([['p-10.mid', mid], ['readme.txt', Buffer.from('x')], ['dir/p-2.mid', mid]]));
  assert.deepEqual(parts.map((p) => p.name), ['p-2.mid', 'p-10.mid']);
  assert.ok(parts[0].data.equals(mid));
  assert.throws(() => readZipMidis(makeZip([['big.mid', Buffer.alloc(3 * 1024 * 1024)]])), /2 MB/);
  // sarlavhada kichik hajm deb yolg'on aytilsa ham inflate 2 MB dan oshirmaydi
  assert.throws(() => readZipMidis(makeZip([['bomb.mid', Buffer.alloc(3 * 1024 * 1024), 100]])));
  assert.throws(() => readZipMidis(Buffer.from('not a zip at all, definitely not')), /EOCD/);
});

test('concatMidis: qismlar ketma-ket, notalar yo`qolmaydi, davomiylik ≈ yig`indi', async () => {
  const mid = readFileSync(new URL('public/midi/fur_elise.mid', root));
  const one = await validateMidi(mid);
  const two = await validateMidi(concatMidis([mid, mid]));
  assert.ok(two.ok, two.reason);
  assert.equal(two.notes, one.notes * 2);
  assert.ok(Math.abs(two.durationS - 2 * one.durationS) <= 3, `${two.durationS} vs ${one.durationS}`);
});

test('pickZipParts: LilyPond raqamlashi (X, X-1, ...) tartibi, nomli nusxalar va aynan takrorlar tashlanadi, 4 qo`l variantidan faqat two-hands', async () => {
  const A = readFileSync(new URL('public/midi/fur_elise.mid', root));
  const B = concatMidis([A, A]);
  const names = async (parts) => (await pickZipParts(parts.map(([name, data]) => ({ name, data })))).map((p) => p.name);
  assert.deepEqual(await names([['s-1.mid', B], ['s-allemande.mid', A], ['s.mid', A]]), ['s.mid', 's-1.mid']);
  assert.deepEqual(await names([['x-gigue.mid', A], ['x-allemande.mid', B]]), ['x-allemande.mid', 'x-gigue.mid']);
  assert.deepEqual(await names([['a.mid', A], ['b.mid', A], ['c.mid', B]]), ['a.mid', 'c.mid']);
  assert.deepEqual(await names([['k-four-hands1.mid', A], ['k-two-hands.mid', B]]), ['k-two-hands.mid']);
  await assert.rejects(names([['k-primo.mid', A], ['k-secondo.mid', B]]), /variantlar/);
});
