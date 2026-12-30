// Litsenziyalar paneli (TZ F7, AC-20). Matn docs/licenses.md 1, 3 va 5-bo'limlaridan; yangilansa — faqat LICENSES.
// Faqat library.js da fayli bor kuylar. DOM faqat chaqirilganda quriladi — import paytida document'ga tegilmaydi (node testi).
// Havolalar faqat matn/<a>: yuklashda tarmoq so'rovi yo'q.

const CC_BY_3 = 'https://creativecommons.org/licenses/by/3.0/';
const CC_BY_SA_25 = 'https://creativecommons.org/licenses/by-sa/2.5/';
const CC_BY_SA_3 = 'https://creativecommons.org/licenses/by-sa/3.0/';
const mutopia = (id) => `https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=${id}`;

/** { group, title, author?, license, licenseUrl?, url? } — guruhlar shu tartibda chiqadi */
export const LICENSES = [
  {
    group: 'Ovoz',
    title: 'Salamander Grand Piano',
    author: 'Alexander Holm',
    license: 'CC BY 3.0',
    licenseUrl: CC_BY_3,
    url: 'https://archive.org/details/SalamanderGrandPianoV3',
  },
  { group: 'Kuylar (MIDI)', title: 'Bax, Prelyudiya C-dur BWV 846', author: 'Mutopia Project, Tobias Erbsland', license: 'Public Domain', url: mutopia(5) },
  { group: 'Kuylar (MIDI)', title: 'Betxoven, Für Elise WoO 59', author: 'Mutopia Project, Stelios Samelis', license: 'Public Domain', url: mutopia(931) },
  {
    group: 'Kuylar (MIDI)',
    title: 'Betxoven, Oydin sonata op. 27 no. 2, 1-qism',
    author: 'Mutopia Project, Stewart Holmes',
    license: 'CC BY-SA 2.5',
    licenseUrl: CC_BY_SA_25,
    url: mutopia(276),
  },
  { group: 'Kuylar (MIDI)', title: 'Motsart, Turk marshi (KV 331, 3-qism)', author: 'Mutopia Project, Rune Zedeler, Chris Sawer', license: 'Public Domain', url: mutopia(108) },
  {
    group: 'Kuylar (MIDI)',
    title: 'Shopen, Noktyurn op. 9 no. 2',
    author: 'Mutopia Project, Renato Biolcati Rinaldi',
    license: 'CC BY-SA 3.0',
    licenseUrl: CC_BY_SA_3,
    url: mutopia(1590),
  },
  { group: 'Kuylar (MIDI)', title: 'Sati, Gymnopédie no. 1', author: 'Mutopia Project, Evin Robertson', license: 'Public Domain', url: mutopia(37) },
  { group: 'Kuylar (MIDI)', title: 'Joplin, The Entertainer', author: 'Mutopia Project, Chris Sawer', license: 'Public Domain', url: mutopia(263) },
  { group: 'Kutubxonalar', title: 'three, tone, @tonejs/midi', license: 'MIT' },
];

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
