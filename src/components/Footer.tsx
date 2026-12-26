import React, { useEffect, useState } from 'react';
import { Facebook, Instagram, Music2, Phone } from 'lucide-react';
import { IconWhatsApp } from './BeautyIcons';
import { BJLogo } from './BJLogo';
import { LegalAndCookies } from './LegalAndCookies';
import {
  apiService,
  CONFIG_UPDATED_EVENT,
  CONTENT_UPDATED_EVENT,
  formatPhoneDisplay,
  normalizeWhatsAppDigits,
} from '../data/api';

export const Footer: React.FC = () => {
  const [contactConfig, setContactConfig] = useState({
    hours: '',
    phone: '611296406',
    whatsapp: '34614118598',
  });
  const [socialLinks, setSocialLinks] = useState({ instagram: '', facebook: '', tiktok: '' });

  useEffect(() => {
    let cancelled = false;
    const loadConfig = () => {
      apiService.getConfig().then((cfg) => {
        if (!cancelled && cfg && typeof cfg === 'object') {
          setContactConfig({
            hours: String(cfg.hours || ''),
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
    const loadSocialLinks = () => {
      apiService.getContent().then(data => {
        if (!cancelled && data?.content) setSocialLinks({
          instagram: data.content.instagram_url || '',
          facebook: data.content.facebook_url || '',
          tiktok: data.content.tiktok_url || ''
        });
      });
    };
    loadSocialLinks();
    window.addEventListener(CONTENT_UPDATED_EVENT, loadSocialLinks);
    return () => { cancelled = true; window.removeEventListener(CONTENT_UPDATED_EVENT, loadSocialLinks); };
  }, []);

  const whatsappDigits = normalizeWhatsAppDigits(contactConfig.whatsapp, '34614118598');
  const whatsappDisplay = formatPhoneDisplay(contactConfig.whatsapp, '614 118 598');
  const directPhoneDigits =
    String(contactConfig.phone || '611296406').replace(/[^\d+]/g, '') || '611296406';
  const directPhoneDisplay = formatPhoneDisplay(contactConfig.phone, '611 296 406');

  return (
    <footer className="bj-bottom-safe border-t border-[#E3C77A] bg-[#FFF7FA]/85 px-4 pt-10 text-[#4A3945] lg:px-12 lg:pb-10">
      <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-6 text-center md:flex-row md:text-left">
        <div className="flex flex-col items-center gap-1.5 md:items-start">
          <BJLogo variant="compact" />
          {contactConfig.hours && <p className="max-w-xs whitespace-pre-line text-sm font-medium">{contactConfig.hours}</p>}
          <p className="max-w-xs text-[13px] leading-relaxed text-[#4A3945]">
            Estética y Bienestar · Diseño y laminado de cejas · Manicura · Pedicura
          </p>
        </div>

        <div className="flex w-full max-w-sm flex-col gap-2 sm:max-w-none sm:flex-row sm:items-center sm:justify-center sm:gap-3">
          <a
            href={`tel:${directPhoneDigits}`}
            className="inline-flex min-h-12 items-center justify-center gap-2 rounded-full border border-[#E3C77A] bg-white/70 px-4 text-[13px] font-medium text-[#14101A] transition-colors hover:border-[#E0407F] hover:text-[#E0407F]"
          >
            <Phone className="h-4 w-4 shrink-0 text-[#B8923A]" aria-hidden="true" />
            <span className="text-[#4A3945]">Directo:</span>
            <span className="font-semibold tabular-nums">{directPhoneDisplay}</span>
          </a>

          <a
            href={`https://wa.me/${whatsappDigits}?text=${encodeURIComponent(
              'Hola, quiero pedir cita en BJ Beauty'
            )}`}
            target="_blank"
            rel="noreferrer"
            className="inline-flex min-h-12 items-center justify-center gap-2 rounded-full border border-[#25D366]/60 bg-[#25D366]/10 px-4 text-[13px] font-medium text-[#14101A] transition-colors hover:border-[#25D366]"
          >
            <IconWhatsApp className="h-4 w-4 shrink-0 text-[#128C4A]" />
            <span>WhatsApp:</span>
            <span className="font-semibold tabular-nums">{whatsappDisplay}</span>
          </a>
        </div>
        {(socialLinks.instagram || socialLinks.facebook || socialLinks.tiktok) && (
          <nav aria-label="Redes sociales" className="flex items-center justify-center gap-3">
            {socialLinks.instagram && <a href={socialLinks.instagram} target="_blank" rel="noopener noreferrer" aria-label="Instagram de BJ Beauty" className="flex h-11 w-11 items-center justify-center rounded-full border border-[#E3C77A] bg-white text-[#A32A5F] transition hover:-translate-y-0.5 hover:border-[#E0407F]"><Instagram className="h-5 w-5" /></a>}
            {socialLinks.facebook && <a href={socialLinks.facebook} target="_blank" rel="noopener noreferrer" aria-label="Facebook de BJ Beauty" className="flex h-11 w-11 items-center justify-center rounded-full border border-[#E3C77A] bg-white text-[#A32A5F] transition hover:-translate-y-0.5 hover:border-[#E0407F]"><Facebook className="h-5 w-5" /></a>}
            {socialLinks.tiktok && <a href={socialLinks.tiktok} target="_blank" rel="noopener noreferrer" aria-label="TikTok de BJ Beauty" className="flex h-11 w-11 items-center justify-center rounded-full border border-[#E3C77A] bg-white text-[#A32A5F] transition hover:-translate-y-0.5 hover:border-[#E0407F]"><Music2 className="h-5 w-5" /></a>}
          </nav>
        )}
      </div>

      <div className="mx-auto mt-7 flex max-w-7xl flex-col items-center gap-3 border-t border-[#E3C77A]/50 pt-5 text-center text-[11.5px] leading-relaxed text-[#4A3945]">
        <LegalAndCookies />
        <p>© 2026 BJ Beauty · Estética y Bienestar · Tu belleza, nuestra pasión</p>
        <p>
          Un producto de{' '}
          <a
            href="https://tecnologiaalcala.es"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-8 items-center px-1 font-medium text-[#A32A5F] underline underline-offset-2 hover:text-[#E0407F]"
          >
            Tecnología Alcalá
          </a>
        </p>
      </div>
    </footer>
  );
};
