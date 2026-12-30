// Kuylar kutubxonasi (TZ F3). src: lokal URL (public/midi/, licenses.md 6-bo'lim) yoki Song modulini yuklovchi funksiya.
// Kanon, Arining parvozi, Kan-kan, Oqqush ko'li — o'z aranjirovkamiz (scripts/gen-arrangements.mjs → src/songs/*.js,
// default export: node --test ham import attributesiz o'qiydi). Yo'q .mid fayl tanlansa UI'da "Kuy fayli yo'q" chiqadi.
import { loadSong } from '../midi/loadSong.js';
import { SongError } from '../midi/midiFile.js';
import { SONG_MAX_SECONDS } from '../config.js';
import { normalizeSearch, searchTokens, matchesTokens } from '../searchText.js';

export const LIBRARY = [
  { id: 'bach', title: 'Bax Prelyudiya C-dur', composer: 'Bax', composerKey: 'BachJS', durationS: 130, src: () => import('./bach-prelude-c.json') },
  { id: 'fur-elise', title: 'Für Elise', composer: 'Betxoven', composerKey: 'BeethovenLv', durationS: 130, src: '/midi/fur_elise.mid' },
  { id: 'moonlight', title: 'Oydin sonata 1-qism', composer: 'Betxoven', composerKey: 'BeethovenLv', durationS: 276, src: '/midi/moonlight_1.mid' },
  { id: 'alla-turca', title: 'Turk marshi', composer: 'Motsart', composerKey: 'MozartWA', durationS: 255, src: '/midi/alla_turca.mid' },
  { id: 'chopin-nocturne', title: 'Shopen noktyurni op. 9 no. 2', composer: 'Shopen', composerKey: 'ChopinFF', durationS: 202, src: '/midi/chopin_op9_2.mid' },
  { id: 'gymnopedie', title: 'Gymnopédie 1', composer: 'Sati', composerKey: 'SatieE', durationS: 141, src: '/midi/gymnopedie_1.mid' },
  { id: 'canon', title: 'Pachelbel kanoni', composer: 'Pachelbel', composerKey: 'PachelbelJ', durationS: 65, src: () => import('./canon.js') },
  { id: 'bumblebee', title: 'Arining parvozi', composer: 'Rimskiy-Korsakov', composerKey: 'RimskyKorsakovN', durationS: 35, src: () => import('./bumblebee.js') },
  { id: 'entertainer', title: 'The Entertainer', composer: 'Joplin', composerKey: 'JoplinS', durationS: 253, src: '/midi/entertainer.mid' },
  { id: 'cancan', title: 'Kan-kan', composer: 'Offenbach', composerKey: 'OffenbachJ', durationS: 46, src: () => import('./cancan.js') },
  { id: 'swan-lake', title: "Oqqush ko'li", composer: 'Chaykovskiy', composerKey: 'TchaikovskyPI', durationS: 74, src: () => import('./swan-lake.js') },
  // ?song=test — chekka klavishlar sinovi (ro'yxatda faqat URL orqali tanlanganda ko'rinadi)
  { id: 'test', title: 'Test: chekka klavishlar', composer: 'Sinov', src: () => import('./test-edges.json'), hidden: true },
];

export const DEFAULT_SONG_ID = 'bach';

/** Tashlangan fayl yozuvi id'si (kutubxonada yo'q; katalog ham bu id'ni ololmaydi) */
export const DROPPED_ID = 'dropped';

// Mutopia katalogi (src/songs/catalog.json, main.js yuklaydi → setCatalog). Fayllar faqat public/midi/mutopia/ ichida.
const CATALOG_FILE = /^\/midi\/mutopia\/[a-z0-9_-]+\.midi?$/;
const CATALOG_ID = /^[a-z0-9][a-z0-9_-]{0,63}$/;
let catalog = [];
let byId = new Map();
let sorted = null; // allSongs() keshi

const str = (v) => (typeof v === 'string' ? v.trim() : '');

/** Katalog yozuvi → kutubxona yozuvi; yaroqsiz (id/nom/fayl) — null. Takror id'ni setCatalog tashlaydi */
export function fromCatalog(item) {
  if (!item || typeof item !== 'object') return null;
  const id = str(item.id);
  const title = str(item.title);
  const file = str(item.file);
  if (!CATALOG_ID.test(id) || id === DROPPED_ID || !title || !CATALOG_FILE.test(file)) return null;
  const d = Number(item.durationS);
  // tempoScale (docs/decisions.md 30.12): faqat LilyPond standart 60 BPM'li fayllarda ≠ 1; MIDI o'zgarmaydi, vaqtlar shunga bo'linadi
  const k = Number(item.tempoScale);
  const tempoScale = Number.isFinite(k) && k >= 0.25 && k <= 4 ? k : 1;
  return {
    id,
    title,
    composer: str(item.composer) || "Noma'lum",
    composerKey: str(item.composerKey),
    opus: str(item.opus),
    durationS: Number.isFinite(d) && d > 0 ? d : null,
    src: file,
    ...(tempoScale !== 1 && { tempoScale }),
  };
}

/** Katalogni o'rnatish (massiv emas — bo'sh). Qabul qilingan yozuvlar soni */
export function setCatalog(items) {
  const seen = new Set(LIBRARY.map((s) => s.id));
  catalog = [];
  for (const item of Array.isArray(items) ? items : []) {
    const entry = fromCatalog(item);
    if (!entry || seen.has(entry.id)) continue;
    seen.add(entry.id);
    catalog.push(entry);
  }
  byId = new Map(catalog.map((s) => [s.id, s]));
  sorted = null;
  return catalog.length;
}

