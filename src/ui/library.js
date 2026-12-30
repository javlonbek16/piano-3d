// Kuylar kutubxonasi paneli (~160 kuy): qidiruv + davomiylik filtri, bastakor bo'yicha guruhlar.
// DOM birinchi ochilishda bir marta quriladi; filtr qatorlarni qayta qurmaydi — faqat `hidden` almashadi.
// Filtr holati modulda saqlanadi (panel yopiq paytda ham): Keyingi/Tasodifiy shu filtr bo'yicha (getLibraryFilter).
import { groupByComposer, filterSongs, formatDuration, DROPPED_ID } from '../songs/library.js';
import { normalizeSearch, searchTokens, matchesTokens } from '../searchText.js';

const BUCKETS = [
  ['all', 'Hammasi'],
  ['short', 'Qisqa <3 daq'],
  ['medium', "O'rta 3–10"],
  ['long', 'Uzun >10 daq'],
];

const filter = { query: '', bucket: 'all' };

/** Joriy filtr nusxasi: { query, bucket } */
export const getLibraryFilter = () => ({ ...filter });

const el = (tag, className, text) => {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text != null) node.textContent = text;
  return node;
};

const isPrintable = (e) => e.key.length === 1 && e.key !== ' ' && !e.ctrlKey && !e.metaKey && !e.altKey;

/**
 * @param songs kutubxona yozuvlari (pleylist tartibida; yashirin yozuv faqat joriy bo'lsa ko'rinadi)
 * @param onSelect (id) → void
 */
