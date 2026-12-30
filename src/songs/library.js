// Kuylar kutubxonasi (TZ F3). src: lokal URL (public/midi/, licenses.md 6-bo'lim) yoki Song modulini yuklovchi funksiya.
// Kanon, Arining parvozi, Kan-kan, Oqqush ko'li — o'z aranjirovkamiz (scripts/gen-arrangements.mjs → src/songs/*.js,
// default export: node --test ham import attributesiz o'qiydi). Yo'q .mid fayl tanlansa UI'da "Kuy fayli yo'q" chiqadi.
import { loadSong } from '../midi/loadSong.js';
import { SongError } from '../midi/midiFile.js';

export const LIBRARY = [
  { id: 'bach', title: 'Bax Prelyudiya C-dur', src: () => import('./bach-prelude-c.json') },
  { id: 'fur-elise', title: 'Für Elise', src: '/midi/fur_elise.mid' },
  { id: 'moonlight', title: 'Oydin sonata 1-qism', src: '/midi/moonlight_1.mid' },
  { id: 'alla-turca', title: 'Turk marshi', src: '/midi/alla_turca.mid' },
  { id: 'chopin-nocturne', title: 'Shopen noktyurni op. 9 no. 2', src: '/midi/chopin_op9_2.mid' },
  { id: 'gymnopedie', title: 'Gymnopédie 1', src: '/midi/gymnopedie_1.mid' },
  { id: 'canon', title: 'Pachelbel kanoni', src: () => import('./canon.js') },
  { id: 'bumblebee', title: 'Arining parvozi', src: () => import('./bumblebee.js') },
  { id: 'entertainer', title: 'The Entertainer', src: '/midi/entertainer.mid' },
  { id: 'cancan', title: 'Kan-kan', src: () => import('./cancan.js') },
  { id: 'swan-lake', title: "Oqqush ko'li", src: () => import('./swan-lake.js') },
  // ?song=test — chekka klavishlar sinovi (ro'yxatda faqat URL orqali tanlanganda ko'rinadi)
  { id: 'test', title: 'Test: chekka klavishlar', src: () => import('./test-edges.json'), hidden: true },
];

export const DEFAULT_SONG_ID = 'bach';

export const findSong = (id) => LIBRARY.find((s) => s.id === id) ?? null;

/** Tanlash ro'yxati: yashirin yozuv faqat hozir tanlangan bo'lsa */
export const visibleSongs = (currentId) => LIBRARY.filter((s) => !s.hidden || s.id === currentId);

/** Kutubxona yozuvi (yoki id) → Song */
export async function loadEntry(entryOrId) {
  const entry = typeof entryOrId === 'string' ? findSong(entryOrId) : entryOrId;
  if (!entry) throw new SongError('unknown', String(entryOrId));
  if (typeof entry.src === 'function') return loadSong((await entry.src()).default);
  return loadSong(entry.src, entry.title);
}
