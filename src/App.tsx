import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Navbar } from './components/Navbar';
import { BottomNav } from './components/BottomNav';
import { Footer } from './components/Footer';
import { HomeViewV2 as HomeView } from './components/HomeViewV2';
import { BookingRequest } from './components/BookingRequest';
import { AdminPanel } from './components/AdminPanel';
import { MyBookingsView } from './components/MyBookingsView';
import { WhatsAppButton } from './components/WhatsAppButton';
import { Appointment, CustomDesign, GiftCard, NailCatalogStyle } from './types';
import { NAIL_STYLES_CATALOG } from './data/mockData';
import { apiService, normalizeWhatsAppDigits } from './data/api';

const DEFAULT_WHATSAPP = '34614118598';

export default function App() {
  const [activeTab, setActiveTab] = useState<string>(() => {
    const requestedView = new URLSearchParams(window.location.search).get('view');
    return ['booking', 'mybookings', 'admin'].includes(requestedView || '') ? requestedView! : 'home';
  });
  const [bookingServiceId, setBookingServiceId] = useState<string>('');
  const [whatsappDigits, setWhatsappDigits] = useState<string>(DEFAULT_WHATSAPP);
  // Citas y diseños: persistidos en SQLite a través de la API (server.js)
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [customDesigns, setCustomDesigns] = useState<CustomDesign[]>([]);

  const [catalogStyles, setCatalogStyles] = useState<NailCatalogStyle[]>(() => {
    const saved = localStorage.getItem('bjbeauty_catalog_styles');
    if (saved) {
      try { return JSON.parse(saved); } catch (e) { /* ignore */ }
    }
    return NAIL_STYLES_CATALOG;
  });

  const [giftCards, setGiftCards] = useState<GiftCard[]>(() => {
    const saved = localStorage.getItem('bjbeauty_giftcards');
    if (saved) {
      try { return JSON.parse(saved); } catch (e) { /* ignore */ }
    }
    return [];
  });

  useEffect(() => {
    let cancelled = false;
    apiService.getConfig().then((cfg) => {
      if (!cancelled && cfg?.whatsapp) {
        setWhatsappDigits(normalizeWhatsAppDigits(cfg.whatsapp, DEFAULT_WHATSAPP));
      }
    });
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    localStorage.setItem('bjbeauty_catalog_styles', JSON.stringify(catalogStyles));
  }, [catalogStyles]);

  useEffect(() => {
    localStorage.setItem('bjbeauty_giftcards', JSON.stringify(giftCards));
  }, [giftCards]);

  // Cada cambio de vista en móvil debe empezar arriba (la app anterior conservaba el scroll).
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'auto' });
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
    setActiveTab(tab);
  };

  const handleBookService = (serviceId?: string) => {
    setBookingServiceId(serviceId || '');
    setActiveTab('booking');
  };

  const whatsappUrl = `https://wa.me/${whatsappDigits}?text=${encodeURIComponent(
    'Hola, quiero pedir cita en BJ Beauty'
  )}`;

  const activeBookingCount = appointments.filter(a => a.status === 'Confirmada').length;

  return (
    <div className="flex min-h-screen flex-col bg-transparent font-sans text-[#14101A]">
      {/* Top Navbar */}
      <Navbar 
        activeTab={activeTab} 
        setActiveTab={handleSelectTab} 
        bookingCount={activeBookingCount} 
        whatsappUrl={whatsappUrl}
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
            setActiveTab={handleSelectTab} 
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
          <AdminPanel 
            appointments={appointments}
            setAppointments={setAppointments}
            customDesigns={customDesigns}
            setCustomDesigns={setCustomDesigns}
            catalogStyles={catalogStyles}
            setCatalogStyles={setCatalogStyles}
            onAddToCatalog={handleAddToCatalog}
          />
        )}
          </motion.div>
        </AnimatePresence>
      </main>

      {/* Footer */}
      <Footer />

      {/* Mobile Bottom Navigation */}
      <BottomNav 
        activeTab={activeTab} 
        setActiveTab={handleSelectTab} 
        whatsappUrl={whatsappUrl}
        bookingCount={activeBookingCount}
      />

      <WhatsAppButton whatsappUrl={whatsappUrl} />
    </div>
  );
}
