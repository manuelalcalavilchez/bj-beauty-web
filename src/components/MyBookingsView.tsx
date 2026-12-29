import React, { useState } from 'react';
import {
  CalendarPlusIcon as CalendarPlus,
  MagnifyingGlassIcon as Search,
  XCircleIcon as XCircle,
  LockSimpleIcon as Lock,
  CircleNotchIcon as Loader2,
  WarningCircleIcon as AlertCircle
} from '@phosphor-icons/react';
import { apiService } from '../data/api';

type CancellationRequest = { id: string; status: string; reason?: string; createdAt: string; decidedAt?: string; decisionNotes?: string };
type CustomerAppointment = {
  id: string; locator: string; clientName: string; clientPhone: string;
  serviceIds: string[]; addonIds?: string[]; date: string; time: string;
  totalPrice?: number; totalDuration?: number; status: string;
  cancellationRequests?: CancellationRequest[];
};

export const MyBookingsView: React.FC<{ setActiveTab: (tab: string) => void }> = ({ setActiveTab }) => {
  const [locator, setLocator] = useState('');
  const [phone, setPhone] = useState('');
  const [appointments, setAppointments] = useState<CustomerAppointment[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [reasonById, setReasonById] = useState<Record<string, string>>({});
  const [requestingId, setRequestingId] = useState<string | null>(null);

  const lookup = async (e: React.FormEvent) => {
    e.preventDefault(); setError(''); setNotice(''); setLoading(true);
    const result: any = await apiService.getCustomerAppointments(locator, phone);
    setLoading(false);
    if (!Array.isArray(result)) { setAppointments([]); setError(result?.error || 'No encontramos citas con esos datos.'); return; }
    setAppointments(result);
  };

  const requestCancellation = async (appt: CustomerAppointment) => {
    if (!window.confirm('¿Enviar una solicitud de cancelación? La cita seguirá confirmada hasta que el salón responda.')) return;
    setRequestingId(appt.id); setError('');
    const result: any = await apiService.requestAppointmentCancellation(appt.id, { locator, phone, reason: reasonById[appt.id] || '' });
    setRequestingId(null);
    if (!result?.success) { setError(result?.error || 'No se pudo enviar la solicitud.'); return; }
    setNotice('Solicitud enviada. La cita sigue confirmada hasta que el salón tome una decisión.');
    const refreshed: any = await apiService.getCustomerAppointments(locator, phone);
    if (Array.isArray(refreshed)) setAppointments(refreshed);
  };

  const downloadCalendar = (appt: CustomerAppointment) => {
    const start = new Date(appt.date + 'T' + appt.time + ':00');
    const end = new Date(start.getTime() + (Math.max(15, Number(appt.totalDuration) || 60) * 60000));
    const fmt = (d: Date) => d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, '');
    const content = ['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Bettynails//Citas//ES','BEGIN:VEVENT',
      'UID:' + appt.id + '@bettynails.local','DTSTAMP:' + fmt(new Date()),'DTSTART:' + fmt(start),'DTEND:' + fmt(end),
      'SUMMARY:Cita - Bettynails','DESCRIPTION:Localizador ' + appt.locator,'END:VEVENT','END:VCALENDAR'].join('\r\n');
    const url = URL.createObjectURL(new Blob([content], { type: 'text/calendar;charset=utf-8' }));
    const link = document.createElement('a'); link.href = url; link.download = 'cita_' + appt.locator + '.ics'; link.click(); URL.revokeObjectURL(url);
  };

  return (
    <div className="bottom-safe px-4 py-6 sm:py-10">
      <div className="mx-auto max-w-4xl space-y-6 sm:space-y-8">
        <header>
          <span className="text-[11px] font-bold uppercase tracking-[0.2em] text-[var(--accent)]">Portal de cliente</span>
          <h1 className="mt-1 font-serif text-[clamp(26px,7vw,38px)] font-bold leading-tight text-[var(--ink)]">Mis citas</h1>
          <p className="mt-2 text-[13.5px] leading-relaxed text-[var(--muted)]">Consulta tus reservas con el localizador y el teléfono que facilitaste al reservar.</p>
        </header>
        <form onSubmit={lookup} className="space-y-4 rounded-3xl border border-[var(--accent)]/25 bg-white p-4 shadow-sm sm:p-8">
          <div className="flex items-center gap-2 font-semibold text-[var(--ink)]"><Lock className="h-4 w-4 text-[var(--accent)]"/> Verifica tu reserva</div>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block text-[12px] font-semibold uppercase tracking-wider text-[var(--muted)]">Localizador
              <input required value={locator} onChange={e => setLocator(e.target.value.toUpperCase())} placeholder="LGN-4821" autoCapitalize="characters" autoComplete="off" className="mt-1.5 min-h-12 w-full rounded-xl border border-[var(--line)]/70 px-4 text-[16px] focus:border-[var(--accent)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)]/30"/>
            </label>
            <label className="block text-[12px] font-semibold uppercase tracking-wider text-[var(--muted)]">Teléfono completo
              <input required type="tel" inputMode="tel" autoComplete="tel" value={phone} onChange={e => setPhone(e.target.value)} placeholder="Teléfono usado al reservar" className="mt-1.5 min-h-12 w-full rounded-xl border border-[var(--line)]/70 px-4 text-[16px] focus:border-[var(--accent)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)]/30"/>
            </label>
          </div>
          <button disabled={loading} className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-[var(--ink)] text-[12px] font-bold uppercase tracking-wider text-white disabled:opacity-60 sm:w-auto sm:px-6">
            {loading ? <Loader2 className="h-4 w-4 animate-spin"/> : <Search className="h-4 w-4"/>} Consultar mis citas
          </button>
          <p className="text-[11.5px] text-[var(--muted)]">Solo se muestran reservas cuyo localizador y teléfono coinciden.</p>
        </form>
        {error && <div role="alert" className="p-4 rounded-xl bg-rose-50 text-rose-700 text-sm flex gap-2"><AlertCircle className="w-4 h-4 shrink-0"/>{error}</div>}
        {notice && <div role="status" className="p-4 rounded-xl bg-[var(--accent)]/15 text-[var(--ink)] text-sm">{notice}</div>}
        {appointments.length > 0 && <section className="space-y-4">
          <h2 className="font-serif text-2xl font-bold text-[var(--ink)]">Tus reservas</h2>
          {appointments.map(appt => {
            const latest = appt.cancellationRequests?.[0];
            return <article key={appt.id} className="bg-white rounded-3xl border border-[var(--accent)]/30 p-6 shadow-sm space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <span className="font-mono font-bold text-[var(--accent)]">{appt.locator}</span>
                <span className={'px-3 py-1 rounded-full text-[10px] uppercase font-bold ' + (appt.status === 'Confirmada' ? 'bg-[var(--accent)]/20 text-[var(--ink)]' : appt.status === 'Completada' ? 'bg-neutral-100 text-neutral-700' : 'bg-rose-100 text-rose-700')}>{appt.status}</span>
              </div>
              <div><h3 className="font-display text-xl font-bold text-[var(--ink)]">{appt.clientName}</h3><p className="text-sm text-neutral-600 mt-1">Servicios: {appt.serviceIds.join(', ')}</p></div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-[var(--tint)] rounded-2xl p-4 text-sm">
                <div><span className="block text-[10px] uppercase text-neutral-500">Fecha</span><strong>{appt.date}</strong></div>
                <div><span className="block text-[10px] uppercase text-neutral-500">Hora</span><strong>{appt.time}</strong></div>
                <div><span className="block text-[10px] uppercase text-neutral-500">Duración</span><strong>{appt.totalDuration || 60} min</strong></div>
                <div><span className="block text-[10px] uppercase text-neutral-500">Importe</span><strong>{Number(appt.totalPrice || 0).toLocaleString('es-ES')} €</strong></div>
              </div>
              {latest && <div className={'rounded-xl p-4 text-sm ' + (latest.status === 'Pendiente' ? 'bg-amber-50 text-amber-900' : latest.status === 'Aceptada' ? 'bg-rose-50 text-rose-800' : 'bg-neutral-100 text-neutral-700')}>
                <strong>Solicitud de cancelación: {latest.status}</strong>
                {latest.status === 'Pendiente' && <p className="mt-1">El salón todavía no ha tomado una decisión. Tu cita sigue confirmada.</p>}
                {latest.status === 'Aceptada' && <p className="mt-1">El salón ha aceptado la cancelación.</p>}
                {latest.status === 'Rechazada' && <p className="mt-1">El salón ha rechazado la solicitud. La cita conserva su estado.</p>}
                {latest.decisionNotes && <p className="mt-1">Respuesta: {latest.decisionNotes}</p>}
              </div>}
              <div className="border-t border-neutral-100 pt-4 space-y-3">
                {appt.status === 'Confirmada' && latest?.status !== 'Pendiente' && <div className="space-y-2">
                  <label className="block text-xs font-semibold text-[var(--ink)]">Motivo (opcional)
                    <textarea rows={2} maxLength={500} value={reasonById[appt.id] || ''} onChange={e => setReasonById(prev => ({...prev, [appt.id]: e.target.value}))} className="mt-1 w-full min-h-16 rounded-xl border border-[var(--line)]/70 px-3 py-2 text-[16px] focus:border-[var(--accent)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)]/30" placeholder="Cuéntanos brevemente el motivo…"/>
                  </label>
                  <button type="button" onClick={() => requestCancellation(appt)} disabled={requestingId === appt.id} className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-rose-50 text-[12px] font-bold text-rose-700 disabled:opacity-60 sm:w-auto sm:px-4">
                    {requestingId === appt.id ? <Loader2 className="w-4 h-4 animate-spin"/> : <XCircle className="w-4 h-4"/>} Solicitar cancelación
                  </button>
                </div>}
                <button type="button" onClick={() => downloadCalendar(appt)} className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[var(--ink)] text-[12px] font-semibold text-white sm:w-auto sm:px-4"><CalendarPlus className="w-4 h-4"/> Añadir al calendario</button>
              </div>
            </article>;
          })}
        </section>}
        <div className="text-center"><button type="button" onClick={() => setActiveTab('booking')} className="inline-flex min-h-11 items-center px-4 text-sm font-semibold text-[var(--accent)] underline underline-offset-4">Solicitar una nueva cita</button></div>
      </div>
    </div>
  );
};
