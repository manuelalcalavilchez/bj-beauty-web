import { SITE_CONTENT_DEFAULTS, isTheme, treatmentPhotoId } from './website.js';

// The same public page, before JavaScript executes, is delivered to every visitor.
// This is an enhancement of the initial HTML, not a crawler-only representation.
const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, ch => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[ch]));
const text = escapeHtml;
const bookingHref = '/?view=booking';
const phoneDigits = raw => {
  const digits = String(raw || '').replace(/[^\d+]/g, '');
  return /^\+?\d{9,15}$/.test(digits) ? digits : '';
};
const whatsappDigits = raw => {
  const digits = String(raw || '').replace(/\D/g, '').replace(/^00/, '');
  if (!/^\d{9,15}$/.test(digits)) return '';
  return digits.length === 9 && /^[6789]/.test(digits) ? '34' + digits : digits;
};
const phoneText = raw => {
  const digits = String(raw || '').replace(/\D/g, '');
  const local = digits.startsWith('34') && digits.length === 11 ? digits.slice(2) : digits;
  return local.length === 9 ? `${local.slice(0,3)} ${local.slice(3,6)} ${local.slice(6)}` : String(raw || '').trim();
};
const imageSrc = service => /^(?:data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/]+=*|https?:\/\/[^\s]+)$/i.test(service.icon || '')
  ? service.icon : `/tratamientos/${treatmentPhotoId(service.icon, service.category)}.webp`;
const action = (label, href=bookingHref, kind='solid') => `<a class="action ${kind}" href="${text(href)}">${text(label)}</a>`;

export function publicSiteOrigin(value = '') {
  try { const url = new URL(value); if (url.protocol === 'https:' && !url.username && !url.password) return url.origin; } catch {}
  return 'https://bettynails.es';
}

