import React, { useEffect, useState } from 'react';
import {
  CalendarPlusIcon as CalendarDays,
  CalendarCheckIcon as CalendarHeart,
  ListIcon as Menu,
  XIcon as X,
  HouseIcon as Store,
  SquaresFourIcon as LayoutGrid,
  UserCircleIcon as KeyRound,
  PhoneIcon as Phone
} from '@phosphor-icons/react';
import { BettyLogo } from './BettyLogo';
import { IconWhatsApp } from './BeautyIcons';
import { formatPhoneDisplay } from '../data/api';
import type { Website } from '../data/useWebsite';

interface NavbarProps {
  activeTab: string;
  setActiveTab: (tab: string) => void;
  bookingCount: number;
  site: Website;
}

export function Navbar({ activeTab, setActiveTab, bookingCount, site }: NavbarProps) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open) return;
    const close = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    window.addEventListener('keydown', close);
    return () => window.removeEventListener('keydown', close);
  }, [open]);
  function go(tab: string) {
    setOpen(false);
    setActiveTab(tab);
  }
  const links = [
    { id: 'home', title: 'Inicio', icon: Store },
    { id: 'services', title: 'Servicios', icon: LayoutGrid },
    { id: 'mybookings', title: 'Mis citas', icon: CalendarHeart },
    { id: 'admin', title: 'Staff', icon: KeyRound },
  ];

  return <header className="top-bar">
    <div className="shell nav-inner">
      <button onClick={() => go('home')} aria-label="Bettynails · Ir al inicio">
        <BettyLogo logoIcon={site.config.logo} />
      </button>
      {open && <button className="menu-shade lg:hidden" tabIndex={-1} aria-label="Cerrar navegación" onClick={() => setOpen(false)} />}
      <nav className={`nav-links ${open ? 'is-open' : ''}`} aria-label="Navegación principal" id="site-nav">
        {links.map(({ id, title, icon: Icon }) => (
          <button key={id} onClick={() => go(id)} aria-current={activeTab === id ? 'page' : undefined}>
            <Icon size={18} weight={activeTab === id ? 'fill' : 'regular'} />
            {title}{id === 'mybookings' && bookingCount > 0 && ` (${bookingCount})`}
          </button>
        ))}
        {site.phone && <a className="lg:hidden" href={`tel:${site.phone}`}><Phone size={17} />{formatPhoneDisplay(site.phone)}</a>}
        {site.whatsappUrl && <a className="lg:hidden" href={site.whatsappUrl} target="_blank" rel="noreferrer"><IconWhatsApp className="size-5" />WhatsApp</a>}
      </nav>
      <div className="nav-actions">
        <button className="action solid" onClick={() => go('booking')}><CalendarDays size={17} />Reservar</button>
        <button className="size-11 grid place-items-center lg:hidden" aria-controls="site-nav" aria-expanded={open} aria-label={open ? 'Cerrar menú' : 'Abrir menú'} onClick={() => setOpen(!open)}>
          {open ? <X size={24} /> : <Menu size={24} />}
        </button>
      </div>
    </div>
  </header>;
}
