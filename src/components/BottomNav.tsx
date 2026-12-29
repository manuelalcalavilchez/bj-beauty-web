import React from 'react';
import {
  CalendarPlusIcon as CalendarDays,
  CalendarCheckIcon as CalendarHeart,
  HouseIcon as Store,
  SquaresFourIcon as LayoutGrid,
  UserCircleIcon as KeyRound
} from '@phosphor-icons/react';
import { IconWhatsApp } from './BeautyIcons';

type Props = {
  activeTab: string;
  setActiveTab: (tab: string) => void;
  whatsappUrl: string;
  bookingCount?: number;
};

export function BottomNav({ activeTab, setActiveTab, whatsappUrl, bookingCount }: Props) {
  return <nav className="bottom-nav nav-safe lg:hidden" aria-label="Navegación inferior">
    <button onClick={() => setActiveTab('home')} aria-current={activeTab === 'home' ? 'page' : undefined}><Store weight={activeTab === 'home' ? 'fill' : 'regular'} />Inicio</button>
    <button onClick={() => setActiveTab('services')}><LayoutGrid />Servicios</button>
    <button className="nav-book" onClick={() => setActiveTab('booking')}><CalendarDays />Reservar</button>
    <button onClick={() => setActiveTab('mybookings')} aria-current={activeTab === 'mybookings' ? 'page' : undefined}>
      <CalendarHeart weight={activeTab === 'mybookings' ? 'fill' : 'regular'} />Mis citas{bookingCount ? ` (${bookingCount})` : ''}
    </button>
    {whatsappUrl
      ? <a href={whatsappUrl} target="_blank" rel="noreferrer"><IconWhatsApp className="size-5" />WhatsApp</a>
      : <button onClick={() => setActiveTab('admin')} aria-current={activeTab === 'admin' ? 'page' : undefined}><KeyRound />Staff</button>}
  </nav>;
}
