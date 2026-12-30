// Qidiruv matni (kuylar kutubxonasi va Litsenziyalar paneli uchun umumiy). Sof funksiyalar — DOM'siz, node testi o'qiydi.
// Katta-kichik harf, diakritika (Für → fur, Gymnopédie → gymnopedie) va apostrof turlari (' ‘ ’ ʻ ʼ ` ´) farqlanmaydi.

const APOSTROPHES = /[\u2018\u2019\u02bb\u02bc`\u00b4]/g; // ‘ ’ ʻ ʼ ` ´
const MARKS = /[\u0300-\u036f]/g;

/** Qiyoslash uchun matn: NFD → diakritikasiz, kichik harf, apostroflar bir xil, bo'shliqlar bittadan */
export const normalizeSearch = (s) =>
  String(s ?? '')
    .normalize('NFD')
    .replace(MARKS, '')
    .toLowerCase()
    .replace(APOSTROPHES, "'")
    .replace(/\s+/g, ' ')
    .trim();

/** So'rov → so'zlar (bo'sh so'rov → []) */
export const searchTokens = (query) => normalizeSearch(query).split(' ').filter(Boolean);

/** Har bir so'z (AND) normallashgan matn ichida bormi; so'z yo'q — har doim true */
export const matchesTokens = (haystack, tokens) => tokens.every((t) => haystack.includes(t));
