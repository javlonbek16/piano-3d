// Kuylar kutubxonasi (TZ F3). src: lokal URL (public/midi/, licenses.md 6-bo'lim) yoki JSON modulni yuklovchi funksiya.
// .mid fayllar repoda hali YO'Q — Javlonbek o'zi qo'yadi; yo'q fayl tanlansa UI'da "Kuy fayli yo'q" chiqadi.
import { loadSong } from '../midi/loadSong.js';
import { SongError } from '../midi/midiFile.js';

export const LIBRARY = [
  { id: 'bach', title: 'Bax Prelyudiya C-dur', src: () => import('./bach-prelude-c.json') },
  { id: 'fur-elise', title: 'Für Elise', src: '/midi/fur_elise.mid' },
  { id: 'moonlight', title: 'Oydin sonata 1-qism', src: '/midi/moonlight_1.mid' },
  { id: 'alla-turca', title: 'Turk marshi', src: '/midi/alla_turca.mid' },
  { id: 'chopin-nocturne', title: 'Shopen noktyurni op. 9 no. 2', src: '/midi/chopin_op9_2.mid' },
  { id: 'gymnopedie', title: 'Gymnopédie 1', src: '/midi/gymnopedie_1.mid' },
  { id: 'canon', title: 'Pachelbel kanoni', src: '/midi/canon.mid' },
  { id: 'bumblebee', title: 'Arining parvozi', src: '/midi/bumblebee.mid' },
  { id: 'entertainer', title: 'The Entertainer', src: '/midi/entertainer.mid' },
  { id: 'cancan', title: 'Kan-kan', src: '/midi/cancan.mid' },
  { id: 'swan-lake', title: "Oqqush ko'li", src: '/midi/swan_lake.mid' },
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
