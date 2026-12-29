import { ServicePhoto } from './ServicePhoto';
import React, { useEffect, useId, useState } from 'react';
import {
  ArrowDownIcon as ArrowDown,
  ArrowUpRightIcon as ArrowUpRight,
  ClockIcon as Clock3,
  PhoneIcon as Phone
} from '@phosphor-icons/react';
import { apiService, formatPhoneDisplay, SERVICES_UPDATED_EVENT } from '../data/api';
import type { Website } from '../data/useWebsite';
import { readLogo } from '../data/logo';
import { IconWhatsApp, renderBeautyIcon } from './BeautyIcons';

type PublicService = {
  id: string;
  name: string;
  description?: string;
  shortDescription?: string;
  duration?: number | null;
  durationEstimate?: string;
  price?: number | null;
  category?: string;
  icon?: string;
};

type PublicOffer = { id: string; title: string; description?: string; badge?: string; discountValue?: string; endDate?: string };
type GalleryItem = { id: string; photoBase64?: string; title?: string; caption?: string };
type Props = { site: Website; scrollToServices: boolean; onBookService: (serviceId?: string) => void };

function Seal({ logo }: { logo?: string }) {
  const id = useId();
  const { mark } = readLogo(logo);
  return <div className="seal" data-monogram={mark === 'monogram' || undefined} aria-hidden="true">
    <svg viewBox="0 0 120 120">
      <defs><path id={id} d="M60 60m-44 0a44 44 0 1 1 88 0a44 44 0 1 1-88 0" /></defs>
      <text><textPath href={`#${id}`} textLength="273">BETTYNAILS ✦ NAIL STUDIO ✦ </textPath></text>
    </svg>
    {renderBeautyIcon(mark, 'seal-mark')}
  </div>;
}

const heroPhotos = {
  classic: { src: '/manicura-cereza.webp', alt: 'Manicura almendrada en rojo cereza sobre seda' },
  alternative: { src: '/manicura-lima.webp', alt: 'Nail art en lima, negro y cromo' },
  natural: { src: '/manicura-natural.webp', alt: 'Manicura en rosa translúcido sobre lino' },
};

export function Hero({ content, theme = content.web_theme, logo, whatsappUrl, phone, onBook }: {
  theme?: string;
  content: Record<string, string>; logo?: string; whatsappUrl?: string; phone?: string; onBook?: () => void;
}) {
  const photo = theme === 'alternative' || theme === 'natural' ? heroPhotos[theme] : heroPhotos.classic;
  return <div className="hero-wrap">
    <section className="hero">
      <div className="hero-copy">
        <p className="eyebrow">{content.hero_kicker}</p>
        <h1>{content.hero_title} <em>{content.hero_title_highlight}</em></h1>
        <p className="intro">{content.hero_subtitle}</p>
        <div className="hero-links">
          <button className="action solid" onClick={onBook}>{content.hero_cta_booking}<ArrowUpRight /></button>
          {whatsappUrl
            ? <a className="action subtle" href={whatsappUrl} target="_blank" rel="noreferrer"><IconWhatsApp className="size-5" />{content.hero_cta_whatsapp}</a>
            : <a className="action subtle" href="#servicios">Ver servicios<ArrowDown /></a>}
        </div>
        {phone && <a className="direct" href={`tel:${phone}`}><Phone size={15} />{formatPhoneDisplay(phone)}</a>}
      </div>
      <div className="hero-picture">
        <img src={photo.src} alt={photo.alt} width="1254" height="1254" fetchPriority="high" />
        <Seal logo={logo} />
      </div>
    </section>
  </div>;
}

