// Litsenziyalar paneli (TZ F7, AC-20). Qatorlar docs/licenses.md 5.1-bo'limidagi jadvaldan build/dev paytida
// avtomatik olinadi (Vite ?raw) — yangi kuy/resurs uchun faqat o'sha jadvalga qator qo'shiladi.
// DOM faqat chaqirilganda quriladi. Havolalar faqat <a>: yuklashda tarmoq so'rovi yo'q.
import licensesMd from '../../docs/licenses.md?raw';
import { parseLicenses } from './licensesData.js';

export const LICENSES = parseLicenses(licensesMd);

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
  box.append(head);

  for (const group of [...new Set(LICENSES.map((x) => x.group))]) {
    box.append(el('h3', null, group));
    const ul = el('ul');
    for (const x of LICENSES.filter((y) => y.group === group)) {
      const li = el('li');
      li.append(el('strong', null, x.title));
      if (x.author) li.append(` — ${x.author}`);
      li.append(' — ', x.licenseUrl ? link(x.licenseUrl, x.license) : x.license);
      if (x.url) li.append(el('br'), link(x.url));
      ul.append(li);
    }
    box.append(ul);
  }
  box.append(el('p', 'licenses-note', NOTE));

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
