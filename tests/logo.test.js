import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readLogo, changeLogo, logoFavicon } from '../src/data/logo.js';
import { faviconSvg } from '../src/data/brandMarks.js';
import { readFileSync } from 'node:fs';

const mark = 'data:image/png;base64,QUJD';
const full = 'data:image/webp;base64,REVG';

test('el emblema anterior sigue visible si no hay imagen con nombre', () => {
  for (const id of ['monogram', 'french', 'lacquer', mark]) {
    assert.deepEqual(readLogo(id), { mark: id, full: '' });
  }
  for (const previous of ['/assets/logo.jpg', 'bloom', 'lotus', 'flower2', 'leaf', '']) {
    assert.equal(readLogo(previous).mark, 'monogram');
  }
});

test('se pueden sustituir el logo y el símbolo de forma independiente y volver al original', () => {
  const withName = changeLogo('monogram', { full });
  const both = changeLogo(withName, { mark });
  assert.deepEqual(readLogo(both), { mark, full });
  assert.equal(logoFavicon(both), mark);
  assert.equal(changeLogo(both, { full: '' }), mark);
  assert.equal(changeLogo(both, { mark: 'monogram' }), withName);
  assert.equal(changeLogo(withName, { full: '' }), 'monogram');
  assert.equal(logoFavicon(withName), '/favicon.svg');
});

test('una configuración dañada o una URL externa no se usan como logo completo ni favicon', () => {
  assert.deepEqual(readLogo('{'), { mark: 'monogram', full: '' });
  for (const value of ['https://example.test/logo.png', 'data:image/svg+xml;base64,QUJD', 'data:text/html;base64,QUJD']) {
    const stored = JSON.stringify({ mark: value, full: value });
    assert.equal(readLogo(stored).full, '');
    assert.equal(logoFavicon(stored), '/favicon.svg');
  }
});

test('el icono de pestaña coincide con el dibujo del sello en las tres propuestas', () => {
  assert.equal(readFileSync(new URL('../public/favicon.svg', import.meta.url), 'utf8').trim(), faviconSvg('monogram'));
  for (const id of ['french', 'lacquer']) {
    assert.equal(decodeURIComponent(logoFavicon(id).split(',')[1]), faviconSvg(id));
  }
});
