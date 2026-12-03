import React, { useEffect, useState } from 'react';
import { Calendar, Clock, ChevronRight, Phone } from 'lucide-react';
import {
  apiService,
  CONFIG_UPDATED_EVENT,
  SERVICES_UPDATED_EVENT,
  formatPhoneDisplay,
  normalizeWhatsAppDigits,
} from '../data/api';
import { SERVICES as MOCK_SERVICES } from '../data/mockData';
import {
  IconLotus,
  IconDiamond,
  IconHeartOutline,
  IconWhatsApp,
  IconProps,
  renderBeautyIcon,
} from './BeautyIcons';
import { BJLogo } from './BJLogo';

type PublicService = {
  id: string;
  name: string;
  description?: string;
  shortDescription?: string;
  duration?: number | null;
  durationMinutes?: number;
  durationEstimate?: string;
  price?: number | null;
  active?: number | boolean;
  sortOrder?: number;
  category?: string;
  icon?: string;
};

type PublicOffer = { id: string; title: string; description?: string; badge?: string; discountValue?: string; endDate?: string };

type GalleryItem = {
  id: string;
  photoBase64?: string;
  title?: string;
  caption?: string;
};

const DEFAULT_CONTENT: Record<string, string> = {
  hero_kicker: 'Estética y Bienestar',
  hero_title: 'Tu belleza,',
  hero_title_highlight: 'nuestra pasión.',
  hero_subtitle: 'Diseño y laminado de cejas, manicura y pedicura. Reserva tu cita en menos de un minuto.',
  hero_cta_booking: 'Solicitar cita',
  hero_cta_whatsapp: 'WhatsApp',
  services_kicker: 'Servicios',
  services_title: 'Nuestros servicios',
  services_subtitle: 'Cejas, manos y pies con la calidad que mereces.',
  services_empty: 'No hay servicios activos publicados.',
  gallery_kicker: 'Galería',
  gallery_title: 'Resultados que enamoran',
  gallery_cta: 'Reservar',
  closing_title: 'Reserva tu cita',
  closing_subtitle: 'Calidad en cada servicio · Tu belleza, nuestra prioridad',
  closing_cta_booking: 'Solicitar cita',
  closing_cta_whatsapp: 'Escríbenos por WhatsApp',
  instagram_url: 'https://wa.me/34614118598?text=Hola%2C%20quiero%20pedir%20cita%20en%20BJ%20Beauty',
};

const PILLARS: { icon: React.ComponentType<IconProps>; label: string }[] = [
  { icon: IconLotus, label: 'Calidad en cada servicio' },
  { icon: IconDiamond, label: 'Resultados que enamoran' },
  { icon: IconHeartOutline, label: 'Tu belleza, nuestra prioridad' },
];

const CATEGORY_LABELS: Record<string, string> = {
  cejas: 'Cejas',
  manicura: 'Manicura',
  pedicura: 'Pedicura',
};

// El panel guarda a veces frases repetidas en varios campos; limpiamos el copy público.
const sanitizeContent = (raw: Record<string, string>): Record<string, string> => {
  const merged: Record<string, string> = { ...DEFAULT_CONTENT, ...raw };
  const repeated = /cuida tus detalles, realza tu belleza\.?/gi;
  if (merged.hero_subtitle) {
    merged.hero_subtitle = merged.hero_subtitle
      .replace(repeated, '')
      .replace(/\s{2,}/g, ' ')
      .trim();
    if (merged.hero_subtitle && !/[.!?]$/.test(merged.hero_subtitle)) merged.hero_subtitle += '.';
  }
  return merged;
};

interface HomeViewProps {
  setActiveTab: (tab: string) => void;
  onBookService?: (serviceId?: string) => void;
}

