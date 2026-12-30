import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseLicenses } from '../src/ui/licensesData.js';

const md = readFileSync(new URL('../docs/licenses.md', import.meta.url), 'utf8');
const LICENSES = parseLicenses(md);
const find = (author) => LICENSES.find((x) => x.author?.includes(author));

test('litsenziyalar (AC-20): licenses.md 5.1 jadvalidan Salamander, CC BY-SA mualliflari va 3D modellar', () => {
  const salamander = find('Alexander Holm');
  assert.ok(salamander);
  assert.match(salamander.title, /Salamander/);
  assert.equal(salamander.license, 'CC BY 3.0');
  assert.ok(salamander.licenseUrl);
  assert.equal(find('Stewart Holmes')?.license, 'CC BY-SA 2.5');
  assert.equal(find('Renato Biolcati Rinaldi')?.license, 'CC BY-SA 3.0');
  assert.equal(LICENSES.filter((x) => x.group === '3D modellar').length, 2);
  for (const x of LICENSES) {
    assert.ok(x.group && x.title && x.license, x.title);
    for (const u of [x.url, x.licenseUrl].filter(Boolean)) assert.match(u, /^https:\/\//);
  }
});

test('litsenziyalar: jadval qatori to`g`ri ajratiladi, sarlavha/ajratgich/bo`sh katak tashlanadi', () => {
  const rows = parseLicenses(`x
| Guruh | A | B | C | D |
<!-- panel:start -->
| Guruh | Asar / resurs | Muallif / manba | Litsenziya | Havola |
|---|---|---|---|---|
| Kuylar | Kanon D-dur | — | Public Domain | — |
| Kuylar | X | Y | CC0 | http://emas-https |
| Kuylar | — | Y | MIT | — |
<!-- panel:end -->
| Kuylar | Tashqarida | Y | MIT | — |`);
  assert.deepEqual(rows, [
    { group: 'Kuylar', title: 'Kanon D-dur', author: undefined, license: 'Public Domain', licenseUrl: undefined, url: undefined },
    { group: 'Kuylar', title: 'X', author: 'Y', license: 'CC0', licenseUrl: 'https://creativecommons.org/publicdomain/zero/1.0/', url: undefined },
  ]);
});

test('litsenziya havolasi: CC BY[-SA] X.Y umumiy qoida bilan, CC0 jadvaldan, noma`lum — undefined', async () => {
  const { licenseUrl } = await import('../src/ui/licensesData.js');
  assert.equal(licenseUrl('CC BY 2.5'), 'https://creativecommons.org/licenses/by/2.5/');
  assert.equal(licenseUrl('CC BY-SA 2.0'), 'https://creativecommons.org/licenses/by-sa/2.0/');
  assert.equal(licenseUrl('CC BY-SA 4.0'), 'https://creativecommons.org/licenses/by-sa/4.0/');
  assert.equal(licenseUrl('CC0'), 'https://creativecommons.org/publicdomain/zero/1.0/');
  assert.equal(licenseUrl('Public Domain'), undefined);
  assert.equal(licenseUrl('CC BY-NC 3.0'), undefined);
});