export function renderPublicHome({ content = {}, config = {}, services = [], offers = [], gallery = [] } = {}) {
  const c = { ...SITE_CONTENT_DEFAULTS, ...content };
  const theme = isTheme(c.web_theme) ? c.web_theme : SITE_CONTENT_DEFAULTS.web_theme;
  const heroPhoto = theme === 'alternative' ? ['/manicura-lima.webp', 'Nail art en lima, negro y cromo']
    : theme === 'natural' ? ['/manicura-natural.webp', 'Manicura en rosa translúcido sobre lino']
    : ['/manicura-cereza.webp', 'Manicura almendrada en rojo cereza sobre seda'];
  const phone = phoneDigits(config.phone);
  const whatsapp = whatsappDigits(config.whatsapp);
  const waLink = whatsapp ? `https://wa.me/${whatsapp}?text=${encodeURIComponent('Hola, quiero pedir cita en Bettynails')}` : '';
  const published = services.filter(s => s.active !== 0 && s.active !== false);
  const serviceCards = published.map(s => `<article class="treatment service-card">
      <span class="service-picture"><img src="${text(imageSrc(s))}" alt="" width="960" height="640" loading="lazy"></span>
      <span class="service-body"><h3 class="service-name">${text(s.name)}</h3><span class="detail">${text(s.shortDescription || s.description)}</span>
      <span class="duration">${text(s.durationEstimate || (s.duration ? `${s.duration} min` : 'Duración a consultar'))}<strong>${s.price ? `${text(Number(s.price).toLocaleString('es-ES'))} €` : 'Precio a consultar'}</strong></span></span>
      <a class="service-arrow" href="${bookingHref}" aria-label="Reservar ${text(s.name)}">↗</a></article>`).join('');
  const discount = offers.map(o => `<article class="treatment"><strong>${text(o.badge || 'Oferta')} ${text(o.discountValue)}</strong><h3>${text(o.title)}</h3><p>${text(o.description)}</p>${o.endDate ? `<small>Válida hasta el ${text(new Date(o.endDate + 'T12:00:00').toLocaleDateString('es-ES'))}</small>` : ''}${action(c.hero_cta_booking)}</article>`).join('');
  const galleryCards = gallery.map(g => `<figure class="w-[82%] shrink-0 snap-center sm:w-auto"><img class="aspect-square w-full object-cover" src="/api/gallery/${encodeURIComponent(g.id)}/image" alt="${text(g.title || 'Trabajo de Bettynails')}" loading="lazy">${g.title || g.caption ? `<figcaption class="py-3 text-sm"><strong class="block">${text(g.title)}</strong>${text(g.caption)}</figcaption>` : ''}</figure>`).join('');
  const contact = phone ? `<a class="direct" href="tel:${text(phone)}">${text(phoneText(phone))}</a>` : '';
  const wa = waLink ? action(c.hero_cta_whatsapp, waLink, 'subtle') : action('Ver servicios','#servicios','subtle');
  const socials = [['Instagram',c.instagram_url],['Facebook',c.facebook_url],['TikTok',c.tiktok_url]].filter(([,url])=>/^https:\/\/[^\s]+$/i.test(url || '')).map(([name,url])=>`<a href="${text(url)}" rel="noreferrer">${name}</a>`).join(' ');
  return `<div data-theme="${text(theme)}" class="site flex min-h-screen flex-col">
    <header class="top-bar"><div class="shell nav-inner"><a href="/" class="wordmark wordmark-compact">Betty<i>nails</i></a><nav class="nav-links" aria-label="Navegación principal"><a href="/">Inicio</a><a href="#servicios">Servicios</a></nav><div class="nav-actions">${action('Reservar')}</div></div></header>
    <main class="flex-1"><div class="hero-wrap"><section class="hero"><div class="hero-copy"><p class="eyebrow">${text(c.hero_kicker)}</p><h1>${text(c.hero_title)} <em>${text(c.hero_title_highlight)}</em></h1><p class="intro">${text(c.hero_subtitle)}</p><div class="hero-links">${action(c.hero_cta_booking)}${wa}</div>${contact}</div><div class="hero-picture"><img src="${heroPhoto[0]}" alt="${heroPhoto[1]}" width="1254" height="1254" fetchpriority="high"></div></section></div>
    ${discount ? `<section class="shell treatments" aria-label="Ofertas vigentes"><p class="eyebrow">Ofertas especiales</p><div class="service-grid">${discount}</div></section>` : ''}
    <section id="servicios" class="shell treatments"><div class="section-head"><div><p class="eyebrow">${text(c.services_kicker)}</p><h2>${text(c.services_title)}</h2></div><p>${text(c.services_intro)}</p></div>${serviceCards ? `<div class="service-grid treatment-grid">${serviceCards}</div>` : `<p>${text(c.services_empty)}</p>`}</section>
    ${galleryCards ? `<section class="shell treatments"><div class="section-head"><div><p class="eyebrow">${text(c.gallery_kicker)}</p><h2>${text(c.gallery_title)}</h2></div>${action(c.gallery_cta)}</div><div class="flex snap-x snap-mandatory gap-5 overflow-x-auto sm:grid sm:grid-cols-2 lg:grid-cols-3">${galleryCards}</div></section>` : ''}
    <section class="closing"><div class="shell"><div><h2>${text(c.closing_title)}</h2><p>${text(c.closing_subtitle)}</p></div><div class="flex flex-wrap gap-4">${action(c.closing_cta_booking)}${waLink ? action(c.hero_cta_whatsapp,waLink,'subtle') : ''}</div></div></section></main>
    <footer class="site-footer bottom-safe"><div class="shell"><div class="footer-row"><strong>Bettynails</strong>${config.hours ? `<p class="whitespace-pre-line">${text(config.hours)}</p>` : ''}${contact}${waLink ? `<a href="${text(waLink)}">WhatsApp</a>` : ''}${socials}</div><div class="footer-row footer-legal"><span>Bettynails</span><a href="https://tecnologiaalcala.es">Un producto de Tecnología Alcalá</a></div></div></footer>
    <noscript><p class="shell">Para seleccionar una fecha y enviar una solicitud de cita, activa JavaScript en tu navegador.</p></noscript></div>`;
}

// Replace the Vite shell only for the public home page. Replacement callbacks (not
// string expressions) prevent text such as $& from acquiring substitution meaning.
export function renderPublicDocument(template, data, origin) {
  return template.replace('</head>', () => `<link rel="canonical" href="${text(origin)}/">\n  </head>`)
    .replace('<div id="root"></div>', () => `<div id="root">${renderPublicHome(data)}</div>`);
}

export const renderRobots = origin => `User-agent: *\nAllow: /\nSitemap: ${origin}/sitemap.xml\n`;
export const renderSitemap = origin => `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>${text(origin)}/</loc></url></urlset>\n`;