export const findSong = (id) => LIBRARY.find((s) => s.id === id) ?? byId.get(id) ?? null;

const collator = new Intl.Collator('uz');
const bySong = (a, b) =>
  collator.compare(a.composer ?? '', b.composer ?? '') || collator.compare(a.title, b.title) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);

/** O'rnatilgan (yashirinsiz) + katalog: bastakor → nom → id tartibida. Shu tartib — pleylist tartibi */
export function allSongs() {
  sorted ??= [...LIBRARY.filter((s) => !s.hidden), ...catalog].sort(bySong);
  return sorted;
}

/** Ketma-ket bir xil bastakor → [{ composer, songs }] (ro'yxat tartibi saqlanadi) */
export function groupByComposer(list) {
  const groups = [];
  const index = new Map();
  for (const s of list) {
    const key = s.composer ?? '';
    let g = index.get(key);
    if (!g) {
      index.set(key, (g = { composer: key, songs: [] }));
      groups.push(g);
    }
    g.songs.push(s);
  }
  return groups;
}

const haystacks = new WeakMap();
const haystack = (s) => {
  let h = haystacks.get(s);
  if (h == null) haystacks.set(s, (h = normalizeSearch([s.title, s.composer, s.composerKey, s.opus].filter(Boolean).join('\n'))));
  return h;
};

/** Qidiruv: nom, bastakor (o'zbekcha va lotin kaliti), opus; bir nechta so'z — hammasi bo'lishi kerak */
export function searchSongs(list, query) {
  const tokens = searchTokens(query);
  return tokens.length ? list.filter((s) => matchesTokens(haystack(s), tokens)) : list.slice();
}

/** Davomiylik guruhi: qisqa < 3 daq, o'rta 3–10 daq, uzun > 10 daq; noma'lum — null */
export function durationBucket(s) {
  if (typeof s !== 'number' || !Number.isFinite(s) || s <= 0) return null;
  return s < 180 ? 'short' : s <= 600 ? 'medium' : 'long';
}

/** Qidiruv + davomiylik filtri (AND). bucket: 'all' | 'short' | 'medium' | 'long' */
export function filterSongs(list, { query = '', bucket = 'all' } = {}) {
  const found = searchSongs(list, query);
  return bucket === 'all' ? found : found.filter((s) => durationBucket(s.durationS) === bucket);
}

/** Keyingi/tasodifiy uchun ro'yxat: filtr bo'yicha topilgan bo'sh bo'lmasa — o'sha, aks holda butun ro'yxat */
export function playlist(list, filter) {
  const found = filterSongs(list, filter);
  return found.length ? found : list;
}

/** Keyingi kuy id'si (oxiridan keyin — birinchisi; joriy ro'yxatda yo'q — birinchisi). Bo'sh ro'yxat — null */
export function nextSong(list, currentId) {
  if (!list.length) return null;
  const i = list.findIndex((s) => s.id === currentId);
  return list[(i + 1) % list.length].id;
}

/** Tasodifiy kuy id'si — ro'yxatda bittadan ko'p bo'lsa hech qachon joriysi emas */
export function randomSong(list, currentId, rnd = Math.random) {
  const pool = list.length > 1 ? list.filter((s) => s.id !== currentId) : list;
  if (!pool.length) return null;
  return pool[Math.min(pool.length - 1, Math.floor(rnd() * pool.length))].id;
}

/** Davomiylik: m:ss, 1 soatdan boshlab h:mm:ss; noma'lum — '' */
export function formatDuration(s) {
  if (typeof s !== 'number' || !Number.isFinite(s) || s < 0) return '';
  const t = Math.round(s);
  const ss = String(t % 60).padStart(2, '0');
  if (t < 3600) return `${Math.floor(t / 60)}:${ss}`;
  return `${Math.floor(t / 3600)}:${String(Math.floor(t / 60) % 60).padStart(2, '0')}:${ss}`;
}

/** Tanlash ro'yxati: yashirin yozuv faqat hozir tanlangan bo'lsa */
export const visibleSongs = (currentId) => LIBRARY.filter((s) => !s.hidden || s.id === currentId);

/** Kutubxona yozuvi (yoki id) → Song */
export async function loadEntry(entryOrId) {
  const entry = typeof entryOrId === 'string' ? findSong(entryOrId) : entryOrId;
  if (!entry) throw new SongError('unknown', String(entryOrId));
  if (typeof entry.src === 'function') return loadSong((await entry.src()).default);
  const song = await loadSong(entry.src, entry.title);
  if (!entry.tempoScale) return song;
  const scaled = scaleSongTempo(song, entry.tempoScale);
  // normalize 2 soat chegarasini asl tempoda tekshirgan; k < 1 bo'lsa kuy uzayadi — qayta tekshiruv
  if (!(scaled.duration <= SONG_MAX_SECONDS)) throw new SongError('long');
  return scaled;
}

/** Song tempini k marta tezlashtirish (vaqtlar k ga bo'linadi). Yangi obyekt, asl Song o'zgarmaydi */
export function scaleSongTempo(song, k) {
  if (!(k > 0) || k === 1) return song;
  return {
    ...song,
    notes: song.notes.map((n) => ({ ...n, time: n.time / k, dur: Math.max(0.03, n.dur / k) })),
    pedals: song.pedals.map((p) => ({ ...p, time: p.time / k })),
    duration: song.duration / k,
  };
}
