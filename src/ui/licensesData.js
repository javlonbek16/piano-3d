// Litsenziyalar paneli ma'lumoti — docs/licenses.md 5.1-bo'limidagi jadvaldan (<!-- panel:start/end --> orasi).
// Sof funksiya (DOM/Vite'siz) — node testi shu faylni to'g'ridan-to'g'ri o'qiydi.

const LICENSE_URLS = {
  CC0: 'https://creativecommons.org/publicdomain/zero/1.0/',
};

/** "CC BY 3.0", "CC BY-SA 2.5"… → creativecommons.org havolasi (umumiy qoida); boshqasi — jadval yoki undefined */
export function licenseUrl(license) {
  const m = /^CC (BY(?:-SA)?) (\d\.\d)$/.exec(license ?? '');
  return m ? `https://creativecommons.org/licenses/${m[1].toLowerCase()}/${m[2]}/` : LICENSE_URLS[license];
}

const empty = (v) => (v === '' || v === '—' || v === '-' ? undefined : v);

/**
 * @param {string} md licenses.md matni
 * @returns {{ group: string, title: string, author?: string, license: string, licenseUrl?: string, url?: string }[]}
 */
export function parseLicenses(md) {
  const start = md.indexOf('<!-- panel:start -->');
  const end = md.indexOf('<!-- panel:end -->', start);
  if (start < 0 || end < 0) return [];
  const rows = [];
  for (const raw of md.slice(start, end).split('\n')) {
    const line = raw.trim();
    if (!line.startsWith('|')) continue;
    const cells = line.replace(/^\||\|$/g, '').split('|').map((c) => c.trim());
    if (cells.length < 4 || cells[0] === 'Guruh' || /^:?-+:?$/.test(cells[0])) continue; // sarlavha / ajratgich
    const [group, title, author, license, url] = cells;
    if (!empty(group) || !empty(title) || !empty(license)) continue;
    const link = empty(url ?? '');
    rows.push({
      group,
      title,
      author: empty(author),
      license,
      licenseUrl: licenseUrl(license),
      url: link && /^https:\/\//.test(link) ? link : undefined,
    });
  }
  return rows;
}
