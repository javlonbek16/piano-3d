#!/usr/bin/env node
// Mutopia Project'dan pianino (solo) MIDI kuylarini yig'ish → public/midi/mutopia/<N>.mid, src/songs/catalog.json,
// docs/licenses.md 5.1 ("Kuylar: <bastakor>" qatorlari). Javlonbek ruxsati 30.12 (CLAUDE.local.md, REPO bo'limi).
//
//   node tools/fetch-mutopia.mjs            — kesh (.cache/mutopia/) bo'lsa undan, yo'q bo'lsa tarmoqdan
//   node tools/fetch-mutopia.mjs --offline  — faqat kesh (tarmoqqa chiqmaydi; kesh to'liq bo'lsa natija aynan bir xil)
//
// Xavfsizlik: faqat https://www.mutopiaproject.org/ (redirect ham qabul qilinmaydi), so'rovlar orasi ≥ 1.1 s.
// Yuklangan HTML/RDF/MIDI — ishonchsiz ma'lumot: hech narsa ijro etilmaydi, MIDI faqat loyihaning o'z parseri bilan
// o'qiladi, lokal fayl nomi faqat raqamli Mutopia id'dan yasaladi, matnlardan teg/`|`/boshqaruv belgilari olib tashlanadi.
// Litsenziya: faqat Public Domain, CC BY, CC BY-SA (NC/ND va noma'lum — rad).
import { mkdir, readFile, writeFile, readdir, unlink } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseMidi as parseMidiEvents, writeMidi } from 'midi-file';
import { inflateRawSync } from 'node:zlib'; // @tonejs/midi ichidagi past darajali parser (kanal tekshiruvi)
import { songFromMidi } from '../src/midi/loadSong.js';
import { parseMidi } from '../src/midi/parseMidi.js';
import { hasMidiHeader, countNoteOns } from '../src/midi/midiFile.js';
import { MIDI_MAX_BYTES, MIDI_MAX_NOTES, SONG_MAX_SECONDS } from '../src/config.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CACHE = path.join(ROOT, '.cache/mutopia');
const OUT_DIR = path.join(ROOT, 'public/midi/mutopia');
const CATALOG = path.join(ROOT, 'src/songs/catalog.json');
const LICENSES_MD = path.join(ROOT, 'docs/licenses.md');

const ORIGIN = 'https://www.mutopiaproject.org';
const UA = 'piano-3d-fetch/1.0 (personal non-commercial project; 1 request per second)';
const DELAY_MS = 1100;
const OFFLINE = process.argv.includes('--offline');

// Tanlov (team-lead 30.12, Javlonbek: "ko'proq vaqtlilardan ham yuklaylik")
export const TARGET = 150;
export const TOTAL_MAX_BYTES = 10 * 1024 * 1024;
const LONG5_S = 300; // ≥ 40 % kuy shundan uzun bo'lsin (zaxira bilan 45 % olinadi)
const LONG5_SHARE = 0.45;
export const LONG5_MIN_SHARE = 0.4; // uzun nomzod yetmasa — kuylar soni emas, qisqa kuylar kamaytiriladi
const LONG10_S = 600; // 10–15 ta shundan uzun
const LONG10_TARGET = 15;
const LONG10_PER_COMPOSER = 5;
const MIN_DURATION_S = 30;
// Kutubxonada allaqachon bor Mutopia asarlari (src/songs/library.js) — takror kirmaydi
export const EXISTING_IDS = new Set([5, 931, 276, 108, 1590, 37, 263]);
// Qo'lda tekshirib rad etilganlar (sabab bilan)
const EXCLUDE_IDS = new Map([[441, "Magnetic Rag: MIDI tempi 60 BPM — 13 daq (asli ~4 daq)"]]);

// LilyPond tempo ko'rsatilmagan partiturada MIDI'ga standart 60 BPM (chorak) yozadi — ko'p asar juda sekin chalinadi.
// Team-lead qarori (c), 30.12 (docs/decisions.md): har bir shunday fayl qo'lda ko'rib chiqildi, tempoScale = ijro
// tempi / 60 (partituradagi belgi yoki taniqli yozuvlardagi odatiy davomiylik bo'yicha). MIDI o'zgarmaydi,
// ilova vaqtlarni tempoScale'ga bo'ladi (library.js scaleSongTempo). Ro'yxatda YO'Q standart-tempo fayl — rad
// (ishonch yo'q: Bax xromatik fantaziya, Partita 6, Appassionata II, Burgmüller, Field, Haydn menuet, List 2-ballada,
// Mendelson "Inquiétude", Gnossienne 2, Skryabin etyudi — tempi bo'limlarga qarab o'zgaradi yoki asar aniqlanmadi).
export const TEMPO_FIX = new Map([
  [1480, 2.0], // Bax, BWV 1006a Gavot rondo shaklida — alla breve, yarim ≈ 60 (~3:20)
  [1476, 1.9], // Bax, BWV 1006a Prelyudiya — chorak ≈ 114 (~3:40)
  [1563, 1], // Bax, WTC I fuga h-moll — Largo, chorak ≈ 60
  [1387, 2.0], // Bax, Goldberg 10-variatsiya (fughetta, 2/2) — chorak ≈ 120
  [1404, 1.6], // Bax, Goldberg 24-variatsiya (kanon, 9/8) — nuqtali chorak ≈ 64
  [341, 1], // Chaykovskiy, Dumka op. 59 — ~9:30, standart mos
  [1778, 1.08], // Debyussi, Clair de lune — ~5:00
  [1540, 4 / 3], // Joplin regtaymlari — "Not fast", chorak ≈ 80
  [345, 4 / 3],
  [352, 4 / 3],
  [1543, 4 / 3],
  [1647, 1], // List, Consolation 3 — Lento placido, ~4:00
  [1650, 1], // List, Consolation 4 — Quasi adagio
  [1679, 1], // Mendelson, Venetsiya gondola qo'shig'i op. 19 no. 6 — Andante sostenuto
  [1741, 1], // Mendelson, Venetsiya gondola qo'shig'i op. 30 no. 6
  [1653, 3.0], // Mendelson, Skerso e-moll op. 16 no. 2 — Presto, ~2:20
  [1007, 1], // Motsart, K 545 II — Andante, chorak ≈ 60
  [38, 1], // Sati, Gymnopédie 2 — Lent
  [39, 1], // Sati, Gymnopédie 3 — Lent et grave
  [422, 1], // Shopen, 4-ballada — ~12 daq, standart mos
  [1682, 1.4], // Shopen, mazurka op. 33 no. 1 — Mesto
  [1687, 1.4], // Shopen, mazurka op. 6 no. 1
]);

