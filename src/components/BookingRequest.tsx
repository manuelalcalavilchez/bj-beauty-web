import React, { useEffect, useMemo, useState } from 'react';
import {
  Send,
  CheckCircle2,
  Calendar,
  MessageCircle,
  ChevronDown,
  AlertCircle,
  Loader2,
} from 'lucide-react';
import { apiService } from '../data/api';

interface BookingRequestProps {
  setActiveTab: (tab: string) => void;
  initialServiceId?: string;
}

type PublicService = { id: string; name: string; active?: number | boolean; duration?: number | null };

const FIELD_CLASS =
  'w-full min-h-12 rounded-xl border border-[#E3C77A]/70 bg-white px-4 text-[16px] text-[#14101A] placeholder:text-[#9C8A94] focus:border-[#E0407F] focus:outline-none focus:ring-2 focus:ring-[#E0407F]/30';
const LABEL_CLASS = 'mb-1.5 block text-[12px] font-semibold uppercase tracking-wider text-[#5D4A57]';

const todayISO = () => new Date().toISOString().slice(0, 10);

export const BookingRequest: React.FC<BookingRequestProps> = ({ setActiveTab, initialServiceId }) => {
  const [step, setStep] = useState<'form' | 'success'>('form');
  const [services, setServices] = useState<PublicService[]>([]);
  const [servicesLoading, setServicesLoading] = useState(true);
  const [loading, setLoading] = useState(false);
  const [privacyAccepted, setPrivacyAccepted] = useState(false);
  const [error, setError] = useState('');
  const [formData, setFormData] = useState({
    clientName: '',
    clientPhone: '',
    clientEmail: '',
    serviceType: '',
    preferredDate: '',
    preferredTime: '',
    notes: '',
  });

  useEffect(() => {
    let cancelled = false;
    apiService
      .getServices()
      .then((items: any[]) => {
        if (cancelled) return;
        const active = (Array.isArray(items) ? items : []).filter(
          (item) => item.active !== 0 && item.active !== false
        );
        setServices(active);
        const preselected =
          initialServiceId && active.some((s) => s.id === initialServiceId)
            ? initialServiceId
            : active[0]?.id || '';
        setFormData((prev) => ({ ...prev, serviceType: prev.serviceType || preselected }));
      })
      .finally(() => {
        if (!cancelled) setServicesLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [initialServiceId]);

  const handleChange = (
    e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>
  ) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
    if (error) setError('');
  };

  const selectedService = useMemo(
    () => services.find((service) => service.id === formData.serviceType),
    [services, formData.serviceType]
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!privacyAccepted) {
      setError('Debes aceptar la política de privacidad para enviar la solicitud.');
      return;
    }
    if (!formData.clientName.trim() || !formData.clientPhone.trim() || !formData.clientEmail.trim()) {
      setError('Completa tu nombre, teléfono y email.');
      return;
    }
    if (services.length > 0 && !formData.serviceType) {
      setError('Selecciona el servicio que deseas.');
      return;
    }

    setLoading(true);
    try {
      const response = await fetch('/api/booking-request', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...formData,
          serviceType: selectedService?.name || '',
          privacyAccepted: true,
          privacyPolicyVersion: '2026-11-27',
          createdAt: new Date().toISOString(),
        }),
      });

      if (response.ok) {
        setStep('success');
        window.scrollTo({ top: 0, behavior: 'smooth' });
        setFormData({
          clientName: '',
          clientPhone: '',
          clientEmail: '',
          serviceType: services[0]?.id || '',
          preferredDate: '',
          preferredTime: '',
          notes: '',
        });
        setPrivacyAccepted(false);
      } else {
        setError('No hemos podido enviar la solicitud. Inténtalo de nuevo en un momento.');
      }
    } catch (err) {
      console.error('Error:', err);
      setError('Error de conexión. Revisa tu internet e inténtalo de nuevo.');
    } finally {
      setLoading(false);
    }
  };

  if (step === 'success') {
    return (
      <div className="flex min-h-[70vh] items-center justify-center px-4 py-10">
        <div className="w-full max-w-md space-y-6 text-center">
          <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-full bg-[#2B0F1E] text-[#E0407F]">
            <CheckCircle2 className="h-10 w-10" aria-hidden="true" />
          </div>
          <div>
            <h1 className="font-serif text-[28px] font-bold leading-tight text-[#2B0F1E]">
              ¡Solicitud enviada!
            </h1>
            <p className="mt-2 text-[14px] leading-relaxed text-[#5D4A57]">
              Hemos recibido tu solicitud. Te contactaremos para confirmar día y hora.
            </p>
          </div>
          <div className="flex flex-col gap-2.5">
            <a
              href="https://wa.me/34614118598?text=Hola%2C%20acabo%20de%20enviar%20una%20solicitud%20de%20cita%20en%20BJ%20Beauty"
              target="_blank"
              rel="noreferrer"
              className="flex h-12 items-center justify-center gap-2 rounded-xl bg-[#25D366] text-[13px] font-bold text-white active:opacity-90"
            >
              <MessageCircle className="h-4 w-4" aria-hidden="true" />
              Confirmar por WhatsApp
            </a>
            <button
              type="button"
              onClick={() => setActiveTab('home')}
              className="flex h-12 items-center justify-center rounded-xl border border-[#E3C77A] bg-white text-[13px] font-bold text-[#2B0F1E] active:bg-[#FDEEF3]"
            >
              Volver al inicio
            </button>
            <button
              type="button"
              onClick={() => setStep('form')}
              className="min-h-11 text-[12px] font-semibold text-[#7A3348] underline underline-offset-4"
            >
              Enviar otra solicitud
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="px-4 py-6 sm:px-5 sm:py-10">
      <div className="mx-auto max-w-2xl">
        <div className="mb-6 sm:mb-8">
          <span className="text-[11px] font-bold uppercase tracking-[0.22em] text-[#E0407F]">
            Solicita tu cita
          </span>
          <h1 className="mt-1 font-serif text-[clamp(26px,7vw,38px)] font-bold leading-tight text-[#2B0F1E]">
            Reserva tu experiencia
          </h1>
          <p className="mt-2 text-[13.5px] leading-relaxed text-[#5D4A57]">
            Cuéntanos qué deseas y te confirmamos por teléfono o WhatsApp. Sin pagos online.
          </p>
        </div>

        <form
          onSubmit={handleSubmit}
          noValidate
          className="space-y-5 rounded-3xl border border-[#E0407F]/20 bg-white/95 p-4 shadow-sm sm:p-7"
        >
          <section className="space-y-4">
            <h2 className="text-[12px] font-bold uppercase tracking-wider text-[#B8923A]">
              Tus datos
            </h2>

            <div>
              <label htmlFor="clientName" className={LABEL_CLASS}>
                Nombre *
              </label>
              <input
                id="clientName"
                type="text"
                name="clientName"
                value={formData.clientName}
                onChange={handleChange}
                placeholder="Tu nombre completo"
                autoComplete="name"
                autoCapitalize="words"
                enterKeyHint="next"
                required
                className={FIELD_CLASS}
              />
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="clientPhone" className={LABEL_CLASS}>
                  Teléfono *
                </label>
                <input
                  id="clientPhone"
                  type="tel"
                  name="clientPhone"
                  value={formData.clientPhone}
                  onChange={handleChange}
                  placeholder="600 000 000"
                  inputMode="tel"
                  autoComplete="tel"
                  enterKeyHint="next"
                  required
                  className={FIELD_CLASS}
                />
              </div>
              <div>
                <label htmlFor="clientEmail" className={LABEL_CLASS}>
                  Email *
                </label>
                <input
                  id="clientEmail"
                  type="email"
                  name="clientEmail"
                  value={formData.clientEmail}
                  onChange={handleChange}
                  placeholder="tu@correo.com"
                  inputMode="email"
                  autoComplete="email"
                  autoCapitalize="none"
                  spellCheck={false}
                  enterKeyHint="next"
                  required
                  className={FIELD_CLASS}
                />
              </div>
            </div>
          </section>

          <section className="space-y-4 border-t border-[#E3C77A]/40 pt-5">
            <h2 className="text-[12px] font-bold uppercase tracking-wider text-[#B8923A]">
              Tu cita
            </h2>

            <div>
              <label htmlFor="serviceType" className={LABEL_CLASS}>
                Servicio
              </label>
              <div className="relative">
                <select
                  id="serviceType"
                  name="serviceType"
                  value={formData.serviceType}
                  onChange={handleChange}
                  disabled={servicesLoading || services.length === 0}
                  className={`${FIELD_CLASS} appearance-none pr-11 disabled:bg-[#F5EEF1]`}
                >
                  <option value="">
                    {servicesLoading ? 'Cargando servicios…' : 'Selecciona un servicio'}
                  </option>
                  {services.map((service) => (
                    <option key={service.id} value={service.id}>
                      {service.name}
                    </option>
                  ))}
                </select>
                <ChevronDown
                  className="pointer-events-none absolute right-4 top-1/2 h-4 w-4 -translate-y-1/2 text-[#B8923A]"
                  aria-hidden="true"
                />
              </div>
              {!servicesLoading && services.length === 0 && (
                <p className="mt-2 flex items-center gap-1.5 text-[12px] text-[#A32A5F]">
                  <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  No hay servicios activos. Escríbenos por WhatsApp y te ayudamos.
                </p>
              )}
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="preferredDate" className={LABEL_CLASS}>
                  Fecha preferida
                </label>
                <input
                  id="preferredDate"
                  type="date"
                  name="preferredDate"
                  value={formData.preferredDate}
                  onChange={handleChange}
                  min={todayISO()}
                  className={FIELD_CLASS}
                />
              </div>
              <div>
                <label htmlFor="preferredTime" className={LABEL_CLASS}>
                  Hora preferida
                </label>
                <input
                  id="preferredTime"
                  type="time"
                  name="preferredTime"
                  value={formData.preferredTime}
                  onChange={handleChange}
                  className={FIELD_CLASS}
                />
              </div>
            </div>

            <div>
              <label htmlFor="notes" className={LABEL_CLASS}>
                Notas (opcional)
              </label>
              <textarea
                id="notes"
                name="notes"
                value={formData.notes}
                onChange={handleChange}
                placeholder="Preferencias, alergias o cualquier detalle que debamos saber…"
                rows={3}
                className={`${FIELD_CLASS} min-h-24 resize-none py-3 leading-relaxed`}
              />
            </div>
          </section>

          <label className="flex cursor-pointer items-start gap-3 rounded-xl bg-[#FDEEF3]/60 p-3 text-[12px] leading-snug text-[#4A3945]">
            <input
              type="checkbox"
              required
              checked={privacyAccepted}
              onChange={(e) => {
                setPrivacyAccepted(e.target.checked);
                if (error) setError('');
              }}
              className="mt-0.5 h-5 w-5 shrink-0 accent-[#E0407F]"
            />
            <span>
              He leído y acepto la{' '}
              <button
                type="button"
                onClick={() => window.dispatchEvent(new CustomEvent('bjbeauty:open-privacy'))}
                className="font-semibold text-[#A32A5F] underline underline-offset-2"
              >
                Política de Privacidad
              </button>
              . Es necesario para enviar la solicitud.
            </span>
          </label>

          {error && (
            <p
              role="alert"
              className="flex items-start gap-2 rounded-xl border border-[#E0407F]/30 bg-[#FDEEF3] p-3 text-[12.5px] font-medium text-[#A32A5F]"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{error}</span>
            </p>
          )}

          <button
            type="submit"
            disabled={loading}
            className="flex h-[54px] w-full items-center justify-center gap-2 rounded-full bg-[#2B0F1E] text-[12px] font-bold uppercase tracking-[0.18em] text-[#FDEEF3] transition-opacity active:opacity-90 disabled:opacity-50"
          >
            {loading ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : (
              <Send className="h-4 w-4" aria-hidden="true" />
            )}
            <span>{loading ? 'Enviando…' : 'Enviar solicitud'}</span>
          </button>

          <p className="flex items-center justify-center gap-1.5 text-center text-[11px] text-[#6B5865]">
            <Calendar className="h-3.5 w-3.5 text-[#B8923A]" aria-hidden="true" />
            Te confirmamos día y hora personalmente.
          </p>
        </form>
      </div>
    </div>
  );
};
