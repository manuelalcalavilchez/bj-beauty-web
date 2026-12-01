import React from 'react';
import { MessageCircle } from 'lucide-react';

interface WhatsAppButtonProps {
  whatsappUrl?: string;
}

const DEFAULT_URL =
  'https://wa.me/34614118598?text=' + encodeURIComponent('Hola, quiero pedir cita en BJ Beauty');

export const WhatsAppButton: React.FC<WhatsAppButtonProps> = ({ whatsappUrl }) => {
  return (
    <a
      href={whatsappUrl || DEFAULT_URL}
      target="_blank"
      rel="noreferrer"
      aria-label="Contactar con el agente virtual por WhatsApp"
      title="Hablar por WhatsApp"
      className="fixed bottom-7 right-5 z-[60] hidden items-center gap-2.5 rounded-full bg-[#25D366] px-4 py-3.5 font-bold text-white shadow-[0_10px_30px_rgba(0,0,0,.22)] transition-transform hover:scale-105 lg:flex"
    >
      <MessageCircle className="h-5 w-5" aria-hidden="true" />
      <span className="text-xs uppercase tracking-wider">WhatsApp</span>
    </a>
  );
};