// key — Mutopia bastakor kodi; name — UI nomi (mavjud 11 kuy bilan aynan bir xil yozilish); max — ko'pi bilan (≤ 20);
// famous — mashhur asarlar (nom/opus bo'yicha), tanlovda ustun
const COMPOSERS = [
  { key: 'BachJS', name: 'Bax', max: 20, famous: /invention|sinfonia|goldberg|partita|french suite|english suite|italian concerto|chromatic fantasia|toccata|prelude|fugue|BWV 9(88|71|03)/i },
  { key: 'BeethovenLv', name: 'Betxoven', max: 20, famous: /path[ée]tique|appassionata|waldstein|tempest|moonlight|les adieux|op\.? ?(13|27|31|53|57|81a?|90|101|109|110|111)\b|bagatelle|rondo a capriccio|variations|ecossaise/i },
  { key: 'ChopinFF', name: 'Shopen', max: 20, famous: /ballade|scherzo|polonaise|fantais|fantasy|impromptu|nocturne|waltz|valse|mazurka|[ée]tude|prelude|berceuse|barcarolle|sonata/i },
  { key: 'MozartWA', name: 'Motsart', max: 15, famous: /sonata|fantasia|fantasy|rondo|variations|K\.? ?(330|331|332|333|397|475|485|511|545|570|576)\b|KV ?(330|331|332|333|397|475|485|511|545|570|576)\b|minuet/i },
  { key: 'SchubertF', name: 'Shubert', max: 15, famous: /impromptu|moment|sonata|wanderer|klavierst|ecossaise|waltz|D\.? ?(899|935|780|946|958|959|960|664|784)\b/i },
  { key: 'SchumannR', name: 'Shuman', max: 12, famous: /kinderszenen|tr[äa]umerei|album f[üu]r die jugend|album for the young|carnaval|papillons|arabeske|kreisleriana|fantasiest|waldszenen|novellet|sonata|toccata|op\.? ?(15|68|9|2|18|12|16|82|21)\b/i },
  { key: 'Mendelssohn-BartholdyF', name: 'Mendelson', max: 12, famous: /lieder ohne worte|songs without words|rondo capriccioso|variations s[ée]rieuses|fantasy|fantasia|prelude|scherzo|spinning|venetian/i },
  { key: 'LisztF', name: 'List', max: 8, famous: /consolation|liebestraum|hungarian rhapsody|rhapsodie|ann[ée]es|sonetto|petrarca|campanella|un sospiro|[ée]tude|valse|ballade/i },
  { key: 'BrahmsJ', name: 'Brams', max: 8, famous: /intermezz|rhapsod|ballade|capriccio|waltz|walzer|variations|klavierst|op\.? ?(10|39|79|116|117|118|119)\b/i },
  { key: 'GriegE', name: 'Grig', max: 10, famous: /lyric|lyrische|wedding|butterfly|papillon|march of the trolls|notturno|holberg|ballade|sonata|arietta|to spring|v[åa]ren/i },
  { key: 'SatieE', name: 'Sati', max: 6, famous: /gymnop|gnossienne|je te veux|pi[èe]ces froides|sarabande/i },
  { key: 'JoplinS', name: 'Joplin', max: 12, famous: /maple leaf|elite syncopations|solace|easy winners|pine apple|ragtime dance|gladiolus|bethena|weeping willow|peacherine|rag/i },
  { key: 'DebussyC', name: 'Debyussi', max: 8, famous: /arabesque|clair de lune|bergamasque|r[êe]verie|golliwog|children|pr[ée]lude|fille aux cheveux|valse romantique|ballade|danse|nocturne|images|estampes|pour le piano/i },
  { key: 'TchaikovskyPI', name: 'Chaykovskiy', max: 8, famous: /seasons|saisons|album|june|barcarolle|troika|october|chanson triste|humoresque|dumka|nocturne/i },
  { key: 'HaydnFJ', name: 'Gaydn', max: 6, famous: /sonata|variations|andante|fantasia/i },
  { key: 'HandelGF', name: 'Gendel', max: 5, famous: /suite|harmonious blacksmith|passacaglia|chaconne|sarabande/i },
  { key: 'ScarlattiD', name: 'Skarlatti', max: 6, famous: /sonata|K\.? ?\d+/i },
  { key: 'ClementiM', name: 'Klementi', max: 4, famous: /sonatin|sonata|gradus/i },
  { key: 'FieldJ', name: 'Fild', max: 4, famous: /nocturne/i },
  { key: 'AlbenizIMF', name: 'Albenis', max: 4, famous: /asturias|tango|espa[ñn]a|suite espa|granada|sevilla|malague/i },
  { key: 'GranadosE', name: 'Granados', max: 3, famous: /danza|goyescas|espa[ñn]ola|valses/i },
  { key: 'MussorgskyM', name: 'Musorgskiy', max: 3, famous: /pictures|promenade|tableaux|gnomus|old castle/i },
  { key: 'RachmaninoffS', name: 'Raxmaninov', max: 3, famous: /prelude|pr[ée]lude|morceaux|elegie|polichinelle|moment/i },
  { key: 'ScriabinA', name: 'Skryabin', max: 3, famous: /prelude|[ée]tude|sonata|poem/i },
  { key: 'BurgmullerJFF', name: 'Burgmyuller', max: 4, famous: /arabesque|ballade|la chevaleresque|tarentelle|pastorale|op\.? ?100/i },
  { key: 'CouperinF', name: 'Kuperen', max: 2, famous: /barricades|baricades|tic-toc|soeur monique|ordre/i },
  { key: 'RameauJP', name: 'Ramo', max: 2, famous: /tambourin|poule|gavotte|rappel des oiseaux|sauvages/i },
  { key: 'GottschalkLM', name: 'Gotshalk', max: 3, famous: /banjo|bamboula|souvenir|dying poet|savane|manchega/i },
  { key: 'FaureG', name: 'Fore', max: 2, famous: /nocturne|barcarolle|impromptu|romance/i },
  { key: 'DvorakA', name: 'Dvorjak', max: 2, famous: /humoresque|humoreske|waltz|dumka/i },
  { key: 'CzernyC', name: 'Cherni', max: 2, famous: /variations|sonata|toccata/i },
  { key: 'KuhlauF', name: 'Kulau', max: 2, famous: /sonatin/i },
];
const BY_KEY = new Map(COMPOSERS.map((c) => [c.key, c]));
// Uzun janrlar — sonata qismlari, ballada, skerso, polonez, fantaziya, rapsodiya, variatsiyalar, syuita/partita...
const LONG_GENRE = /sonat[ae]|ballade|scherzo|polonaise|fantas|rhapsod|variation|suite|partita|impromptu|toccata|rondo|concerto|carnaval|kreisleriana|goldberg|novellet|nocturne|polonez|grande valse/i;
const NOT_SOLO = /hand|duet|duo|voice|violin|viola|flute|cello|orchestra|pianos|four|choir|guitar|organ|soprano|tenor|bass|trumpet|horn|clarinet|oboe|ensemble|strings/i;