export function createLibraryPanel({ songs, onSelect }) {
  let root = null;
  let box, search, chips, list, empty, total, droppedRow;
  let groups = []; // { section, count, rows: [{ entry, li, btn }] }
  let visibleRows = []; // klaviatura bilan yurish uchun (ko'rinish tartibida)
  let currentId = null;
  let droppedName = null;
  let prevFocus = null;

  function build() {
    root = el('div', 'lib-backdrop');
    root.hidden = true;
    box = el('div', 'lib');
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-modal', 'true');
    box.setAttribute('aria-labelledby', 'lib-title');
    box.tabIndex = -1;

    const head = el('div', 'lib-head');
    const h = el('h2', null, 'Kuylar ');
    h.id = 'lib-title';
    total = el('span', 'lib-total');
    h.append(total);
    const close = el('button', 'lib-close', '×');
    close.type = 'button';
    close.setAttribute('aria-label', 'Yopish');
    close.addEventListener('click', closePanel);
    head.append(h, close);

    search = el('input', 'lib-search');
    search.type = 'search';
    search.placeholder = 'Qidirish: nom, bastakor, opus';
    search.setAttribute('aria-label', 'Kuy qidirish');
    search.autocomplete = 'off';
    search.spellcheck = false;
    search.addEventListener('input', () => {
      filter.query = search.value;
      apply();
    });

    chips = el('div', 'lib-chips');
    chips.setAttribute('role', 'group');
    chips.setAttribute('aria-label', 'Davomiylik');
    for (const [bucket, label] of BUCKETS) {
      const b = el('button', 'lib-chip', label);
      b.type = 'button';
      b.dataset.bucket = bucket;
      b.addEventListener('click', () => {
        filter.bucket = bucket;
        apply();
      });
      chips.append(b);
    }

    list = el('div', 'lib-list');
    droppedRow = el('button', 'lib-row lib-dropped');
    droppedRow.type = 'button';
    droppedRow.dataset.id = DROPPED_ID;
    droppedRow.hidden = true;
    list.append(droppedRow);
    groups = groupByComposer(songs).map((g, i) => {
      const section = el('section', 'lib-group');
      const gh = el('h3', null, `${g.composer || "Noma'lum"} `);
      gh.id = `lib-group-${i}`;
      section.setAttribute('aria-labelledby', gh.id);
      const count = el('span', 'lib-group-count');
      gh.append(count);
      const ul = el('ul');
      const rows = g.songs.map((entry) => {
        const li = el('li');
        const btn = el('button', 'lib-row');
        btn.type = 'button';
        btn.dataset.id = entry.id;
        const main = el('span', 'lib-row-main');
        main.append(el('span', 'lib-row-title', entry.title));
        if (entry.opus) main.append(' ', el('span', 'lib-row-opus', entry.opus));
        btn.append(main, el('span', 'lib-row-dur', formatDuration(entry.durationS)));
        li.append(btn);
        ul.append(li);
        return { entry, li, btn };
      });
      section.append(gh, ul);
      list.append(section);
      return { section, count, rows };
    });
    empty = el('p', 'lib-empty', 'Hech narsa topilmadi');
    empty.hidden = true;
    list.append(empty);
    list.addEventListener('click', (e) => {
      const row = e.target.closest('.lib-row');
      if (row) choose(row.dataset.id);
    });

    box.append(head, search, chips, list);
    root.append(box);
    root.addEventListener('click', (e) => {
      if (e.target === root) closePanel();
    });
    document.body.append(root);
  }

  /** Filtrni qo'llash: qatorlar/guruhlar faqat yashiriladi yoki ko'rsatiladi */
  function apply() {
    for (const b of chips.children) b.setAttribute('aria-pressed', String(b.dataset.bucket === filter.bucket));
    const hits = new Set(filterSongs(songs, filter).map((s) => s.id));
    visibleRows = [];
    const showDropped =
      droppedName != null && filter.bucket === 'all' && matchesTokens(normalizeSearch(droppedName), searchTokens(filter.query));
    droppedRow.hidden = !showDropped;
    if (showDropped) visibleRows.push(droppedRow);
    let shown = 0;
    for (const g of groups) {
      let n = 0;
      for (const r of g.rows) {
        const show = hits.has(r.entry.id) && (!r.entry.hidden || r.entry.id === currentId);
        r.li.hidden = !show;
        if (show) {
          n++;
          visibleRows.push(r.btn);
        }
      }
      g.section.hidden = n === 0;
      g.count.textContent = String(n);
      shown += n;
    }
    total.textContent = String(shown);
    empty.hidden = shown > 0 || showDropped;
  }

  function markCurrent() {
    droppedRow.textContent = droppedName != null ? `Fayl: ${droppedName}` : '';
    for (const btn of [droppedRow, ...groups.flatMap((g) => g.rows.map((r) => r.btn))]) {
      const cur = btn.dataset.id === currentId;
      btn.classList.toggle('current', cur);
      if (cur) btn.setAttribute('aria-current', 'true');
      else btn.removeAttribute('aria-current');
    }
  }

  function choose(id) {
    closePanel();
    onSelect?.(id);
  }

  // Ochiq paytda (capture): Esc — qidiruv bo'lsa tozalaydi, aks holda yopadi; ↑/↓ — qatorlar bo'ylab.
  // Panel ichidagi qator/tugmada bosilgan tugma pianinoga (chalish, V) o'tmaydi; harf — qidiruvga yoziladi.
  function onKeyDown(e) {
    if (e.key === 'Escape') {
      e.stopPropagation();
      e.preventDefault();
      if (search.value) {
        search.value = filter.query = '';
        apply();
        search.focus();
      } else closePanel();
      return;
    }
    if (!box.contains(e.target)) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      const i = visibleRows.indexOf(e.target);
      const down = e.key === 'ArrowDown';
      const to = i < 0 ? (down ? visibleRows[0] : null) : down ? visibleRows[i + 1] : i === 0 ? search : visibleRows[i - 1];
      if (to) {
        e.preventDefault();
        e.stopPropagation();
        to.focus();
      }
      return;
    }
    if (e.target === search) return; // matn maydoni: pianino/FPP uni isTypingTarget bilan o'tkazib yuboradi
    e.stopPropagation();
    if (isPrintable(e) || e.key === 'Backspace') search.focus();
  }

  // Modal ochiqligida orqa fon (sahna, boshqaruv paneli) inert: Tab fokusni u yerga olib chiqmaydi,
  // demak V/nota tugmalari va Keyingi/Tasodifiy panel ortidan ishlamaydi
  function setBackgroundInert(on) {
    for (const id of ['app', 'controls']) document.getElementById(id)?.toggleAttribute('inert', on);
  }

  /** returnFocus — yopilganda fokus qaytadigan element (Safari tugmani bosganda unga fokus bermaydi) */
  function openPanel({ currentId: id = null, droppedName: name = null, returnFocus = null } = {}) {
    if (!root) build();
    if (!root.hidden) return;
    currentId = id;
    droppedName = name;
    search.value = filter.query;
    markCurrent();
    apply();
    prevFocus = returnFocus ?? document.activeElement;
    root.hidden = false;
    setBackgroundInert(true);
    document.addEventListener('keydown', onKeyDown, true);
    const cur = visibleRows.find((b) => b.dataset.id === currentId);
    cur?.scrollIntoView({ block: 'center' });
    // Sensorli ekranda qidiruvga fokus virtual klaviaturani ochib ro'yxatni yopadi — u yerda panelning o'ziga
    const touch = matchMedia('(hover: none) and (pointer: coarse)').matches;
    (touch ? box : search).focus({ preventScroll: true });
  }

  function closePanel() {
    if (!root || root.hidden) return;
    root.hidden = true;
    setBackgroundInert(false);
    document.removeEventListener('keydown', onKeyDown, true);
    prevFocus?.focus?.();
    prevFocus = null;
  }

  return {
    open: openPanel,
    close: closePanel,
    get isOpen() {
      return !!root && !root.hidden;
    },
  };
}