export function HomeViewV2({ site, scrollToServices, onBookService: book }: Props) {
  const { config, content: c, phone, whatsappUrl } = site;
  const [services, setServices] = useState<PublicService[]>([]);
  const [gallery, setGallery] = useState<GalleryItem[]>([]);
  const [offers, setOffers] = useState<PublicOffer[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    const load = async () => {
      const catalog = await apiService.getServices();
      if (active) {
        setServices(Array.isArray(catalog) ? catalog.filter(s => s.active !== 0 && s.active !== false) : []);
        setLoading(false);
      }
    };
    load();
    apiService.getGallery().then(data => {
      if (active && Array.isArray(data)) setGallery(data.filter(photo => photo.photoBase64));
    });
    apiService.getPublicOffers().then(data => {
      if (active && Array.isArray(data)) setOffers(data);
    });
    window.addEventListener(SERVICES_UPDATED_EVENT, load);
    return () => {
      active = false;
      window.removeEventListener(SERVICES_UPDATED_EVENT, load);
    };
  }, []);

  useEffect(() => {
    if (scrollToServices && site.ready && !loading) document.getElementById('servicios')?.scrollIntoView();
  }, [scrollToServices, loading, site.ready]);

  if (!site.ready) return <div className="min-h-[65vh]" aria-busy="true" />;
  return <>
    <Hero content={c} theme={site.theme} logo={config.logo} phone={phone} whatsappUrl={whatsappUrl} onBook={() => book()} />
    {offers.length > 0 && <section className="shell treatments" aria-label="Ofertas vigentes">
      <p className="eyebrow">Ofertas especiales</p>
      <div className="service-grid">
        {offers.map(o => <article key={o.id} className="treatment">
          <strong>{o.badge || 'Oferta'} {o.discountValue}</strong>
          <h3>{o.title}</h3>
          <p>{o.description}</p>
          {o.endDate && <small>Válida hasta el {new Date(o.endDate + 'T12:00:00').toLocaleDateString('es-ES')}</small>}
          <button className="action solid" onClick={() => book()}>{c.hero_cta_booking}<ArrowUpRight /></button>
        </article>)}
      </div>
    </section>}

    <section id="servicios" className="shell treatments">
      <div className="section-head">
        <div><p className="eyebrow">{c.services_kicker}</p><h2>{c.services_title}</h2></div>
        <p>{c.services_intro}</p>
      </div>
      {loading ? <p role="status">Cargando servicios…</p> : !services.length ? <p>{c.services_empty}</p> :
        <div className="service-grid treatment-grid">
          {services.map(service => (
            <button key={service.id} className="treatment service-card" onClick={() => book(service.id)} aria-label={`Reservar ${service.name}`}>
              <span className="service-picture"><ServicePhoto service={service} /></span>
              <span className="service-body">
                <span className="service-name">{service.name}</span>
                <span className="detail">{service.shortDescription || service.description}</span>
                <span className="duration">
                  <Clock3 size={15} />{service.durationEstimate || (service.duration ? `${service.duration} min` : 'Duración a consultar')}
                  <strong>{service.price ? `${service.price.toLocaleString('es-ES')} €` : 'Precio a consultar'}</strong>
                </span>
              </span>
              <span className="service-arrow"><ArrowUpRight size={20} /></span>
            </button>
          ))}
        </div>}
      {whatsappUrl && <p className="mt-7 text-center text-sm">¿Tienes dudas? <a className="underline underline-offset-4" href={whatsappUrl} target="_blank" rel="noreferrer">Te asesoramos por WhatsApp</a></p>}
    </section>

    {gallery.length > 0 && <section className="shell treatments">
      <div className="section-head">
        <div><p className="eyebrow">{c.gallery_kicker}</p><h2>{c.gallery_title}</h2></div>
        <button className="action solid" onClick={() => book()}>{c.gallery_cta}<ArrowUpRight /></button>
      </div>
      <div className="flex snap-x snap-mandatory gap-5 overflow-x-auto sm:grid sm:grid-cols-2 lg:grid-cols-3">
        {gallery.map(item => (
          <figure key={item.id} className="w-[82%] shrink-0 snap-center sm:w-auto">
            <img className="aspect-square w-full object-cover" src={item.photoBase64} alt={item.title || 'Trabajo de Bettynails'} loading="lazy" />
            {(item.title || item.caption) && <figcaption className="py-3 text-sm">
              <strong className="block">{item.title}</strong>{item.caption}
            </figcaption>}
          </figure>
        ))}
      </div>
    </section>}

    <section className="closing">
      <div className="shell">
        <div><h2>{c.closing_title}</h2><p>{c.closing_subtitle}</p></div>
        <div className="flex flex-wrap gap-4">
          <button className="action solid" onClick={() => book()}>{c.closing_cta_booking}<ArrowUpRight /></button>
          {whatsappUrl && <a className="action subtle" href={whatsappUrl} target="_blank" rel="noreferrer"><IconWhatsApp className="size-5" />{c.hero_cta_whatsapp}</a>}
        </div>
      </div>
    </section>
  </>;
}
