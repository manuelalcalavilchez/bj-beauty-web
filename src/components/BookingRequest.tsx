import { ServicePhoto } from './ServicePhoto';
import React, { useEffect, useMemo, useState } from 'react';
import {
  PaperPlaneTiltIcon as Send,
  CheckCircleIcon as CheckCircle2,
  CalendarBlankIcon as Calendar,
  WhatsappLogoIcon as MessageCircle,
  CaretDownIcon as ChevronDown,
  WarningCircleIcon as AlertCircle,
  CircleNotchIcon as Loader2
} from '@phosphor-icons/react';
import { apiService } from '../data/api';

interface BookingRequestProps {
  setActiveTab: (tab: string) => void;
  initialServiceId?: string;
  whatsappDigits: string;
}

type PublicService = { icon?: string; category?: string; id: string; name: string; active?: number | boolean; duration?: number | null };

const FIELD_CLASS =
  'w-full min-h-12 rounded-xl border border-[var(--line)]/70 bg-white px-4 text-[16px] text-[var(--ink)] placeholder:text-[var(--muted)] focus:border-[var(--accent)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)]/30';
const LABEL_CLASS = 'mb-1.5 block text-[12px] font-semibold uppercase tracking-wider text-[var(--muted)]';

const todayISO = () => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Madrid' }).format(new Date());

