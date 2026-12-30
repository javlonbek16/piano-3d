import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LICENSES } from '../src/ui/licenses.js';

const find = (author) => LICENSES.find((x) => x.author?.includes(author));

test('litsenziyalar (AC-20): Salamander va CC BY-SA MIDI mualliflari ro`yxatda', () => {
  const salamander = find('Alexander Holm');
  assert.ok(salamander);
  assert.match(salamander.title, /Salamander/);
  assert.equal(salamander.license, 'CC BY 3.0');
  assert.equal(find('Stewart Holmes')?.license, 'CC BY-SA 2.5');
  assert.equal(find('Renato Biolcati Rinaldi')?.license, 'CC BY-SA 3.0');
  for (const x of LICENSES) {
    assert.ok(x.group && x.title && x.license, x.title);
    for (const u of [x.url, x.licenseUrl].filter(Boolean)) assert.match(u, /^https:\/\//);
  }
});
