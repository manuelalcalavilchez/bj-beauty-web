import { useEffect, useState } from 'react';
import { SITE_CONTENT_DEFAULTS, isTheme } from '../../website.js';
import { logoFavicon } from './logo';
import { apiService, CONFIG_UPDATED_EVENT, CONTENT_UPDATED_EVENT, normalizeWhatsAppDigits } from './api';

export type Salon = { phone?: string; whatsapp?: string; hours?: string; logo?: string };

export function useWebsite() {
  const [ready, setReady] = useState(false);
  const preview = new URLSearchParams(window.location.search).get('preview') ?? '';
  const [config, setConfig] = useState<Salon>({});
  const [content, setContent] = useState<Record<string, string>>(SITE_CONTENT_DEFAULTS);

  const theme = isTheme(preview) ? preview : content.web_theme;

  useEffect(() => {
    const link = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
    if (!link) return;
    const src = logoFavicon(config.logo);
    link.type = src.startsWith('data:') ? src.slice(5, src.indexOf(';')) : 'image/svg+xml';
    link.href = src;
  }, [config.logo]);

  useEffect(() => {
    const fallback = window.setTimeout(() => setReady(true), 1800);
    let currentConfig = 0;
    let currentContent = 0;
    const loadConfig = async () => {
      const request = ++currentConfig;
      const data = await apiService.getConfig();
      if (request === currentConfig && data) setConfig(data);
    };
    const loadContent = async () => {
      const request = ++currentContent;
      const data = await apiService.getContent();
      if (request !== currentContent) return;
      if (data?.content) setContent({ ...SITE_CONTENT_DEFAULTS, ...data.content });
      window.clearTimeout(fallback);
      setReady(true);
    };
    loadConfig();
    loadContent();
    window.addEventListener(CONFIG_UPDATED_EVENT, loadConfig);
    window.addEventListener(CONTENT_UPDATED_EVENT, loadContent);
    return () => {
      window.clearTimeout(fallback);
      currentConfig++;
      currentContent++;
      window.removeEventListener(CONFIG_UPDATED_EVENT, loadConfig);
      window.removeEventListener(CONTENT_UPDATED_EVENT, loadContent);
    };
  }, []);

  const whatsappDigits = normalizeWhatsAppDigits(config.whatsapp);
  const whatsappUrl = whatsappDigits
    ? `https://wa.me/${whatsappDigits}?text=${encodeURIComponent('Hola, quiero pedir cita en Bettynails')}`
    : '';
  const phone = (config.phone || '').replace(/[^\d+]/g, '');
  return { ready, theme, preview: isTheme(preview), config, content, whatsappDigits, whatsappUrl, phone: /^\+?\d{9,15}$/.test(phone) ? phone : '' };
}

export type Website = ReturnType<typeof useWebsite>;
