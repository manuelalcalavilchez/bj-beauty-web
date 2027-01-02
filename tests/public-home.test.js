import { test } from 'node:test';
import assert from 'node:assert/strict';
import { renderPublicDocument, publicSiteOrigin, renderRobots, renderSitemap } from '../render-public-home.js';

const shell = '<!doctype html><html lang="es"><head><title>Bettynails</title></head><body><div id="root"></div><script src="/assets/index.js" type="module"></script></body></html>';
const origin = publicSiteOrigin();
const data = {
  content: { hero_title: 'Bienvenida <script>alert(1)</script>', hero_subtitle: 'Texto & público $&', services_title: 'Tratamientos disponibles' },
  config: { phone: '+34 600 000 000', whatsapp: '600000000', hours: 'Lunes a viernes', secret: 'SECRET-FIXTURE' },
  services: [ { id:'one',name:'Manicura <premium>',shortDescription:'Una descripción',category:'manicura',price:20,duration:45,active:1 }, { id:'two',name:'NO-PUBLICAR',active:0 } ],
  offers: [{title:'Oferta vigente',description:'Descuento real',discountValue:'5 €'}],
  gallery: [{id:'foto/one',title:'Galería real',caption:'Diseño & cuidado'}],
};

test('homepage contains server-rendered, escaped and current public content before JS', () => {
  const html = renderPublicDocument(shell, data, origin);
  assert.match(html, /<h1>Bienvenida &lt;script&gt;alert\(1\)&lt;\/script&gt;/);
  assert.match(html, /Texto &amp; público \$&amp;/);
  assert.match(html, /<h2>Tratamientos disponibles<\/h2>/);
  assert.match(html, /<h3 class="service-name">Manicura &lt;premium&gt;<\/h3>/);
  assert.match(html, /45 min<strong>20 €/);
  assert.match(html, /Oferta vigente/);
  assert.match(html, /\/api\/gallery\/foto%2Fone\/image/);
  assert.match(html, /rel="canonical" href="https:\/\/bettynails\.es\/"/);
  assert.match(html, /<script src="\/assets\/index.js"/);
  assert.doesNotMatch(html, /<script>alert|SECRET-FIXTURE|NO-PUBLICAR/);
});

test('robots and sitemap use explicit public origin, not user-controlled Host', () => {
  assert.equal(publicSiteOrigin('http://evil.example'), origin);
  assert.equal(publicSiteOrigin('https://user:pw@example.com'), origin);
  assert.equal(publicSiteOrigin('https://beauty.example/path'), 'https://beauty.example');
  assert.equal(renderRobots(origin), 'User-agent: *\nAllow: /\nSitemap: https://bettynails.es/sitemap.xml\n');
  assert.match(renderSitemap(origin), /<loc>https:\/\/bettynails\.es\/<\/loc>/);
});
