import React from 'react';
import {
  FacebookLogoIcon as Facebook,
  InstagramLogoIcon as Instagram,
  TiktokLogoIcon as Music2,
  PhoneIcon as Phone
} from '@phosphor-icons/react';
import { IconWhatsApp } from './BeautyIcons';
import { BettyLogo } from './BettyLogo';
import { LegalAndCookies } from './LegalAndCookies';
import { formatPhoneDisplay } from '../data/api';
import type { Website } from '../data/useWebsite';

export function Footer({ site }: { site: Website }) {
  const { config, content, phone, whatsappUrl } = site;
  const socials = [
    { name: 'Instagram', href: content.instagram_url, icon: Instagram },
    { name: 'Facebook', href: content.facebook_url, icon: Facebook },
    { name: 'TikTok', href: content.tiktok_url, icon: Music2 },
  ].filter(item => item.href && /^https:\/\//i.test(item.href));

  return <footer className="site-footer bottom-safe">
    <div className="shell">
      <div className="footer-row">
        <BettyLogo logoIcon={config.logo} />
        {config.hours && <p className="whitespace-pre-line">{config.hours}</p>}
        {phone && <a href={`tel:${phone}`}><Phone size={17} />{formatPhoneDisplay(phone)}</a>}
        {whatsappUrl && <a href={whatsappUrl} target="_blank" rel="noreferrer"><IconWhatsApp className="size-5" />WhatsApp · {formatPhoneDisplay(config.whatsapp)}</a>}
        {!!socials.length && <nav aria-label="Redes sociales" className="flex gap-2">
          {socials.map(({ name, href, icon: Icon }) => <a key={name} href={href} target="_blank" rel="noopener noreferrer" aria-label={`${name} de Bettynails`}><Icon size={18} /></a>)}
        </nav>}
      </div>
      <div className="footer-row footer-legal">
        <span>© {new Date().getFullYear()} Bettynails</span>
        <LegalAndCookies />
        <a href="https://tecnologiaalcala.es" target="_blank" rel="noopener noreferrer">Un producto de Tecnología Alcalá</a>
      </div>
    </div>
  </footer>;
}
