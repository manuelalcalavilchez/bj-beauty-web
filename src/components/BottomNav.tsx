import React, { useEffect, useState } from 'react';
import { Home, Sparkles, CalendarPlus, BookmarkCheck, MessageCircle } from 'lucide-react';

interface BottomNavProps {
  activeTab: string;
  setActiveTab: (tab: string) => void;
  whatsappUrl: string;
  bookingCount?: number;
}

const itemBase =
  'flex h-full min-w-[56px] flex-1 flex-col items-center justify-center gap-0.5 rounded-xl text-[11px] font-semibold leading-none transition-colors';

export const BottomNav: React.FC<BottomNavProps> = ({
  activeTab,
  setActiveTab,
  whatsappUrl,
  bookingCount = 0,
}) => {
  const [servicesActive, setServicesActive] = useState(false);

  useEffect(() => {
    if (activeTab !== 'home') setServicesActive(false);
  }, [activeTab]);

  const goHome = () => {
    setActiveTab('home');
    window.setTimeout(() => window.scrollTo({ top: 0, behavior: 'smooth' }), 0);
  };

  const goServices = () => {
    setServicesActive(true);
    setActiveTab('home');
    window.setTimeout(() => {
      document.getElementById('servicios')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 60);
  };

  return (
    <nav
      aria-label="Navegación inferior"
      className="bj-nav-safe fixed inset-x-0 bottom-0 z-40 border-t border-[#E3C77A]/70 bg-[#FFF7FA]/95 backdrop-blur-md lg:hidden"
    >
      <div className="mx-auto flex h-[62px] max-w-md items-stretch justify-between px-2">
        <button
          type="button"
          onClick={goHome}
          aria-current={activeTab === 'home' && !servicesActive ? 'page' : undefined}
          className={`${itemBase} ${
            activeTab === 'home' && !servicesActive
              ? 'text-[#E0407F]'
              : 'text-[#2B0F1E]/60 active:text-[#2B0F1E]'
          }`}
        >
          <Home className="h-[22px] w-[22px]" aria-hidden="true" />
          <span>Inicio</span>
        </button>

        <button
          type="button"
          onClick={goServices}
          aria-current={servicesActive ? 'page' : undefined}
          className={`${itemBase} ${
            servicesActive ? 'text-[#E0407F]' : 'text-[#2B0F1E]/60 active:text-[#2B0F1E]'
          }`}
        >
          <Sparkles className="h-[22px] w-[22px]" aria-hidden="true" />
          <span>Servicios</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('booking')}
          aria-label="Solicitar cita"
          className="relative -mt-6 flex h-14 w-14 shrink-0 items-center justify-center self-start rounded-full border-4 border-[#FDEEF3] bg-[#2B0F1E] text-[#FDEEF3] shadow-[0_10px_24px_rgba(43,15,30,0.35)] transition-transform active:scale-95"
        >
          <CalendarPlus className="h-6 w-6 text-[#E0407F]" aria-hidden="true" />
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('mybookings')}
          aria-current={activeTab === 'mybookings' ? 'page' : undefined}
          className={`${itemBase} ${
            activeTab === 'mybookings'
              ? 'text-[#E0407F]'
              : 'text-[#2B0F1E]/60 active:text-[#2B0F1E]'
          }`}
        >
          <span className="relative">
            <BookmarkCheck className="h-[22px] w-[22px]" aria-hidden="true" />
            {bookingCount > 0 && (
              <span className="absolute -right-2 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#E0407F] px-1 text-[9px] font-bold text-white">
                {bookingCount}
              </span>
            )}
          </span>
          <span>Mis citas</span>
        </button>

        <a
          href={whatsappUrl}
          target="_blank"
          rel="noreferrer"
          className={`${itemBase} text-[#2B0F1E]/60 active:text-[#2B0F1E]`}
        >
          <MessageCircle className="h-[22px] w-[22px] text-[#25D366]" aria-hidden="true" />
          <span>WhatsApp</span>
        </a>
      </div>
    </nav>
  );
};
