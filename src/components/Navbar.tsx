import React, { useEffect, useState } from 'react';
import {
  Calendar,
  UserCheck,
  BookmarkCheck,
  Menu,
  X,
  Home,
  Sparkles,
  MessageCircle,
  Phone,
} from 'lucide-react';
import { BJLogo } from './BJLogo';
import { apiService, formatPhoneDisplay } from '../data/api';

interface NavbarProps {
  activeTab: string;
  setActiveTab: (tab: string) => void;
  bookingCount: number;
  whatsappUrl: string;
}

export const Navbar: React.FC<NavbarProps> = ({
  activeTab,
  setActiveTab,
  bookingCount,
  whatsappUrl,
}) => {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [phone, setPhone] = useState('611296406');

  useEffect(() => {
    let cancelled = false;
    apiService.getConfig().then((cfg) => {
      if (!cancelled && cfg?.phone) setPhone(String(cfg.phone));
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const phoneDigits = String(phone).replace(/[^\d+]/g, '') || '611296406';
  const phoneDisplay = formatPhoneDisplay(phone, '611 296 406');

  const navItems = [
    { id: 'home', label: 'Inicio', icon: Home },
    { id: 'services', label: 'Servicios', icon: Sparkles },
    { id: 'mybookings', label: 'Mis Citas', badge: bookingCount > 0 ? bookingCount : undefined, icon: BookmarkCheck },
    { id: 'admin', label: 'Cabina Staff', icon: UserCheck },
  ];

  const handleNavClick = (tabId: string) => {
    if (tabId === 'services') {
      setActiveTab('home');
      setMobileMenuOpen(false);
      window.setTimeout(() => {
        document.getElementById('servicios')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 120);
      return;
    }
    setActiveTab(tabId);
    setMobileMenuOpen(false);
  };

  return (
    <header className="sticky top-0 z-50 border-b border-[#E3C77A]/60 bg-[#FFF7FA]/95 backdrop-blur-md">
      <div className="mx-auto flex h-14 max-w-5xl items-center justify-between gap-3 px-3 sm:h-[60px] sm:px-4 lg:h-auto lg:px-12 lg:py-3.5">
        <button
          onClick={() => handleNavClick('home')}
          className="flex min-h-11 shrink-0 cursor-pointer items-center whitespace-nowrap rounded-md text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E0407F]"
          aria-label="Ir al inicio"
        >
          <BJLogo variant="compact" />
        </button>

        <nav aria-label="Navegación principal" className="hidden lg:flex items-center gap-7 text-xs uppercase tracking-wider font-semibold text-[#5D4A57]">
          {navItems.map((item) => {
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => handleNavClick(item.id)}
                aria-current={isActive ? 'page' : undefined}
                className={`py-1.5 border-b-2 transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5 ${
                  isActive
                    ? 'border-[#E0407F] text-[#14101A]'
                    : 'border-transparent hover:border-[#E3C77A] hover:text-[#14101A]'
                }`}
              >
                <span>{item.label}</span>
                {item.badge !== undefined && (
                  <span className="text-[11px] font-bold text-[#E0407F] tabular-nums">
                    ({item.badge})
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="flex shrink-0 items-center gap-2 sm:gap-3">
          <button
            onClick={() => handleNavClick('booking')}
            className="flex h-11 items-center gap-1.5 whitespace-nowrap rounded-full bg-[#E0407F] px-3.5 text-[11px] font-semibold uppercase tracking-wider text-white shadow-[0_6px_20px_rgba(224,64,127,0.25)] transition-colors hover:bg-[#C8326D] active:bg-[#C8326D] sm:px-5 sm:text-xs sm:tracking-widest"
          >
            <Calendar className="h-4 w-4" aria-hidden="true" />
            <span>Reservar</span>
          </button>
          <button
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            className="flex h-11 w-11 items-center justify-center rounded-full border border-[#E3C77A] bg-white/80 text-[#14101A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E0407F] lg:hidden"
            aria-label={mobileMenuOpen ? 'Cerrar menú' : 'Abrir menú'}
            aria-expanded={mobileMenuOpen}
          >
            {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {mobileMenuOpen && (
        <>
          <button
            type="button"
            aria-label="Cerrar menú"
            tabIndex={-1}
            onClick={() => setMobileMenuOpen(false)}
            className="fixed inset-0 top-14 z-40 bg-[#14101A]/25 backdrop-blur-[1px] sm:top-[60px] lg:hidden"
          />
          <div className="absolute left-0 right-0 top-full z-50 max-h-[calc(100dvh-3.5rem)] overflow-y-auto border-b border-[#E3C77A] bg-[#FFF7FA] p-4 shadow-xl lg:hidden">
            <nav aria-label="Navegación móvil" className="flex flex-col gap-2">
              {navItems.map((item) => {
                const Icon = item.icon;
                const isActive = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    onClick={() => handleNavClick(item.id)}
                    className={`flex min-h-12 w-full items-center justify-between rounded-xl border px-4 text-left text-xs font-semibold uppercase tracking-wider transition-colors ${
                      isActive
                        ? 'border-[#E3C77A] bg-[#F9C9DA]/60 text-[#14101A]'
                        : 'border-[#E3C77A]/40 bg-white/80 text-[#5D4A57] hover:text-[#14101A]'
                    }`}
                  >
                    <span className="flex items-center gap-3">
                      <Icon className="h-4 w-4 text-[#E0407F]" aria-hidden="true" />
                      <span>{item.label}</span>
                    </span>
                    {item.badge !== undefined && (
                      <span className="text-xs font-bold tabular-nums text-[#E0407F]">{item.badge}</span>
                    )}
                  </button>
                );
              })}
            </nav>

            <div className="mt-3 grid grid-cols-2 gap-2 border-t border-[#E3C77A]/40 pt-3">
              <a
                href={`tel:${phoneDigits}`}
                className="flex min-h-12 items-center justify-center gap-2 rounded-xl border border-[#E3C77A] bg-white/80 text-xs font-semibold text-[#14101A]"
              >
                <Phone className="h-4 w-4 text-[#B8923A]" aria-hidden="true" />
                <span className="tabular-nums">{phoneDisplay}</span>
              </a>
              <a
                href={whatsappUrl}
                target="_blank"
                rel="noreferrer"
                className="flex min-h-12 items-center justify-center gap-2 rounded-xl bg-[#25D366]/15 text-xs font-semibold text-[#14101A]"
              >
                <MessageCircle className="h-4 w-4 text-[#25D366]" aria-hidden="true" />
                <span>WhatsApp</span>
              </a>
            </div>
          </div>
        </>
      )}
    </header>
  );
};