// ───── yordamchilar ─────
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const sha1 = (s) => createHash('sha1').update(s).digest('hex');

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
/** HTML/XML parchasi → xavfsiz bir qatorli matn (teg, `|`, `<>`, boshqaruv belgilari yo'q, ≤ 160 belgi) */
export function clean(s) {
  let t = String(s ?? '').replace(/<[^>]*>/g, ' ');
  for (let k = 0; k < 2; k++) {
    // Mutopia RDF'da ikki marta kodlangan "&amp;amp;" uchraydi
    t = t.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e) => {
      if (e[0] === '#') {
        const cp = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
        return cp > 31 && cp < 0x110000 ? String.fromCodePoint(cp) : ' ';
      }
      return ENTITIES[e.toLowerCase()] ?? m;
    });
  }
  return t
    .replace(/[\u0000-\u001f\u007f-\u009f|<>`]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 160)
    .trim();
}

/** Mutopia litsenziya matni → { license, licenseUrl } yoki null (NC/ND/noma'lum — rad) */
export function mapLicence(text) {
  const t = clean(text);
  if (/^public domain$/i.test(t)) return { license: 'Public Domain', licenseUrl: null };
  const m = /^creative commons attribution(-sharealike)? (\d\.\d)$/i.exec(t);
  if (!m) return null;
  const sa = Boolean(m[1]);
  return {
    license: `CC BY${sa ? '-SA' : ''} ${m[2]}`,
    licenseUrl: `https://creativecommons.org/licenses/by${sa ? '-sa' : ''}/${m[2]}/`,
  };
}

const isMutopiaUrl = (u) => {
  try {
    const x = new URL(u);
    return x.origin === ORIGIN && !x.username && !x.password;
  } catch {
    return false;
  }
};

let lastRequest = 0;
/** GET (kesh bilan). 200 bo'lmasa — null (kesh ham "yo'q" deb eslab qoladi: qayta ishga tushirish bir xil bo'lsin) */
async function get(url, maxBytes) {
  if (!isMutopiaUrl(url)) throw new Error(`ruxsat yo'q: ${url}`);
  const file = path.join(CACHE, sha1(url));
  if (existsSync(file)) return readFile(file);
  if (existsSync(`${file}.none`)) return null;
  if (OFFLINE) throw new Error(`--offline: keshda yo'q ${url}`);
  for (let attempt = 0; ; attempt++) {
    const wait = lastRequest + DELAY_MS - Date.now();
    if (wait > 0) await sleep(wait);
    lastRequest = Date.now();
    try {
      const res = await fetch(url, { redirect: 'manual', headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(30_000) });
      lastRequest = Date.now();
      if (res.status !== 200) {
        await res.body?.cancel();
        if (res.status >= 500 && attempt < 1) continue;
        await writeFile(`${file}.none`, `${res.status} ${url}\n`);
        return null;
      }
      const len = Number(res.headers.get('content-length'));
      if (len > maxBytes) {
        await res.body?.cancel();
        await writeFile(`${file}.none`, `too-big ${len} ${url}\n`);
        return null;
      }
      const buf = Buffer.from(await res.arrayBuffer());
      if (buf.length > maxBytes) {
        await writeFile(`${file}.none`, `too-big ${buf.length} ${url}\n`);
        return null;
      }
      await writeFile(file, buf);
      return buf;
    } catch (err) {
      if (attempt >= 1) throw new Error(`${url}: ${err.message}`);
      await sleep(5000);
    }
  }
}

