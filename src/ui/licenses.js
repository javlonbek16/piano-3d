// Litsenziyalar paneli (TZ F7, AC-20). Qatorlar docs/licenses.md 5.1-bo'limidagi jadvaldan build/dev paytida
// avtomatik olinadi (Vite ?raw) — yangi kuy/resurs uchun faqat o'sha jadvalga qator qo'shiladi.
// DOM faqat chaqirilganda quriladi. Havolalar faqat <a>: yuklashda tarmoq so'rovi yo'q.
// Guruhlar yig'iladigan (<details>): ≤ 6 qatorli guruh ochiq, kattasi yopiq; qidiruv mos guruhlarni ochadi.
import licensesMd from '../../docs/licenses.md?raw';
import { parseLicenses } from './licensesData.js';
import { normalizeSearch, searchTokens, matchesTokens } from '../searchText.js';

export const LICENSES = parseLicenses(licensesMd);

const OPEN_MAX_ROWS = 6;
const NOTE = "Asarlarning o'zi jamoat mulki (PD); kuylardagi litsenziya MIDI fayl / aranjirovkaga tegishli.";

const el = (tag, className, text) => {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text != null) node.textContent = text;
  return node;
};

const link = (href, text = href) => {
  const a = el('a', null, text);
  a.href = href;
  a.target = '_blank';
  a.rel = 'noopener noreferrer';
  return a;
};

let backdrop = null;
let prevFocus = null;

function build() {
  const root = el('div', 'licenses-backdrop');
  root.hidden = true;
  const box = el('div', 'licenses');
  box.setAttribute('role', 'dialog');
  box.setAttribute('aria-modal', 'true');
  box.setAttribute('aria-labelledby', 'licenses-title');
  box.tabIndex = -1; // fokus panelning o'ziga: Space/Enter yopish tugmasini bosib yubormasin

  const head = el('div', 'licenses-head');
  const h = el('h2', null, 'Litsenziyalar');
  h.id = 'licenses-title';
  const close = el('button', 'licenses-close', '×');
  close.type = 'button';
  close.setAttribute('aria-label', 'Yopish');
  close.addEventListener('click', closeLicenses);
  head.append(h, close);
  const search = el('input', 'licenses-search');
  search.type = 'search';
  search.placeholder = 'Qidirish: asar, muallif, litsenziya';
  search.setAttribute('aria-label', 'Litsenziyalardan qidirish');
  search.autocomplete = 'off';
  search.spellcheck = false;
  box.append(head, search);

  const groups = [...new Set(LICENSES.map((x) => x.group))].map((group) => {
    const rows = LICENSES.filter((y) => y.group === group);
    const details = el('details', 'licenses-group');
    details.open = rows.length <= OPEN_MAX_ROWS;
    const summary = el('summary', null, `${group} `);
    const count = el('span', 'licenses-count', `(${rows.length})`);
    summary.append(count);
    const ul = el('ul');
    const items = rows.map((x) => {
      const li = el('li');
      li.append(el('strong', null, x.title));
      if (x.author) li.append(` — ${x.author}`);
      li.append(' — ', x.licenseUrl ? link(x.licenseUrl, x.license) : x.license);
      if (x.url) li.append(el('br'), link(x.url));
      ul.append(li);
      return { li, text: normalizeSearch([x.title, x.author, x.license].filter(Boolean).join('\n')) };
    });
    details.append(summary, ul);
    box.append(details);
    return { details, count, items, defaultOpen: details.open };
  });
  const empty = el('p', 'licenses-empty', 'Hech narsa topilmadi');
  empty.hidden = true;
  box.append(empty, el('p', 'licenses-note', NOTE));

  // Qidiruv: qatorlar yashiriladi; qidirilayotganda mos guruh ochiladi, tozalansa — boshlang'ich holat
  search.addEventListener('input', () => {
    const tokens = searchTokens(search.value);
    let total = 0;
    for (const g of groups) {
      let n = 0;
      for (const it of g.items) {
        const show = matchesTokens(it.text, tokens);
        it.li.hidden = !show;
        if (show) n++;
      }
      g.details.hidden = n === 0;
      g.details.open = tokens.length ? n > 0 : g.defaultOpen;
      g.count.textContent = `(${n})`;
      total += n;
    }
    empty.hidden = total > 0;
  });

  root.append(box);
  // Faqat fon (panel tashqarisi) bosilsa yopiladi
  root.addEventListener('click', (e) => {
    if (e.target === root) closeLicenses();
  });
  document.body.append(root);
  return root;
}

// Ochiq paytda faqat Esc ushlanadi; boshqa tugmalar (klaviaturada chalish) odatdagidek o'tadi
const onKeyDown = (e) => {
  if (e.key !== 'Escape') return;
  e.stopPropagation();
  e.preventDefault();
  // Kutubxona paneli bilan bir xil: qidiruvda matn bo'lsa avval tozalanadi, keyin yopiladi
  const search = backdrop?.querySelector('.licenses-search');
  if (search?.value) {
    search.value = '';
    search.dispatchEvent(new Event('input'));
    return;
  }
  closeLicenses();
};

export function openLicenses() {
  backdrop ??= build();
  if (!backdrop.hidden) return;
  prevFocus = document.activeElement;
  backdrop.hidden = false;
  backdrop.querySelector('.licenses').focus();
  document.addEventListener('keydown', onKeyDown, true);
}

export function closeLicenses() {
  if (!backdrop || backdrop.hidden) return;
  backdrop.hidden = true;
  document.removeEventListener('keydown', onKeyDown, true);
  prevFocus?.focus?.();
  prevFocus = null;
}

/** Boshqaruv paneliga qo'yiladigan "Litsenziyalar" tugmasi */
export function createLicensesButton() {
  const btn = el('button', 'licenses-btn', 'Litsenziyalar');
  btn.type = 'button';
  btn.setAttribute('aria-haspopup', 'dialog');
  btn.addEventListener('click', openLicenses);
  return btn;
}
