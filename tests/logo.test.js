import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readLogo, changeLogo, logoFavicon } from '../src/data/logo.js';

const mark = 'data:image/png;base64,QUJD';
const full = 'data:image/webp;base64,REVG';

test('el emblema anterior sigue visible si no hay imagen con nombre', () => {
  for (const id of ['bloom', 'lotus', mark]) {
    assert.deepEqual(readLogo(id), { mark: id, full: '' });
  }
  assert.equal(readLogo('/assets/logo.jpg').mark, 'bloom');
  assert.equal(readLogo('').mark, 'bloom');
});

test('se pueden sustituir el logo y el símbolo de forma independiente y volver al original', () => {
  const withName = changeLogo('lotus', { full });
  const both = changeLogo(withName, { mark });
  assert.deepEqual(readLogo(both), { mark, full });
  assert.equal(logoFavicon(both), mark);
  assert.equal(changeLogo(both, { full: '' }), mark);
  assert.equal(changeLogo(both, { mark: 'lotus' }), withName);
  assert.equal(changeLogo(withName, { full: '' }), 'lotus');
  assert.equal(logoFavicon(withName), '/favicon.svg');
});

test('una configuración dañada o una URL externa no se usan como logo completo ni favicon', () => {
  assert.deepEqual(readLogo('{'), { mark: 'bloom', full: '' });
  for (const value of ['https://example.test/logo.png', 'data:image/svg+xml;base64,QUJD', 'data:text/html;base64,QUJD']) {
    const stored = JSON.stringify({ mark: value, full: value });
    assert.equal(readLogo(stored).full, '');
    assert.equal(logoFavicon(stored), '/favicon.svg');
  }
});