// ───── katalog ro'yxati (make-table.cgi) ─────
/** Bitta natija bloki → nomzod yoki null */
export function parseListingBlock(block) {
  const cells = [...block.matchAll(/<td>([\s\S]*?)<\/td>/g)].map((m) => m[1]);
  const id = Number(/piece-info\.cgi\?id=(\d+)"/.exec(block)?.[1]);
  if (!Number.isInteger(id) || id <= 0 || cells.length < 12) return null;
  const mid = /href="(https:\/\/www\.mutopiaproject\.org\/ftp\/[A-Za-z0-9_\-./]+?\.mid)"/.exec(block)?.[1] ?? null;
  const zip = /href="(https:\/\/www\.mutopiaproject\.org\/ftp\/[A-Za-z0-9_\-./]+?-mids\.zip)"/.exec(block)?.[1] ?? null;
  const area = /href="(https:\/\/www\.mutopiaproject\.org\/ftp\/[A-Za-z0-9_\-./]+\/)">Appropriate FTP area/.exec(block)?.[1] ?? null;
  return {
    id,
    title: clean(cells[0]),
    opus: clean(cells[2]),
    instrument: clean(cells[4]).replace(/^for\s+/i, ''),
    licenceText: clean(cells[9]),
    mid: mid && !mid.includes('..') ? mid : null,
    zip: !mid && zip && !zip.includes('..') ? zip : null, // ko'p qismli asar: qismlar bitta MIDI'ga birlashtiriladi
    area: area && !area.includes('..') ? area : null,
  };
}

// Barokko klavir asarlari (Bax syuita/partita/Goldberg...) Mutopia'da ko'pincha "for Harpsichord" — pianinoda chalinadi
const BAROQUE = new Set(['BachJS', 'HandelGF', 'ScarlattiD', 'CouperinF', 'RameauJP']);

async function listComposer(key) {
  const out = [];
  const ids = new Set();
  for (const instrument of BAROQUE.has(key) ? ['Piano', 'Harpsichord'] : ['Piano']) {
    for (const c of await listComposerInstrument(key, instrument)) {
      if (ids.has(c.id)) continue;
      ids.add(c.id);
      out.push(c);
    }
  }
  return out;
}

async function listComposerInstrument(key, instrument) {
  const out = [];
  for (let start = 0; start < 3000; start += 10) {
    const q = `Composer=${encodeURIComponent(key)}&Instrument=${instrument}&solo=1${start ? `&startat=${start}` : ''}`;
    const html = (await get(`${ORIGIN}/cgibin/make-table.cgi?${q}`, 2 * 1024 * 1024))?.toString('utf8') ?? '';
    const blocks = html.split('class="table-bordered result-table"').slice(1);
    for (const b of blocks) {
      const c = parseListingBlock(b);
      if (c) out.push(c);
    }
    if (!blocks.length || !html.includes(`startat=${start + 10}&`)) break;
  }
  return out;
}

// ───── tekshiruv (loyihaning o'z parseri va limitlari) ─────
/** MIDI baytlari → { ok: true, durationS, notes, merged } | { ok: false, reason } */
// ───── ko'p qismli asarlar (-mids.zip) ─────
const ZIP_MAX_BYTES = 8 * 1024 * 1024;
const ZIP_MAX_ENTRIES = 64;
const naturalCmp = (a, b) => {
  const re = /(\d+)|(\D+)/g;
  const pa = a.match(re) ?? [];
  const pb = b.match(re) ?? [];
  for (let i = 0; i < Math.min(pa.length, pb.length); i++) {
    const x = pa[i];
    const y = pb[i];
    if (x === y) continue;
    if (/^\d/.test(x) && /^\d/.test(y)) return Number(x) - Number(y) || (x < y ? -1 : 1);
    return x < y ? -1 : 1;
  }
  return pa.length - pb.length;
};

/**
 * Ishonchsiz zip → [{ name, data }] faqat .mid yozuvlar, nom bo'yicha tabiiy tartibda.
 * Nomlar faylga yozilmaydi (faqat tartib uchun). Har yozuv ≤ 2 MB (inflate maxOutputLength — zip-bomba ushlanadi).
 */
export function readZipMidis(zip) {
  const b = Buffer.from(zip);
  let eocd = -1;
  for (let i = b.length - 22; i >= Math.max(0, b.length - 22 - 65535); i--) {
    if (b.readUInt32LE(i) === 0x06054b50) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) throw new Error('zip: EOCD yo\'q');
  const count = b.readUInt16LE(eocd + 10);
  let p = b.readUInt32LE(eocd + 16);
  if (count > ZIP_MAX_ENTRIES) throw new Error('zip: yozuv ko\'p');
  const out = [];
  for (let k = 0; k < count; k++) {
    if (p + 46 > b.length || b.readUInt32LE(p) !== 0x02014b50) throw new Error('zip: markaziy katalog buzilgan');
    const method = b.readUInt16LE(p + 10);
    const csize = b.readUInt32LE(p + 20);
    const usize = b.readUInt32LE(p + 24);
    const nlen = b.readUInt16LE(p + 28);
    const elen = b.readUInt16LE(p + 30);
    const clen = b.readUInt16LE(p + 32);
    const local = b.readUInt32LE(p + 42);
    const name = b.toString('latin1', p + 46, p + 46 + nlen);
    p += 46 + nlen + elen + clen;
    if (!/\.mid$/i.test(name) || name.endsWith('/')) continue;
    if (usize > MIDI_MAX_BYTES) throw new Error('zip: yozuv > 2 MB');
    if (local + 30 > b.length || b.readUInt32LE(local) !== 0x04034b50) throw new Error('zip: lokal sarlavha buzilgan');
    const start = local + 30 + b.readUInt16LE(local + 26) + b.readUInt16LE(local + 28);
    if (start + csize > b.length) throw new Error('zip: yozuv fayldan tashqarida');
    const raw = b.subarray(start, start + csize);
    let data;
    if (method === 0) data = Buffer.from(raw);
    else if (method === 8) data = inflateRawSync(raw, { maxOutputLength: MIDI_MAX_BYTES });
    else throw new Error(`zip: usul ${method}`);
    out.push({ name: name.split('/').pop(), data });
  }
  return out.sort((x, y) => naturalCmp(x.name, y.name));
}

/**
 * Qismlar (MIDI baytlari) → bitta type-1 MIDI: qismlar ketma-ket, orasida 1 chorak pauza. Notalar o'zgarmaydi.
 * PPQ birinchi qismdan; boshqalari masshtablanadi. Har qism boshida tempo (qismda 0-tickda bo'lmasa 120 BPM) va pedal 0.
 */
export function concatMidis(parts) {
  const parsed = parts.map((d) => parseMidiEvents(new Uint8Array(d)));
  if (!parsed.length || parsed.some((m) => !m.header.ticksPerBeat)) throw new Error('SMPTE vaqt yoki qism yo\'q');
  const tpb = parsed[0].header.ticksPerBeat;
  const nTracks = Math.max(...parsed.map((m) => m.tracks.length));
  const tracks = Array.from({ length: nTracks }, () => []);
  let offset = 0;
  for (const m of parsed) {
    const scale = tpb / m.header.ticksPerBeat;
    let end = 0;
    let tempoAtZero = false;
    const shifted = m.tracks.map((track) => {
      let abs = 0;
      const evs = [];
      for (const e of track) {
        abs += e.deltaTime;
        const t = Math.round(abs * scale);
        end = Math.max(end, t);
        if (e.type === 'endOfTrack') continue;
        if (e.type === 'setTempo' && t === 0) tempoAtZero = true;
        evs.push({ ...e, abs: offset + t });
      }
      return evs;
    });
    // chegaradagi boshqaruv hodisalari qismning o'z hodisalaridan oldin turadi
    tracks[0].push({ type: 'controller', channel: 0, controllerType: 64, value: 0, abs: offset });
    if (!tempoAtZero) tracks[0].push({ type: 'setTempo', meta: true, microsecondsPerBeat: 500000, abs: offset });
    shifted.forEach((evs, i) => tracks[i].push(...evs));
    offset += end + tpb;
  }
  const outTracks = tracks.map((evs) => {
    const sorted = evs.map((e, i) => ({ e, i })).sort((a, b) => a.e.abs - b.e.abs || a.i - b.i);
    let prev = 0;
    const out = sorted.map(({ e }) => {
      const { abs, ...rest } = e;
      const ev = { ...rest, deltaTime: abs - prev };
      prev = abs;
      return ev;
    });
    out.push({ deltaTime: 0, meta: true, type: 'endOfTrack' });
    return out;
  });
  return Buffer.from(writeMidi({ header: { format: 1, numTracks: nTracks, ticksPerBeat: tpb }, tracks: outTracks }));
}

// Syuita/partita qismlarining an'anaviy tartibi (faqat nomli fayllar bo'lsa ishlatiladi)
const DANCES = ['ouverture', 'overture', 'praeludium', 'prelude', 'preludio', 'sinfonia', 'fantasia', 'toccata', 'allemande', 'courante', 'corrente', 'sarabande', 'aria', 'air', 'gavotte', 'gavotta', 'polonaise', 'menuet', 'minuet', 'trio', 'bourree', 'loure', 'passepied', 'rondeau', 'capriccio', 'burlesca', 'scherzo', 'gigue', 'giga'];
const danceIndex = (name) => DANCES.findIndex((d) => name.toLowerCase().includes(d));

/**
 * Zip qismlarini tanlash va tartiblash (Mutopia zip'larida bitta qism ko'pincha ikki nusxada: nomli va raqamli):
 * 1) "four-hands"/"primo"/"secondo" variantlari — faqat "two-hands" olinadi (bo'lmasa zip rad);
 * 2) LilyPond raqamlashi X.mid (1-qism), X-1.mid, X-2.mid... — eng katta shunday guruh bo'lsa faqat u, shu tartibda;
 * 3) aks holda: hammasi nomli raqs bo'lsa — syuita tartibi, bo'lmasa nom bo'yicha tabiiy tartib;
 * 4) davomiyligi va notalar soni AYNAN bir xil qism (nusxa) tashlanadi.
 */
export async function pickZipParts(parts) {
  if (parts.some((p) => /hands|primo|secondo/i.test(p.name))) {
    const solo = parts.filter((p) => /two-hands|2-hands/i.test(p.name));
    if (solo.length === 1) return solo;
    throw new Error('variantlar');
  }
  const groups = new Map();
  for (const p of parts) {
    const m = /^(.*)-(\d+)\.mid$/i.exec(p.name);
    if (!m) continue;
    if (!groups.has(m[1])) groups.set(m[1], []);
    groups.get(m[1]).push({ p, k: Number(m[2]) });
  }
  let best = null;
  for (const [stem, list] of groups) {
    const base = parts.find((p) => p.name === `${stem}.mid`);
    const all = base ? [{ p: base, k: 0 }, ...list] : list;
    if (all.length >= 2 && (!best || all.length > best.all.length || (all.length === best.all.length && stem < best.stem))) best = { stem, all };
  }
  let ordered;
  if (best) ordered = best.all.sort((x, y) => x.k - y.k).map((x) => x.p);
  else if (parts.every((p) => danceIndex(p.name) >= 0)) ordered = [...parts].sort((x, y) => danceIndex(x.name) - danceIndex(y.name) || naturalCmp(x.name, y.name));
  else ordered = [...parts].sort((x, y) => naturalCmp(x.name.replace(/\.mid$/i, ''), y.name.replace(/\.mid$/i, '')));
  const seen = new Set();
  const out = [];
  for (const p of ordered) {
    const v = await validateMidi(p.data);
    const key = v.ok ? `${v.durationS}/${v.notes}` : p.name;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(p);
  }
  return out;
}

export async function validateMidi(buf) {
  if (!buf || !buf.length) return { ok: false, reason: 'empty' };
  if (buf.length > MIDI_MAX_BYTES) return { ok: false, reason: 'size' };
  if (!hasMidiHeader(buf)) return { ok: false, reason: 'header' };
  if (countNoteOns(buf) > MIDI_MAX_NOTES) return { ok: false, reason: 'notes-limit' };
  const ab = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
  // 10-kanal (zarbli) notalar — pianino kuyi emas (type-0 ko'p kanalli fayl ham shu yerda ushlanadi)
  let defaultTempo = false;
  try {
    const ev = parseMidiEvents(new Uint8Array(ab));
    const tempos = ev.tracks.flat().filter((e) => e.type === 'setTempo').map((e) => e.microsecondsPerBeat);
    defaultTempo = tempos.length > 0 && tempos.every((t) => t === 1_000_000); // faqat LilyPond standarti 60 BPM
    for (const track of ev.tracks) {
      for (const e of track) if (e.type === 'noteOn' && e.velocity > 0 && e.channel === 9) return { ok: false, reason: 'drums' };
    }
  } catch {
    return { ok: false, reason: 'parse' };
  }
  let raw;
  try {
    raw = await parseMidi(ab.slice(0));
  } catch {
    return { ok: false, reason: 'parse' };
  }
  if (raw.notes.some((n) => !(n.midi >= 21 && n.midi <= 108))) return { ok: false, reason: 'range' };
  const warn = console.warn;
  let merged = 0;
  console.warn = (msg) => {
    const m = /(\d+) ta takror nota birlashtirildi/.exec(String(msg));
    if (m) merged += Number(m[1]);
  };
  try {
    const song = await songFromMidi(ab.slice(0), 'x', { maxNotes: MIDI_MAX_NOTES });
    if (!(song.duration <= SONG_MAX_SECONDS)) return { ok: false, reason: 'long' };
    return { ok: true, durationS: Math.round(song.duration), duration: song.duration, notes: song.notes.length, merged, defaultTempo };
  } catch (err) {
    return { ok: false, reason: err.reason ?? 'parse' };
  } finally {
    console.warn = warn;
  }
}

// ───── tanlov ─────
const norm = (s) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
/** Kutubxonadagi kuyning boshqa nashri (masalan Für Elise'ning ikkinchi tersuvi) — kirmaydi */
export function duplicatesLibrary(key, title, opus) {
  const t = norm(`${title} ${opus}`);
  if (key === 'BeethovenLv') return /fur elise|woo 59/.test(t) || (/op 27 no 2/.test(t) && /1|adagio|moonlight/.test(t) && !/2nd|3rd|allegretto|presto/.test(t));
  if (key === 'MozartWA') return /alla turca|turkish/.test(t) || (/\bk ?v? ?331\b/.test(t) && /3|rondo/.test(t));
  if (key === 'ChopinFF') return /op 9 no 2/.test(t);
  if (key === 'SatieE') return /gymnopedie/.test(t) && /\b1\b|no 1|premiere/.test(t);
  if (key === 'JoplinS') return /entertainer/.test(t);
  if (key === 'BachJS') return /bwv 846\b/.test(t);
  return false;
}

const titleScore = (c) => {
  const comp = BY_KEY.get(c.key);
  const s = `${c.title} ${c.opus}`;
  return (comp.famous.test(s) ? 3 : 0) + (LONG_GENRE.test(s) ? 2 : 0);
};
const durationScore = (d) => (d < 45 ? -4 : d < 120 ? -1 : d < LONG5_S ? 0 : d < LONG10_S ? 2 : d <= 1800 ? 3 : 1);
const byScore = (a, b) => b.score - a.score || a.id - b.id;

/** Deterministik tanlov: avval 10+ daqiqalilar, keyin 5+ daqiqalilar, keyin qolgani; so'ng hajm byudjeti */
export function selectPieces(cands, { target = TARGET, budget = TOTAL_MAX_BYTES } = {}) {
  const sorted = [...cands].sort(byScore);
  const picked = [];
  const perComposer = new Map();
  const long10PerComposer = new Map();
  const cap = (c) => (perComposer.get(c.key) ?? 0) < BY_KEY.get(c.key).max;
  const take = (c) => {
    picked.push(c);
    perComposer.set(c.key, (perComposer.get(c.key) ?? 0) + 1);
    if (c.durationS > LONG10_S) long10PerComposer.set(c.key, (long10PerComposer.get(c.key) ?? 0) + 1);
  };
  const has = new Set();
  const stage = (pred, until) => {
    for (const c of sorted) {
      if (until()) return;
      if (has.has(c.id) || !cap(c) || !pred(c)) continue;
      has.add(c.id);
      take(c);
    }
  };
  const long10 = () => picked.filter((c) => c.durationS > LONG10_S).length;
  const long5 = () => picked.filter((c) => c.durationS > LONG5_S).length;
  stage((c) => c.durationS > LONG10_S && (long10PerComposer.get(c.key) ?? 0) < LONG10_PER_COMPOSER, () => long10() >= LONG10_TARGET);
  stage((c) => c.durationS > LONG5_S && c.durationS <= LONG10_S, () => long5() >= Math.ceil(target * LONG5_SHARE));
  stage((c) => c.durationS <= LONG10_S, () => picked.length >= target);
  // Byudjet: sig'masa — avval eng past ballik QISQA (≤ 5 daq) kuylar chiqariladi (team-lead 30.12)
  let total = picked.reduce((s, c) => s + c.bytes, 0);
  while (total > budget && picked.length) {
    const pool = picked.filter((c) => c.durationS <= LONG5_S);
    const from = pool.length ? pool : picked;
    const worst = from.reduce((w, c) => (byScore(w, c) < 0 ? c : w));
    picked.splice(picked.indexOf(worst), 1);
    total -= worst.bytes;
  }
  // Uzun asarlar ulushi ≥ 40 %: Mutopia'da uzun nomzod yetmasa eng past ballik qisqa kuylar chiqariladi
  const isShort = (c) => c.durationS <= LONG5_S;
  while (picked.length && picked.filter((c) => !isShort(c)).length < LONG5_MIN_SHARE * picked.length) {
    const shorts = picked.filter(isShort);
    const worst = shorts.reduce((w, c) => (byScore(w, c) < 0 ? c : w));
    picked.splice(picked.indexOf(worst), 1);
  }
  return picked;
}

const sortCatalog = (a, b) => (a.composer < b.composer ? -1 : a.composer > b.composer ? 1 : a.title < b.title ? -1 : a.title > b.title ? 1 : a.n - b.n);

/** licenses.md: eski "Kuylar: …" qatorlari olib tashlanib, yangilari oxirgi "Kuylar" qatoridan keyin qo'yiladi */
export function updateLicensesMd(md, entries) {
  const start = md.indexOf('<!-- panel:start -->');
  const end = md.indexOf('<!-- panel:end -->', start);
  if (start < 0 || end < 0) throw new Error('licenses.md: panel belgilari topilmadi');
  const lines = md.slice(start, end).split('\n').filter((l) => !/^\|\s*Kuylar: /.test(l));
  let at = -1;
  lines.forEach((l, i) => {
    if (/^\|\s*Kuylar\s*\|/.test(l)) at = i;
  });
  if (at < 0) throw new Error('licenses.md: "Kuylar" guruhi topilmadi');
  const rows = entries.map((e) => {
    const work = [e.title, e.opus].filter(Boolean).join(', ');
    const author = e.maintainer ? `Mutopia Project, ${e.maintainer}` : 'Mutopia Project';
    return `| Kuylar: ${e.composer} | ${e.composer}, ${work} | ${author} | ${e.license} | ${e.sourceUrl} |`;
  });
  lines.splice(at + 1, 0, ...rows);
  return md.slice(0, start) + lines.join('\n') + md.slice(end);
}

// ───── asosiy oqim ─────
async function main() {
  await mkdir(CACHE, { recursive: true });
  const log = (...a) => console.log(...a);
  const rejected = {};
  const reject = (why) => (rejected[why] = (rejected[why] ?? 0) + 1);

  // 1) ro'yxat
  const pool = [];
  for (const comp of COMPOSERS) {
    const list = await listComposer(comp.key);
    const seen = new Set();
    let n = 0;
    for (const c of list) {
      c.key = comp.key;
      if (EXISTING_IDS.has(c.id)) { reject('kutubxonada bor'); continue; }
      if (EXCLUDE_IDS.has(c.id)) { reject("qo'lda rad etilgan"); continue; }
      if (duplicatesLibrary(comp.key, c.title, c.opus)) { reject('kutubxonada bor (boshqa nashr)'); continue; }
      if (!/piano|harpsichord|clavichord|keyboard|clavier/i.test(c.instrument) || NOT_SOLO.test(c.instrument)) { reject('solo pianino emas'); continue; }
      if (!mapLicence(c.licenceText)) { reject(`litsenziya: ${c.licenceText}`); continue; }
      if ((!c.mid && !c.zip) || !c.area) { reject('.mid yo\'q'); continue; }
      const k = norm(`${c.title} ${c.opus}`);
      if (seen.has(k)) { reject('takror nashr'); continue; }
      seen.add(k);
      c.score0 = titleScore(c);
      pool.push(c);
      n++;
    }
    log(`${comp.name.padEnd(12)} ro'yxat ${String(list.length).padStart(4)}, nomzod ${n}`);
  }

  // 2) barcha nomzodlarning MIDI'si (davomiylik faqat parse'dan keyin ma'lum — uzun asarlar shu bilan topiladi), tekshiruv
  const valid = [];
  for (const comp of COMPOSERS) {
    const mine = pool.filter((c) => c.key === comp.key).sort((a, b) => b.score0 - a.score0 || a.id - b.id);
    for (const c of mine) {
      let buf = await get(c.mid ?? c.zip, c.mid ? MIDI_MAX_BYTES : ZIP_MAX_BYTES);
      if (!buf) { reject('mid yuklanmadi / > 2 MB'); continue; }
      if (c.zip) {
        try {
          let parts = readZipMidis(buf);
          if (parts.length < 2) throw new Error('qism < 2');
          parts = await pickZipParts(parts);
          buf = parts.length === 1 ? parts[0].data : concatMidis(parts.map((x) => x.data));
          c.parts = parts.length;
        } catch (err) {
          reject(`zip: ${err.message}`);
          continue;
        }
      }
      const v = await validateMidi(buf);
      if (!v.ok) { reject(`tekshiruv: ${v.reason}`); continue; }
      if (v.defaultTempo && !TEMPO_FIX.has(c.id)) { reject('standart tempo 60, tekshirilmagan'); continue; }
      const tempoScale = TEMPO_FIX.get(c.id) ?? 1;
      v.durationS = Math.round(v.duration / tempoScale);
      if (v.durationS < MIN_DURATION_S) { reject('< 30 s'); continue; }
      Object.assign(c, v, { bytes: buf.length, buf, tempoScale });
      c.score = c.score0 + durationScore(v.durationS);
      valid.push(c);
    }
  }
  log(`yaroqli nomzod: ${valid.length}, >5 daq ${valid.filter((c) => c.durationS > LONG5_S).length}, >10 daq ${valid.filter((c) => c.durationS > LONG10_S).length}`);
  if (process.env.MUTOPIA_STATS) {
    for (const comp of COMPOSERS) {
      const m = valid.filter((c) => c.key === comp.key);
      const l5 = m.filter((c) => c.durationS > LONG5_S);
      log(`  ${comp.name.padEnd(12)} ${m.length} ta, >5 daq ${l5.length}: ${l5.map((c) => `${c.id}:${c.durationS}`).join(' ')}`);
    }
  }

  // 3) tanlov + RDF (maintainer, litsenziyani qayta tasdiqlash); RDF'dan o'tmagani chiqarilib qayta tanlanadi
  let cands = valid;
  let picked;
  for (;;) {
    picked = selectPieces(cands);
    const bad = new Set();
    for (const c of picked) {
      if (c.rdf) continue;
      const dir = c.area.replace(/\/$/, '');
      const xml = (await get(`${dir}/${dir.split('/').pop()}.rdf`, 256 * 1024))?.toString('utf8');
      const tag = (t) => (xml ? clean(new RegExp(`<mp:${t}>([\\s\\S]*?)</mp:${t}>`).exec(xml)?.[1] ?? '') : '');
      const lic = mapLicence(tag('licence'));
      const rdfId = Number(/-(\d+)$/.exec(tag('id'))?.[1]);
      if (!xml || !lic || rdfId !== c.id || tag('composer') !== c.key) { bad.add(c.id); reject('rdf: yo\'q yoki mos emas'); continue; }
      if (lic.license !== mapLicence(c.licenceText).license) { bad.add(c.id); reject('rdf: litsenziya farq qiladi'); continue; }
      if (lic.license !== 'Public Domain' && !tag('maintainer')) { bad.add(c.id); reject('CC, maintainer yo\'q'); continue; }
      c.rdf = { ...lic, maintainer: tag('maintainer'), title: tag('title') || c.title, opus: tag('opus') };
    }
    if (!bad.size) break;
    cands = cands.filter((c) => !bad.has(c.id));
  }

  // 4) yozish
  const entries = picked
    .map((c) => ({
      n: c.id,
      id: `mutopia-${c.id}`,
      title: c.rdf.title,
      composer: BY_KEY.get(c.key).name,
      composerKey: c.key,
      opus: c.rdf.opus,
      durationS: c.durationS,
      tempoScale: Math.round(c.tempoScale * 1000) / 1000,
      notes: c.notes,
      license: c.rdf.license,
      licenseUrl: c.rdf.licenseUrl,
      maintainer: c.rdf.maintainer,
      sourceUrl: `${ORIGIN}/cgibin/piece-info.cgi?id=${c.id}`,
      file: `/midi/mutopia/${c.id}.mid`,
      bytes: c.bytes,
      buf: c.buf,
    }))
    .sort(sortCatalog);

  await mkdir(OUT_DIR, { recursive: true });
  const keep = new Set(entries.map((e) => `${e.n}.mid`));
  for (const f of await readdir(OUT_DIR)) if (/^\d+\.mid$/.test(f) && !keep.has(f)) await unlink(path.join(OUT_DIR, f));
  for (const e of entries) await writeFile(path.join(OUT_DIR, `${e.n}.mid`), e.buf);
  const json = entries.map(({ n, buf, ...e }) => `  ${JSON.stringify(e)}`).join(',\n');
  await writeFile(CATALOG, `[\n${json}\n]\n`);
  await writeFile(LICENSES_MD, updateLicensesMd(await readFile(LICENSES_MD, 'utf8'), entries));

  // 5) hisobot
  const d = entries.map((e) => e.durationS).sort((a, b) => a - b);
  const total = entries.reduce((s, e) => s + e.bytes, 0);
  const median = d.length ? (d.length % 2 ? d[(d.length - 1) / 2] : (d[d.length / 2 - 1] + d[d.length / 2]) / 2) : 0;
  const lic = {};
  for (const e of entries) lic[e.license] = (lic[e.license] ?? 0) + 1;
  const comp = {};
  for (const e of entries) comp[e.composer] = (comp[e.composer] ?? 0) + 1;
  log(`\nKUYLAR: ${entries.length}, jami ${(total / 1024 / 1024).toFixed(2)} MB`);
  log(`davomiylik: o'rtacha ${Math.round(d.reduce((s, x) => s + x, 0) / (d.length || 1))} s, median ${median} s, >5 daq ${d.filter((x) => x > LONG5_S).length}, >10 daq ${d.filter((x) => x > LONG10_S).length}`);
  log('litsenziya:', JSON.stringify(lic));
  log('bastakor:', JSON.stringify(comp));
  log('rad etilgan:', JSON.stringify(rejected));
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