export const HomeViewV2: React.FC<HomeViewProps> = ({ setActiveTab, onBookService }) => {
  const [services, setServices] = useState<PublicService[]>([]);
  const [gallery, setGallery] = useState<GalleryItem[]>([]);
  const [offers, setOffers] = useState<PublicOffer[]>([]);
  const [loading, setLoading] = useState(true);
  const [content, setContent] = useState<Record<string, string>>(DEFAULT_CONTENT);
  const [contactConfig, setContactConfig] = useState({
    phone: '611296406',
    whatsapp: '34614118598',
  });

  const c = (key: string) => content[key] || DEFAULT_CONTENT[key] || '';
  const book = (serviceId?: string) => {
    if (onBookService) onBookService(serviceId);
    else setActiveTab('booking');
  };

  useEffect(() => {
    let cancelled = false;
    apiService.getContent().then((data) => {
      if (!cancelled && data?.content) {
        setContent(sanitizeContent(data.content));
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    const loadConfig = () => {
      apiService.getConfig().then((cfg) => {
        if (!cancelled && cfg && typeof cfg === 'object') {
          setContactConfig({
            phone: String(cfg.phone || '611296406'),
            whatsapp: String(cfg.whatsapp || '34614118598'),
          });
        }
      });
    };
    loadConfig();
    window.addEventListener(CONFIG_UPDATED_EVENT, loadConfig);
    return () => {
      cancelled = true;
      window.removeEventListener(CONFIG_UPDATED_EVENT, loadConfig);
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    apiService.getPublicOffers().then(data => { if (!cancelled) setOffers(Array.isArray(data) ? data : []); });
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    let cancelled = false;
    const loadCatalog = () => {
      Promise.all([apiService.getServices(), apiService.getGallery()])
        .then(([serviceData, galleryData]) => {
          if (cancelled) return;
          const activeApiServices = (Array.isArray(serviceData) ? serviceData : [])
            .filter((s) => s.active !== 0 && s.active !== false)
            .sort((a, b) => (a.sortOrder ?? 999) - (b.sortOrder ?? 999));
          setServices(activeApiServices.length > 0 ? activeApiServices : MOCK_SERVICES);
          setGallery(
            Array.isArray(galleryData) ? galleryData.filter((g) => Boolean(g.photoBase64)) : []
          );
        })
        .catch(() => {
          if (!cancelled) {
            setServices(MOCK_SERVICES);
            setGallery([]);
          }
        })
        .finally(() => {
          if (!cancelled) setLoading(false);
        });
    };
    loadCatalog();
    window.addEventListener(SERVICES_UPDATED_EVENT, loadCatalog);
    return () => {
      cancelled = true;
      window.removeEventListener(SERVICES_UPDATED_EVENT, loadCatalog);
    };
  }, []);

  const whatsappDigits = normalizeWhatsAppDigits(contactConfig.whatsapp, '34614118598');
  const whatsappDisplay = formatPhoneDisplay(contactConfig.whatsapp, '614 118 598');
  const directPhoneDigits = String(contactConfig.phone || '611296406').replace(/[^\d+]/g, '') || '611296406';
  const directPhoneDisplay = formatPhoneDisplay(contactConfig.phone, '611 296 406');
  const whatsappUrl = `https://wa.me/${whatsappDigits}?text=${encodeURIComponent(
    'Hola, quiero pedir cita en BJ Beauty'
  )}`;

  // Evita el copy duplicado que llega desde el panel ("Cuida tus detalles" + "Cuida tus detalles, realza tu belleza").
  const servicesTitle = c('services_title');
  const rawServicesSubtitle = c('services_subtitle');
  const servicesSubtitle =
    rawServicesSubtitle &&
    servicesTitle &&
    rawServicesSubtitle.toLowerCase().includes(servicesTitle.toLowerCase())
      ? DEFAULT_CONTENT.services_subtitle
      : rawServicesSubtitle;

  const categoryChips =
    services.length > 0
      ? Array.from(
          new Set(
            services
              .map((s) => CATEGORY_LABELS[(s.category || '').toLowerCase()] || s.name)
              .filter(Boolean)
          )
        ).slice(0, 4)
      : ['Cejas', 'Manicura', 'Pedicura'];

  return (
    <div className="text-[#14101A]">
      {/* Hero */}
      <section className="mx-auto max-w-7xl px-4 pb-8 pt-5 text-center sm:px-6 sm:pb-12 sm:pt-10 lg:px-10 lg:pb-16">
        <BJLogo variant="full" className="mx-auto text-[#14101A]" />

        <p className="mt-3 text-[10px] font-semibold uppercase tracking-[0.24em] text-[#8A6C3B] sm:mt-4 sm:text-xs sm:tracking-[0.3em]">
          {c('hero_kicker')}
        </p>

        <h1 className="mx-auto mt-2 max-w-3xl text-balance font-serif text-[clamp(32px,5vw,58px)] font-bold leading-[1.08] sm:mt-3">
          {c('hero_title')}{' '}
          <span className="text-[#E0407F]">{c('hero_title_highlight')}</span>
        </h1>

        <p className="mx-auto mt-3 max-w-xl text-[13.5px] leading-relaxed text-[#5D4A57] sm:mt-4 sm:max-w-2xl sm:text-[15px]">
          {c('hero_subtitle')}
        </p>

        <div className="mt-4 hidden flex-wrap items-center justify-center gap-1.5 sm:mt-5 sm:flex sm:gap-2">
          {categoryChips.map((chip) => (
            <span
              key={chip}
              className="rounded-full border border-[#E3C77A]/80 bg-white/70 px-3 py-1 text-[11px] font-semibold text-[#5D4A57] sm:text-xs"
            >
              {chip}
            </span>
          ))}
        </div>

        <div className="mx-auto mt-5 flex w-full max-w-sm flex-col items-stretch gap-2.5 sm:mt-8 sm:max-w-none sm:flex-row sm:items-center sm:justify-center sm:gap-4">
          <button
            onClick={() => book()}
            className="flex h-[52px] w-full items-center justify-center gap-2.5 rounded-full bg-[#E0407F] px-8 text-xs font-semibold uppercase tracking-[0.18em] text-white shadow-[0_8px_24px_rgba(224,64,127,0.28)] transition-colors hover:bg-[#C8326D] active:bg-[#C8326D] sm:h-auto sm:w-auto sm:py-4"
          >
            <Calendar className="h-4 w-4" aria-hidden="true" />
            <span>{c('hero_cta_booking')}</span>
          </button>

          <a
            href={whatsappUrl}
            target="_blank"
            rel="noreferrer"
            className="bj-whatsapp-btn flex h-[52px] w-full items-center justify-center gap-2.5 rounded-full px-6 text-[15px] font-bold text-[#14101A] sm:h-auto sm:w-auto sm:py-3 sm:text-xl"
          >
            <IconWhatsApp className="h-6 w-6 shrink-0 text-[#14101A] sm:h-7 sm:w-7" aria-hidden="true" />
            <span>{c('hero_cta_whatsapp')}</span>
          </a>
        </div>

        <div className="mt-2 flex justify-center sm:mt-4">
          <a
            href={`tel:${directPhoneDigits}`}
            className="inline-flex min-h-[44px] items-center gap-1.5 text-xs font-medium text-[#5D4A57] transition-colors hover:text-[#E0407F]"
          >
            <Phone className="h-3.5 w-3.5 text-[#B8923A]" aria-hidden="true" />
            <span>o llama al</span>
            <span className="font-semibold tabular-nums text-[#14101A]">{directPhoneDisplay}</span>
          </a>
        </div>
      </section>

      {offers.length > 0 && <section aria-label="Ofertas vigentes" className="mx-auto max-w-7xl px-4 pb-8 sm:px-5 sm:pb-12">
        <div className="rounded-[2rem] border border-[#E8C9D5] bg-gradient-to-br from-white via-[#FFF7FA] to-[#FDEEF3] p-5 sm:p-7 shadow-sm">
          <div className="mb-4 text-center"><p className="text-[10px] font-bold uppercase tracking-[.24em] text-[#B8923A]">Solo por tiempo limitado</p><h2 className="mt-1 font-serif text-2xl sm:text-3xl font-bold text-[#2B0F1E]">Ofertas especiales</h2></div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">{offers.map(offer => <article key={offer.id} className="rounded-2xl border border-pink-100 bg-white p-4"><div className="flex items-start justify-between gap-2"><span className="rounded-full bg-[#FDEEF3] px-3 py-1 text-[10px] font-bold uppercase tracking-wide text-[#A32A5F]">{offer.badge || 'Oferta'}</span>{offer.discountValue && <strong className="text-sm text-[#E0407F]">{offer.discountValue}</strong>}</div><h3 className="mt-3 font-serif text-xl font-bold text-[#2B0F1E]">{offer.title}</h3>{offer.description && <p className="mt-1 text-xs leading-relaxed text-[#5D4A57]">{offer.description}</p>}{offer.endDate && <p className="mt-3 text-[10px] text-neutral-400">Válida hasta {new Date(`${offer.endDate}T12:00:00`).toLocaleDateString('es-ES')}</p>}<button onClick={()=>book()} className="mt-4 min-h-10 w-full rounded-full bg-[#2B0F1E] px-4 py-2 text-xs font-bold text-white hover:bg-[#A32A5F]">Consultar / solicitar cita</button></article>)}</div>
        </div>
      </section>}

      {/* Divisor dorado */}
      <div className="mx-auto max-w-5xl px-5">
        <hr className="gold-line" />
      </div>

      {/* Servicios */}
      <section id="servicios" className="mx-auto max-w-5xl px-4 py-10 sm:px-5 sm:py-16">
        <div className="mx-auto mb-6 max-w-xl text-center sm:mb-10">
          <p className="text-[10px] font-semibold uppercase tracking-[0.25em] text-[#B8923A] sm:text-xs">
            {c('services_kicker')}
          </p>
          <h2 className="mt-1 text-balance font-serif text-[clamp(26px,6.5vw,40px)] font-bold leading-tight">
            {servicesTitle}
          </h2>
          <p className="mt-1.5 text-[13px] text-[#5D4A57] sm:text-base">
            {servicesSubtitle}
          </p>
        </div>

        {loading ? (
          <p className="text-center text-sm text-[#5D4A57]">Cargando servicios…</p>
        ) : services.length === 0 ? (
          <div className="rounded-[22px] border border-[#E3C77A] bg-white/80 p-8 text-center text-[#5D4A57] backdrop-blur-md">
            {c('services_empty')}
          </div>
        ) : (
          <div className="grid gap-2.5 sm:grid-cols-2 sm:gap-5 lg:grid-cols-3">
            {services.map((s) => {
              const mockMatch = MOCK_SERVICES.find(
                (m) =>
                  m.id === s.id ||
                  (s.category && m.category === s.category) ||
                  m.name.toLowerCase() === s.name.toLowerCase()
              );
              const durationVal = Number(s.duration ?? s.durationMinutes ?? mockMatch?.durationMinutes);
              const hasDuration = Number.isFinite(durationVal) && durationVal > 0;
              const durationText =
                s.durationEstimate ||
                (Number(s.duration) > 0
                  ? `${Number(s.duration)} min`
                  : mockMatch?.durationEstimate || (hasDuration ? `${durationVal} min` : 'Duración a consultar'));
              const hasPrice = s.price != null && typeof s.price === 'number' && s.price > 0;

              return (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => book(s.id)}
                  aria-label={`Reservar ${s.name}`}
                  className="group flex w-full items-center gap-3 rounded-[20px] border border-[#E3C77A] bg-white/85 p-3.5 text-left shadow-sm transition-transform active:scale-[0.99] sm:flex-col sm:items-center sm:gap-0 sm:p-6 sm:text-center sm:hover:-translate-y-1"
                >
                  <div className="bj-medallion">
                    {renderBeautyIcon(s.icon, 'w-8 h-8 sm:w-11 sm:h-11', s.category)}
                  </div>

                  <div className="min-w-0 flex-1 sm:flex sm:w-full sm:flex-col sm:items-center">
                    <h3 className="font-serif text-[17px] font-bold leading-snug sm:text-[21px]">
                      {s.name}
                    </h3>
                    <p className="mt-1 line-clamp-2 text-[12.5px] leading-snug text-[#5D4A57] sm:mt-2 sm:flex-1 sm:text-sm sm:leading-relaxed">
                      {s.description || s.shortDescription || 'Consulta los detalles de este servicio.'}
                    </p>
                    <div className="mt-1.5 flex items-center gap-3 text-[11px] tabular-nums text-[#5D4A57] sm:mt-4 sm:w-full sm:justify-between sm:border-t sm:border-[#E3C77A]/50 sm:pt-3 sm:text-xs">
                      <span className="inline-flex items-center gap-1 font-medium">
                        <Clock className="h-3.5 w-3.5 shrink-0 text-[#B8923A]" aria-hidden="true" />
                        <span>{durationText}</span>
                      </span>
                      <span className="font-semibold text-[#14101A]">
                        {hasPrice ? `${Number(s.price).toLocaleString('es-ES')} €` : 'Precio a consultar'}
                      </span>
                    </div>
                  </div>

                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#E0407F]/10 text-[#E0407F] sm:hidden">
                    <ChevronRight className="h-5 w-5" aria-hidden="true" />
                  </span>

                  <span className="hidden items-center justify-center gap-1.5 rounded-full bg-[#E0407F]/10 px-4 py-2 text-[11px] font-bold uppercase tracking-wider text-[#C8326D] transition-colors group-hover:bg-[#E0407F] group-hover:text-white sm:mt-4 sm:inline-flex">
                    Reservar
                  </span>
                </button>
              );
            })}
          </div>
        )}

        <p className="mt-5 text-center text-xs text-[#5D4A57]">
          ¿No sabes qué elegir?{' '}
          <button
            type="button"
            onClick={() => book()}
            className="inline-flex min-h-11 items-center font-semibold text-[#A32A5F] underline underline-offset-4"
          >
            Te asesoramos por WhatsApp
          </button>
        </p>
      </section>

      {/* Galería real (solo cuando hay fotografías publicadas desde Staff) */}
      {gallery.length > 0 && (
        <section className="mx-auto max-w-5xl px-4 pb-10 sm:px-5 sm:pb-12">
          <div className="mx-auto mb-6 max-w-xl text-center sm:mb-8">
            <p className="text-[10px] font-semibold uppercase tracking-[0.25em] text-[#B8923A] sm:text-xs">
              {c('gallery_kicker')}
            </p>
            <h2 className="mt-1 font-serif text-[clamp(24px,6vw,36px)] font-bold">
              {c('gallery_title')}
            </h2>
          </div>

          {/* Carrusel táctil en móvil, rejilla en tablet/desktop */}
          <div className="bj-no-scrollbar -mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-1 sm:mx-0 sm:grid sm:grid-cols-2 sm:gap-5 sm:overflow-visible sm:px-0 lg:grid-cols-3">
            {gallery.map((item, index) => (
              <figure
                key={item.id}
                className="w-[82%] shrink-0 snap-center overflow-hidden rounded-[20px] border border-[#E3C77A] bg-white/80 sm:w-auto"
              >
                <div className="aspect-[4/3] overflow-hidden bg-[#F9C9DA]/30">
                  <img
                    src={item.photoBase64}
                    alt={item.title || 'Trabajo realizado en BJ Beauty'}
                    referrerPolicy="no-referrer"
                    loading={index < 2 ? 'eager' : 'lazy'}
                    decoding="async"
                    className="h-full w-full object-cover"
                  />
                </div>
                {(item.title || item.caption) && (
                  <figcaption className="p-3 text-center">
                    {item.title && (
                      <p className="font-serif text-sm font-semibold text-[#14101A]">{item.title}</p>
                    )}
                    {item.caption && (
                      <p className="mt-0.5 text-[11px] text-[#5D4A57]">{item.caption}</p>
                    )}
                  </figcaption>
                )}
              </figure>
            ))}
          </div>
          {gallery.length > 1 && (
            <p className="mt-2 text-center text-[11px] text-[#8A6C3B] sm:hidden">
              Desliza para ver más
            </p>
          )}
        </section>
      )}

      {/* Pilares y cierre */}
      <section className="mx-auto max-w-5xl px-4 pb-10 pt-2 text-center sm:px-5 sm:pb-16">
        <div className="my-4 grid grid-cols-3 gap-1 sm:my-8 sm:gap-0">
          {PILLARS.map((pillar, idx) => (
            <div
              key={pillar.label}
              className={`flex flex-col items-center gap-1.5 px-1 py-3 text-center text-[10.5px] leading-tight text-[#14101A] sm:gap-2 sm:px-5 sm:py-4 sm:text-sm ${
                idx > 0 ? 'border-l border-[#E3C77A]' : ''
              }`}
            >
              <pillar.icon className="h-7 w-7 text-[#B8923A] sm:h-9 sm:w-9" />
              <span className="font-medium">{pillar.label}</span>
            </div>
          ))}
        </div>

        <div className="pb-2 pt-5 sm:pb-4 sm:pt-8">
          <p className="mb-4 font-script text-[clamp(30px,8vw,52px)] leading-tight sm:mb-5">
            {c('closing_title')}
          </p>
          <div className="mx-auto flex w-full max-w-sm flex-col items-stretch gap-2.5 sm:max-w-none sm:flex-row sm:items-center sm:justify-center sm:gap-4">
            <button
              onClick={() => book()}
              className="flex h-[52px] w-full items-center justify-center gap-2.5 rounded-full bg-[#E0407F] px-8 text-xs font-semibold uppercase tracking-[0.18em] text-white shadow-[0_8px_24px_rgba(224,64,127,0.28)] transition-colors hover:bg-[#C8326D] sm:h-auto sm:w-auto sm:py-4"
            >
              <Calendar className="h-4 w-4" aria-hidden="true" />
              <span>{c('closing_cta_booking')}</span>
            </button>
            <a
              href={whatsappUrl}
              target="_blank"
              rel="noreferrer"
              className="bj-whatsapp-btn flex h-[52px] w-full items-center justify-center gap-2 rounded-full px-6 text-base font-bold text-[#14101A] sm:h-auto sm:w-auto sm:py-3.5 sm:text-xl"
            >
              <IconWhatsApp className="h-5 w-5 shrink-0 text-[#14101A] sm:h-6 sm:w-6" aria-hidden="true" />
              <span>{c('closing_cta_whatsapp')}</span>
            </a>
          </div>
        </div>
      </section>
    </div>
  );
};