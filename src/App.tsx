import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Navbar } from './components/Navbar';
import { BottomNav } from './components/BottomNav';
import { Footer } from './components/Footer';
import { HomeViewV2 as HomeView } from './components/HomeViewV2';
import { BookingRequest } from './components/BookingRequest';
import { MyBookingsView } from './components/MyBookingsView';
import { IconWhatsApp } from './components/BeautyIcons';
import { useWebsite } from './data/useWebsite';
import { DEFAULT_THEME } from '../website.js';
import { Appointment, CustomDesign, GiftCard, NailCatalogStyle } from './types';
import { NAIL_STYLES_CATALOG } from './data/mockData';
import { apiService } from './data/api';

const AdminPanel = React.lazy(() => import('./components/AdminPanel').then(module => ({ default: module.AdminPanel })));

export default function App() {
  const [activeTab, setActiveTab] = useState<string>(() => {
    const requestedView = new URLSearchParams(window.location.search).get('view');
    return ['booking', 'mybookings', 'admin'].includes(requestedView || '') ? requestedView! : 'home';
  });
  const [bookingServiceId, setBookingServiceId] = useState<string>('');
  const site = useWebsite();
  const { whatsappDigits, whatsappUrl } = site;
  const [scrollToServices, setScrollToServices] = useState(false);
  // Citas y diseños: persistidos en SQLite a través de la API (server.js)
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [customDesigns, setCustomDesigns] = useState<CustomDesign[]>([]);

  const [catalogStyles, setCatalogStyles] = useState<NailCatalogStyle[]>(() => {
    const saved = localStorage.getItem('bettynails_catalog_styles');
    if (saved) {
      try { return JSON.parse(saved); } catch (e) { /* ignore */ }
    }
    return NAIL_STYLES_CATALOG;
  });

  const [giftCards, setGiftCards] = useState<GiftCard[]>(() => {
    const saved = localStorage.getItem('bettynails_giftcards');
    if (saved) {
      try { return JSON.parse(saved); } catch (e) { /* ignore */ }
    }
    return [];
  });

  useEffect(() => {
    localStorage.setItem('bettynails_catalog_styles', JSON.stringify(catalogStyles));
  }, [catalogStyles]);

  useEffect(() => {
    localStorage.setItem('bettynails_giftcards', JSON.stringify(giftCards));
  }, [giftCards]);

  // Cada cambio de vista en móvil debe empezar arriba (la app anterior conservaba el scroll).
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' });
  }, [activeTab]);

  const handleAddBooking = async (appt: Appointment) => {
    const result = await apiService.createAppointment(appt);
    if (result?.success) {
      setAppointments(prev => [appt, ...prev]);
    } else {
      alert('No se pudo guardar la cita en el servidor. Comprueba que la API esté en marcha (npm run server).');
    }
  };

  const handleSaveDesign = async (design: CustomDesign) => {
    const result = await apiService.createDesign(design);
    if (result?.success) {
      setCustomDesigns(prev => [design, ...prev]);
    } else {
      alert('No se pudo guardar el diseño en el servidor. Comprueba que la API esté en marcha (npm run server).');
    }
  };

  const handleAddToCatalog = (design: CustomDesign) => {
    const newStyle: NailCatalogStyle = {
      id: `custom_${design.id}`,
      name: `Diseño ${design.code} (${design.clientName})`,
      bgGradient: 'from-[#2B0F1E] via-[#E0407F]/40 to-[#A32A5F]',
      accent: '#E0407F',
      badge: 'Exclusivo Dueña',
      isCustom: true
    };
    if (!catalogStyles.some(s => s.id === newStyle.id)) {
      setCatalogStyles(prev => [newStyle, ...prev]);
      alert(`¡Diseño ${design.code} añadido al muestrario con éxito! Ya está disponible en el muestrario.`);
    } else {
      alert('Este diseño ya está en el muestrario.');
    }
  };

  const handleSelectTab = (tab: string) => {
    if (tab === 'booking') setBookingServiceId('');
    if (tab === 'services' && activeTab === 'home') {
      document.getElementById('servicios')?.scrollIntoView({ behavior: 'smooth' });
      return;
    }
    if (tab === 'home' && activeTab === 'home') window.scrollTo({ top: 0, behavior: 'smooth' });
    setScrollToServices(tab === 'services');
    setActiveTab(tab === 'services' ? 'home' : tab);
  };

  const handleBookService = (serviceId?: string) => {
    setBookingServiceId(serviceId || '');
    setActiveTab('booking');
  };

  const activeBookingCount = appointments.filter(a => a.status === 'Confirmada').length;

  return (
    <div data-theme={activeTab === 'admin' ? DEFAULT_THEME : site.theme} className="site flex min-h-screen flex-col">
      {site.preview && <div className="preview-notice">Vista previa · Las reservas son reales <a href="/">Salir</a></div>}
      {/* Top Navbar */}
      <Navbar 
        activeTab={activeTab} 
        setActiveTab={handleSelectTab} 
        bookingCount={activeBookingCount} 
        site={site}
      />

      {/* Main View Switcher */}
      <main className="flex-1">
        <AnimatePresence mode="wait">
          <motion.div
            key={activeTab}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ duration: 0.25, ease: 'easeOut' }}
          >
        {activeTab === 'home' && (
          <HomeView 
            site={site}
            scrollToServices={scrollToServices}
            onBookService={handleBookService}
          />
        )}
        {activeTab === 'booking' && (
          <BookingRequest
            setActiveTab={handleSelectTab}
            initialServiceId={bookingServiceId}
            whatsappDigits={whatsappDigits}
          />
        )}
        {activeTab === 'mybookings' && (
          <MyBookingsView setActiveTab={handleSelectTab} />
        )}
        {activeTab === 'admin' && (
          <React.Suspense fallback={<p className="p-8">Cargando Staff…</p>}>
            <AdminPanel
              appointments={appointments}
              setAppointments={setAppointments}
              customDesigns={customDesigns}
              setCustomDesigns={setCustomDesigns}
              catalogStyles={catalogStyles}
              setCatalogStyles={setCatalogStyles}
              onAddToCatalog={handleAddToCatalog}
            />
          </React.Suspense>
        )}
          </motion.div>
        </AnimatePresence>
      </main>

      {/* Footer */}
      <Footer site={site} />

      {/* Mobile Bottom Navigation */}
      <BottomNav 
        activeTab={activeTab} 
        setActiveTab={handleSelectTab} 
        whatsappUrl={whatsappUrl}
        bookingCount={activeBookingCount}
      />

      {
        whatsappUrl && activeTab !== 'admin' && (
          <a className="floating-chat hidden lg:flex" href={whatsappUrl} target="_blank" rel="noreferrer" aria-label="Contactar por WhatsApp">
            <IconWhatsApp className="size-6" />
          </a>
        )
      }
    </div>
  );
}