export const BookingRequest: React.FC<BookingRequestProps> = ({ setActiveTab, initialServiceId, whatsappDigits }) => {
  const [step, setStep] = useState<'form' | 'success'>('form');
  const [bookingResult, setBookingResult] = useState<{status?: string; locator?: string}>({});
  const [approval, setApproval] = useState<boolean | null>(null);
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

  const [times, setTimes] = useState<string[]>([]);
  const [slotMessage, setSlotMessage] = useState('');
  useEffect(() => {
    const {serviceType, preferredDate} = formData;
    if (!serviceType || !preferredDate) return;
    const controller = new AbortController();
    setSlotMessage('Consultando horarios…');
    const query = new URLSearchParams({serviceId: serviceType, date: preferredDate});
    fetch('/api/public/availability?' + query, {signal: controller.signal})
      .then(async response => {
        const data = await response.json();
        if (controller.signal.aborted) return;
        if (!response.ok || !Array.isArray(data.times)) {
          setSlotMessage(data.error || 'No se pudo consultar la agenda.');
          return;
        }
        setTimes(data.times);
        setApproval(typeof data.requiresApproval === 'boolean' ? data.requiresApproval : null);
        setSlotMessage(data.times.length ? '' : 'Sin horas libres. Elige otro día.');
      }).catch(() => {
        if (!controller.signal.aborted) setSlotMessage('No se pudo consultar la agenda. Prueba otra fecha o contacta con el salón.');
      });
    return () => controller.abort();
  }, [formData.serviceType, formData.preferredDate]);

  const handleChange = (
    e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>
  ) => {
    const { name, value } = e.target;
    if (name === 'preferredDate' || name === 'serviceType') {
      setTimes([]);
      setApproval(null);
      setSlotMessage('');
      setFormData(prev => ({ ...prev, [name]: value, preferredTime: '' }));
    } else setFormData((prev) => ({ ...prev, [name]: value }));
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
    if (!selectedService || !times.includes(formData.preferredTime)) {
      setError('Selecciona servicio, fecha y hora disponible.');
      return;
    }

    setLoading(true);
    try {
      const response = await fetch('/api/booking-request', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...formData,
          serviceType: selectedService.name, serviceId: selectedService.id,
          privacyAccepted: true,
          privacyPolicyVersion: '2026-11-27',
          createdAt: new Date().toISOString(),
        }),
      });

      if (response.ok) {
        const result = await response.json();
        setBookingResult({status:result.status,locator:result.locator});
        setTimes([]);
        setSlotMessage('');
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
        const data = await response.json().catch(() => ({}));
        setError(data.error || 'No hemos podido enviar la solicitud. Inténtalo de nuevo en un momento.');
        if (response.status === 409) {
          setTimes([]);
          setFormData(prev => ({ ...prev, preferredDate: '', preferredTime: '' }));
        }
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
          <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-full bg-[var(--ink)] text-white">
            <CheckCircle2 className="h-10 w-10" aria-hidden="true" />
          </div>
          <div>
            <h1 className="font-serif text-[28px] font-bold leading-tight text-[var(--ink)]">
              {bookingResult.status === 'Confirmada' ? '¡Cita confirmada!' : '¡Solicitud enviada!'}
            </h1>
            <p className="mt-2 text-[14px] leading-relaxed text-[var(--muted)]">
              {bookingResult.status === 'Confirmada' ? 'Tu cita ha quedado confirmada.' : 'Hemos recibido tu solicitud. El salón debe confirmarla.'}
              {bookingResult.locator && <span className="block mt-2 font-bold">Localizador: {bookingResult.locator}</span>}
            </p>
          </div>
          <div className="flex flex-col gap-2.5">
            {whatsappDigits && <a
              href={`https://wa.me/${whatsappDigits}?text=${encodeURIComponent('Hola, acabo de enviar una solicitud de cita en Bettynails.')}`}
              target="_blank"
              rel="noreferrer"
              className="flex h-12 items-center justify-center gap-2 rounded-xl bg-[#25D366] text-[13px] font-bold text-white active:opacity-90"
            >
              <MessageCircle className="h-4 w-4" aria-hidden="true" />
              Consultar por WhatsApp
            </a>}
            <button
              type="button"
              onClick={() => setActiveTab('home')}
              className="flex h-12 items-center justify-center rounded-xl border border-[var(--line)] bg-white text-[13px] font-bold text-[var(--ink)] active:bg-[var(--tint)]"
            >
              Volver al inicio
            </button>
            <button
              type="button"
              onClick={() => setStep('form')}
              className="min-h-11 text-[12px] font-semibold text-[var(--accent)] underline underline-offset-4"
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
          <span className="text-[11px] font-bold uppercase tracking-[0.22em] text-[var(--accent)]">
            Solicita tu cita
          </span>
          <h1 className="mt-1 font-serif text-[clamp(26px,7vw,38px)] font-bold leading-tight text-[var(--ink)]">
            Reserva tu experiencia
          </h1>
          <p className="mt-2 text-[13.5px] leading-relaxed text-[var(--muted)]">
            Elige servicio y hora. Los servicios especiales requieren confirmación del salón. Sin pagos online.
          </p>
        </div>

        <form
          onSubmit={handleSubmit}
          noValidate
          className="space-y-5 rounded-3xl border border-[var(--accent)]/20 bg-white/95 p-4 shadow-sm sm:p-7"
        >
          <section className="space-y-4">
            <h2 className="text-[12px] font-bold uppercase tracking-wider text-[var(--accent)]">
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

          <section className="space-y-4 border-t border-[var(--line)]/40 pt-5">
            <h2 className="text-[12px] font-bold uppercase tracking-wider text-[var(--accent)]">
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
                  className={`${FIELD_CLASS} appearance-none pr-11 disabled:bg-[var(--tint)]`}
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
                  className="pointer-events-none absolute right-4 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--accent)]"
                  aria-hidden="true"
                />
              </div>
              {selectedService && <div className="mt-2 flex items-center gap-3 rounded-xl bg-[var(--tint)] p-2">
                <ServicePhoto service={selectedService} className="w-24 shrink-0 aspect-[3/2] rounded-lg object-cover" />
                <div className="min-w-0 text-sm font-medium">{selectedService.name}
                  {!!selectedService.duration && <p className="text-xs text-[var(--muted)]">{selectedService.duration} min</p>}
                </div>
              </div>}
              {!servicesLoading && services.length === 0 && (
                <p className="mt-2 flex items-center gap-1.5 text-[12px] text-[var(--accent)]">
                  <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  No hay servicios activos.{whatsappDigits && ' Escríbenos por WhatsApp y te ayudamos.'}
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
                  required min={todayISO()}
                  className={FIELD_CLASS}
                />
              </div>
              <div>
                <label htmlFor="preferredTime" className={LABEL_CLASS}>
                  Hora preferida
                </label>
                <select required id="preferredTime" name="preferredTime" disabled={!times.length}
                  value={formData.preferredTime} onChange={handleChange} className={FIELD_CLASS}>
                  <option value="">Elige una hora</option>
                  {times.map(time => <option key={time} value={time}>{time}</option>)}
                </select>
                <p role="status" className="text-sm">{slotMessage}</p>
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

          <label className="flex cursor-pointer items-start gap-3 rounded-xl bg-[var(--tint)]/60 p-3 text-[12px] leading-snug text-[var(--muted)]">
            <input
              type="checkbox"
              required
              checked={privacyAccepted}
              onChange={(e) => {
                setPrivacyAccepted(e.target.checked);
                if (error) setError('');
              }}
              className="mt-0.5 h-5 w-5 shrink-0 accent-[var(--accent)]"
            />
            <span>
              He leído y acepto la{' '}
              <button
                type="button"
                onClick={() => window.dispatchEvent(new CustomEvent('bettynails:open-privacy'))}
                className="font-semibold text-[var(--accent)] underline underline-offset-2"
              >
                Política de Privacidad
              </button>
              . Es necesario para enviar la solicitud.
            </span>
          </label>

          {error && (
            <p
              role="alert"
              className="flex items-start gap-2 rounded-xl border border-[var(--accent)]/30 bg-[var(--tint)] p-3 text-[12.5px] font-medium text-[var(--accent)]"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{error}</span>
            </p>
          )}

          <button
            type="submit"
            disabled={loading || !times.includes(formData.preferredTime)}
            className="flex h-[54px] w-full items-center justify-center gap-2 rounded-full bg-[var(--ink)] text-[12px] font-bold uppercase tracking-[0.18em] text-[var(--tint)] transition-opacity active:opacity-90 disabled:opacity-50"
          >
            {loading ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : (
              <Send className="h-4 w-4" aria-hidden="true" />
            )}
            <span>{loading ? 'Enviando…' : approval === false ? 'Confirmar cita' : 'Enviar solicitud'}</span>
          </button>

          <p className="flex items-center justify-center gap-1.5 text-center text-[11px] text-[var(--muted)]">
            <Calendar className="h-3.5 w-3.5 text-[var(--accent)]" aria-hidden="true" />
            {approval === false ? 'La cita se confirma automáticamente si el hueco sigue libre.' : 'El salón confirmará los servicios que lo requieran.'}
          </p>
        </form>
      </div>
    </div>
  );
};
