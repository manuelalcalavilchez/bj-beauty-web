import React, { useEffect, useMemo, useState } from 'react';
import { Activity, CalendarDays, Check, ChevronLeft, ChevronRight, Clock3, ClipboardList, FileText, Image, Plus, Settings2, ShoppingBag, Trash2, UserRound, Users, X } from 'lucide-react';
import { Appointment } from '../types';
import { apiService } from '../data/api';

type StaffTask = { id: string; title: string; details?: string; dueDate?: string; status: 'Pendiente' | 'En curso' | 'Completada'; createdAt?: string };
type WorkingHour = { day: string; open: string; close: string; enabled: boolean };
type Props = {
  appointments: Appointment[];
  setAppointments: React.Dispatch<React.SetStateAction<Appointment[]>>;
  services: any[];
  specialists: any[];
  workingHours: WorkingHour[];
  dashboardModules: string[];
  onDashboardModulesChange: (modules: string[]) => void;
  onNavigate: (tab: string) => void;
};

const DAY_NAMES = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
const toDateKey = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
const toMinutes = (time: string) => { const [h, m] = String(time || '0:0').split(':').map(Number); return h * 60 + m; };
const money = (value: number) => `${Number(value || 0).toFixed(2).replace('.', ',')} €`;

const DASHBOARD_MODULE_OPTIONS = [
  { id: 'requests', label: 'Solicitudes', detail: 'Peticiones de cita recibidas desde la web' },
  { id: 'agenda', label: 'Agenda', detail: 'Consultar y gestionar las citas' },
  { id: 'crm', label: 'Clientes y facturas', detail: 'Fichas de clientes y facturación' },
  { id: 'servicios', label: 'Servicios', detail: 'Catálogo y precios del salón' },
  { id: 'especialistas', label: 'Especialistas', detail: 'Equipo y perfiles profesionales' },
  { id: 'galeria', label: 'Galería', detail: 'Fotografías de trabajos y del salón' },
  { id: 'contenidos', label: 'Contenidos web', detail: 'Textos y mensajes de la página' },
  { id: 'cancellations', label: 'Cancelaciones', detail: 'Solicitudes de cambio o cancelación' },
  { id: 'growth', label: 'Ofertas y campañas', detail: 'Promociones, bonos y campañas' },
  { id: 'config', label: 'Horarios y configuración', detail: 'Horarios, cierres y datos del salón' }
];

export const StaffControlCenter: React.FC<Props> = ({ appointments, setAppointments, services, specialists, workingHours, dashboardModules, onDashboardModulesChange, onNavigate }) => {
  const [selectedDate, setSelectedDate] = useState(toDateKey(new Date()));
  const [showModuleSettings, setShowModuleSettings] = useState(false);
  const [tasks, setTasks] = useState<StaffTask[]>([]);
  const [taskTitle, setTaskTitle] = useState('');
  const [taskDetails, setTaskDetails] = useState('');
  const [taskDueDate, setTaskDueDate] = useState('');
  const [taskSaving, setTaskSaving] = useState(false);
  const [showBookingForm, setShowBookingForm] = useState(false);
  const [bookingSaving, setBookingSaving] = useState(false);
  const [bookingError, setBookingError] = useState('');
  const [booking, setBooking] = useState({ clientName: '', clientPhone: '', clientEmail: '', serviceId: '', specialistId: 'any', date: toDateKey(new Date()), time: '10:00', notes: '' });

  useEffect(() => { apiService.getStaffTasks().then(data => setTasks(Array.isArray(data) ? data : [])); }, []);

  const dateObj = useMemo(() => new Date(`${selectedDate}T12:00:00`), [selectedDate]);
  const dayAppointments = useMemo(() => appointments.filter(a => a.date === selectedDate && a.status !== 'Cancelada').sort((a, b) => a.time.localeCompare(b.time)), [appointments, selectedDate]);
  const confirmedToday = dayAppointments.filter(a => a.status === 'Confirmada');
  const completedToday = dayAppointments.filter(a => a.status === 'Completada');
  const pendingTasks = tasks.filter(task => task.status !== 'Completada');
  const dayHours = workingHours.find(item => item.day === DAY_NAMES[dateObj.getDay()]);
  const startMinute = dayHours?.enabled ? toMinutes(dayHours.open) : 9 * 60;
  const endMinute = dayHours?.enabled ? toMinutes(dayHours.close) : 19 * 60;
  const totalOpenMinutes = Math.max(60, endMinute - startMinute);
  const occupiedMinutes = confirmedToday.reduce((sum, appt) => sum + Math.max(0, Number(appt.totalDuration || 0)), 0);
  const occupancy = dayHours?.enabled ? Math.min(100, Math.round(occupiedMinutes / totalOpenMinutes * 100)) : 0;
  const todayLabel = dateObj.toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  const timelineHeight = Math.max(480, Math.ceil(totalOpenMinutes / 60) * 68);

  const changeDate = (offset: number) => { const next = new Date(`${selectedDate}T12:00:00`); next.setDate(next.getDate() + offset); setSelectedDate(toDateKey(next)); };

  const addTask = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!taskTitle.trim() || taskSaving) return;
    setTaskSaving(true);
    const task = { id: `task_${Date.now()}`, title: taskTitle.trim(), details: taskDetails.trim(), dueDate: taskDueDate };
    const result = await apiService.createStaffTask(task);
    setTaskSaving(false);
    if (!result?.success) { window.alert(result?.error || 'No se pudo guardar la tarea.'); return; }
    setTasks(prev => [{ ...task, status: 'Pendiente' }, ...prev]);
    setTaskTitle(''); setTaskDetails(''); setTaskDueDate('');
  };

  const changeTaskStatus = async (task: StaffTask, status: StaffTask['status']) => {
    const result = await apiService.updateStaffTask(task.id, { status });
    if (result?.success) setTasks(prev => prev.map(item => item.id === task.id ? { ...item, status } : item));
    else window.alert(result?.error || 'No se pudo actualizar la tarea.');
  };

  const removeTask = async (task: StaffTask) => {
    if (!window.confirm(`¿Eliminar la tarea «${task.title}»?`)) return;
    const result = await apiService.deleteStaffTask(task.id);
    if (result?.success) setTasks(prev => prev.filter(item => item.id !== task.id));
    else window.alert(result?.error || 'No se pudo eliminar la tarea.');
  };

  const createManualBooking = async (event: React.FormEvent) => {
    event.preventDefault();
    setBookingError('');
    if (!booking.clientName.trim() || !booking.clientPhone.trim() || !booking.serviceId || !booking.date || !booking.time) {
      setBookingError('Completa nombre, teléfono, servicio, fecha y hora.'); return;
    }
    const service = services.find(item => item.id === booking.serviceId);
    if (!service) { setBookingError('Selecciona un servicio válido.'); return; }
    const duration = Number(service.durationMinutes ?? service.duration ?? 0);
    const price = Number(service.price || 0);
    const newStart = toMinutes(booking.time);
    const newEnd = newStart + duration;
    const collision = appointments.some(item => item.date === booking.date && item.status !== 'Cancelada' && (booking.specialistId === 'any' || item.specialistId === booking.specialistId || item.specialistId === 'any') && newStart < toMinutes(item.time) + Number(item.totalDuration || 0) && newEnd > toMinutes(item.time));
    if (collision) { setBookingError('Ese horario se solapa con otra cita. Elige otra hora o especialista.'); return; }
    setBookingSaving(true);
    const appointment: Appointment = {
      id: `appt_${Date.now()}`, locator: `STAFF-${Math.floor(100000 + Math.random() * 900000)}`,
      serviceIds: [booking.serviceId], addonIds: [], specialistId: booking.specialistId,
      date: booking.date, time: booking.time, totalPrice: price, totalDuration: duration,
      clientName: booking.clientName.trim(), clientPhone: booking.clientPhone.trim(), clientEmail: booking.clientEmail.trim(),
      notes: booking.notes.trim(), status: 'Confirmada', createdAt: new Date().toISOString()
    };
    const result = await apiService.createAppointment(appointment);
    setBookingSaving(false);
    if (!result?.success) { setBookingError(result?.error || 'No se pudo guardar la cita.'); return; }
    setAppointments(prev => [appointment, ...prev]);
    setSelectedDate(appointment.date);
    setShowBookingForm(false);
    setBooking({ clientName: '', clientPhone: '', clientEmail: '', serviceId: '', specialistId: 'any', date: toDateKey(new Date()), time: '10:00', notes: '' });
  };

  const modules = [
    { id: 'requests', title: 'Solicitudes', detail: 'Revisar peticiones web', icon: ClipboardList },
    { id: 'agenda', title: 'Agenda', detail: 'Ver y gestionar citas', icon: CalendarDays },
    { id: 'crm', title: 'Clientes y facturas', detail: 'Fichas y gestión comercial', icon: UserRound },
    { id: 'servicios', title: 'Servicios', detail: 'Catálogo del salón', icon: Activity },
    { id: 'especialistas', title: 'Especialistas', detail: 'Equipo y perfiles', icon: Users },
    { id: 'galeria', title: 'Galería', detail: 'Fotos de trabajos y del salón', icon: Image },
    { id: 'contenidos', title: 'Contenidos web', detail: 'Textos y mensajes de la web', icon: FileText },
    { id: 'cancellations', title: 'Cancelaciones', detail: 'Solicitudes pendientes', icon: X },
    { id: 'growth', title: 'Ofertas y campañas', detail: 'Promociones, bonos e Instagram', icon: ShoppingBag },
    { id: 'config', title: 'Horarios y configuración', detail: 'Disponibilidad y datos del salón', icon: Clock3 }
  ];
  const visibleModules = modules.filter(module => dashboardModules.includes(module.id));

  return (
    <div className="space-y-6 sm:space-y-8">
      <section className="rounded-[2rem] bg-gradient-to-br from-[#2B0F1E] via-[#4A1731] to-[#A32A5F] text-white p-5 sm:p-8 shadow-lg">
        <div className="flex flex-col lg:flex-row lg:items-end lg:justify-between gap-5">
          <div>
            <span className="text-[11px] uppercase tracking-[.22em] text-pink-200 font-bold">Cabina Staff · Centro de control</span>
            <h2 className="font-display text-3xl sm:text-4xl font-bold mt-2">Tu día, bajo control.</h2>
            <p className="text-sm text-pink-100/80 mt-2 capitalize">{todayLabel}</p>
          </div>
          <div className="flex flex-col gap-2 sm:flex-row">
            <button onClick={() => setShowModuleSettings(value => !value)} aria-expanded={showModuleSettings} className="inline-flex items-center justify-center gap-2 rounded-xl border border-white/30 bg-white/10 px-4 py-3 text-sm font-semibold text-white transition hover:bg-white/20">
              <Settings2 className="h-4 w-4" /> {showModuleSettings ? 'Cerrar personalización' : 'Personalizar panel'}
            </button>
            <button onClick={() => { setBooking({ clientName: '', clientPhone: '', clientEmail: '', serviceId: '', specialistId: 'any', date: selectedDate, time: '10:00', notes: '' }); setBookingError(''); setShowBookingForm(true); }} className="inline-flex items-center justify-center gap-2 rounded-xl bg-white text-[#2B0F1E] px-5 py-3 font-bold text-sm hover:bg-pink-100 transition-colors">
              <Plus className="w-4 h-4" /> Crear cita
            </button>
          </div>
        </div>
        <div className="grid grid-cols-2 xl:grid-cols-4 gap-3 mt-7">
          <div className="rounded-2xl bg-white/10 border border-white/10 p-4"><span className="text-xs text-pink-100">Citas del día</span><strong className="block text-3xl mt-1">{dayAppointments.length}</strong><span className="text-[11px] text-pink-100/70">{completedToday.length} completadas</span></div>
          <div className="rounded-2xl bg-white/10 border border-white/10 p-4"><span className="text-xs text-pink-100">Ocupación estimada</span><strong className="block text-3xl mt-1">{occupancy}%</strong><span className="text-[11px] text-pink-100/70">Según duración de citas confirmadas</span></div>
          <div className="rounded-2xl bg-white/10 border border-white/10 p-4"><span className="text-xs text-pink-100">Tiempo reservado</span><strong className="block text-3xl mt-1">{Math.floor(occupiedMinutes / 60)}h {occupiedMinutes % 60}m</strong><span className="text-[11px] text-pink-100/70">De {Math.floor(totalOpenMinutes / 60)}h {totalOpenMinutes % 60}m disponibles</span></div>
          <div className="rounded-2xl bg-white/10 border border-white/10 p-4"><span className="text-xs text-pink-100">Pendientes internos</span><strong className="block text-3xl mt-1">{pendingTasks.length}</strong><span className="text-[11px] text-pink-100/70">Tareas por resolver</span></div>
        </div>
      </section>

      {showModuleSettings && (
        <section className="rounded-3xl border border-[#E0407F]/20 bg-white p-5 sm:p-6 shadow-sm">
          <div className="mb-4">
            <h3 className="font-display text-xl font-bold text-[#2B0F1E]">Personaliza tu Centro de control</h3>
            <p className="mt-1 text-xs text-neutral-500">Marca los módulos que quieres tener a mano en tu jornada. Los cambios se guardan automáticamente.</p>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {DASHBOARD_MODULE_OPTIONS.map(module => (
              <label key={module.id} className="flex cursor-pointer items-start gap-3 rounded-2xl border border-[#E0407F]/15 bg-[#FFF9FB] p-4 transition hover:border-[#E0407F]/50">
                <input type="checkbox" checked={dashboardModules.includes(module.id)}
                  onChange={event => onDashboardModulesChange(event.target.checked ? [...dashboardModules, module.id] : dashboardModules.filter(id => id !== module.id))}
                  className="mt-1 h-4 w-4 accent-[#E0407F]" />
                <span className="min-w-0"><strong className="block text-sm text-[#2B0F1E]">{module.label}</strong><span className="mt-1 block text-xs leading-relaxed text-neutral-500">{module.detail}</span></span>
              </label>
            ))}
          </div>
        </section>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1.6fr)_minmax(300px,.9fr)] gap-5">
        <section className="bg-white rounded-3xl border border-[#E0407F]/20 shadow-sm overflow-hidden">
          <div className="p-5 sm:p-6 border-b border-pink-100 flex flex-wrap items-center justify-between gap-3">
            <div><h3 className="font-display text-xl font-bold text-[#2B0F1E]">Agenda visual</h3><p className="text-xs text-neutral-500 mt-1">Citas confirmadas y completadas · bloques proporcionales a su duración</p></div>
            <div className="flex items-center gap-2"><button aria-label="Día anterior" onClick={() => changeDate(-1)} className="p-2 rounded-lg border border-pink-100 hover:bg-pink-50"><ChevronLeft className="w-4 h-4" /></button><input aria-label="Fecha de agenda" type="date" value={selectedDate} onChange={e => setSelectedDate(e.target.value)} className="min-w-0 rounded-lg border border-pink-100 px-2 py-2 text-xs text-[#2B0F1E]"/><button aria-label="Día siguiente" onClick={() => changeDate(1)} className="p-2 rounded-lg border border-pink-100 hover:bg-pink-50"><ChevronRight className="w-4 h-4" /></button></div>
          </div>
          <div className="p-4 sm:p-6">
            <div className="flex flex-wrap gap-3 mb-4 text-[11px] text-neutral-500"><span className="flex items-center gap-1.5"><i className="w-2.5 h-2.5 rounded-full bg-[#E0407F]"/> Confirmada</span><span className="flex items-center gap-1.5"><i className="w-2.5 h-2.5 rounded-full bg-emerald-500"/> Completada</span><span className="ml-auto capitalize">{todayLabel}</span></div>
            {!dayHours?.enabled && <div className="mb-3 rounded-xl bg-amber-50 border border-amber-200 px-3 py-2 text-xs text-amber-800">Según la configuración, este día figura como no operativo. Las citas existentes se muestran igualmente.</div>}
            <div className="max-h-[620px] overflow-y-auto rounded-xl border border-pink-100 bg-[#FFFBFD]">
              <div className="relative" style={{ height: `${timelineHeight}px` }}>
                {Array.from({ length: Math.ceil(totalOpenMinutes / 60) + 1 }, (_, index) => {
                  const minute = startMinute + index * 60;
                  if (minute > endMinute) return null;
                  return <div key={minute} className="absolute left-0 right-0 border-t border-pink-100" style={{ top: `${index * 68}px` }}><span className="absolute left-2 -top-2.5 bg-[#FFFBFD] px-1 text-[10px] font-semibold text-neutral-400">{`${String(Math.floor(minute / 60)).padStart(2, '0')}:00`}</span></div>;
                })}
                {dayAppointments.map(appt => {
                  const offset = Math.max(0, toMinutes(appt.time) - startMinute);
                  const top = offset / 60 * 68;
                  const height = Math.max(48, Number(appt.totalDuration || 30) / 60 * 68 - 3);
                  const serviceLabel = appt.serviceIds.map(id => services.find(service => service.id === id)?.name).filter(Boolean).join(' + ') || 'Servicio';
                  const specialist = specialists.find(item => item.id === appt.specialistId)?.name;
                  return <button key={appt.id} onClick={() => onNavigate('agenda')} className={`absolute left-[76px] right-2 rounded-xl border-l-4 px-3 py-2 text-left overflow-hidden shadow-sm transition hover:brightness-[.98] ${appt.status === 'Completada' ? 'bg-emerald-50 border-emerald-500 text-emerald-950' : 'bg-pink-100 border-[#E0407F] text-[#2B0F1E]'}`} style={{ top: `${top + 2}px`, height: `${height}px`, minHeight: '44px' }}>
                    <span className="flex flex-wrap items-center gap-x-2 text-[10px] font-bold"><span>{appt.time}</span><span className="font-medium opacity-70">{appt.totalDuration || '—'} min</span><span className="font-medium opacity-70">{money(appt.totalPrice)}</span></span>
                    <strong className="block text-xs truncate mt-1">{appt.clientName}</strong><span className="block text-[10px] opacity-70 truncate">{serviceLabel}{specialist ? ` · ${specialist}` : ''}</span>
                  </button>;
                })}
                {dayAppointments.length === 0 && <div className="absolute inset-0 flex items-center justify-center text-center px-8"><div><CalendarDays className="w-8 h-8 text-pink-200 mx-auto mb-2"/><p className="text-sm font-semibold text-[#2B0F1E]">No hay citas para este día</p><p className="text-xs text-neutral-400 mt-1">Puedes crear una cita desde aquí.</p></div></div>}
              </div>
            </div>
          </div>
        </section>

        <section className="space-y-5">
          <div className="bg-white rounded-3xl border border-[#E0407F]/20 shadow-sm p-5 sm:p-6">
            <div className="flex items-center justify-between gap-2 mb-4"><div><h3 className="font-display text-xl font-bold text-[#2B0F1E]">Notas y tareas</h3><p className="text-xs text-neutral-500 mt-1">Pedidos, materiales y recordatorios</p></div><ShoppingBag className="w-5 h-5 text-[#E0407F]"/></div>
            <form onSubmit={addTask} className="space-y-2 mb-5">
              <input value={taskTitle} onChange={e => setTaskTitle(e.target.value)} placeholder="Ej. Pedir esmalte rojo" className="w-full rounded-xl border border-pink-100 px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-pink-200" required />
              <textarea value={taskDetails} onChange={e => setTaskDetails(e.target.value)} placeholder="Detalle o nota (opcional)" rows={2} className="w-full resize-y rounded-xl border border-pink-100 px-3 py-2.5 text-xs focus:outline-none focus:ring-2 focus:ring-pink-200" />
              <div className="flex gap-2"><input type="date" aria-label="Fecha límite" value={taskDueDate} onChange={e => setTaskDueDate(e.target.value)} className="min-w-0 flex-1 rounded-xl border border-pink-100 px-2 py-2 text-xs"/><button type="submit" disabled={taskSaving || !taskTitle.trim()} className="inline-flex items-center gap-1.5 rounded-xl bg-[#2B0F1E] px-4 py-2 text-xs font-bold text-white disabled:opacity-50"><Plus className="w-3.5 h-3.5"/> Añadir</button></div>
            </form>
            <div className="space-y-2 max-h-[360px] overflow-y-auto">
              {tasks.length === 0 ? <p className="rounded-xl bg-pink-50/70 p-4 text-center text-xs text-neutral-500">Todavía no hay tareas. Añade aquí pedidos o recordatorios.</p> : tasks.map(task => <div key={task.id} className={`rounded-xl border p-3 ${task.status === 'Completada' ? 'border-emerald-100 bg-emerald-50/60' : 'border-pink-100 bg-white'}`}><div className="flex items-start gap-2"><button onClick={() => changeTaskStatus(task, task.status === 'Completada' ? 'Pendiente' : task.status === 'Pendiente' ? 'En curso' : 'Completada')} title="Cambiar estado" className={`mt-0.5 shrink-0 rounded-full p-1 ${task.status === 'Completada' ? 'bg-emerald-500 text-white' : 'border border-pink-200 text-[#E0407F]'}`}>{task.status === 'Completada' ? <Check className="w-3 h-3"/> : <Clock3 className="w-3 h-3"/>}</button><div className="min-w-0 flex-1"><p className={`text-xs font-bold text-[#2B0F1E] ${task.status === 'Completada' ? 'line-through opacity-60' : ''}`}>{task.title}</p>{task.details && <p className="text-[11px] text-neutral-500 mt-1 whitespace-pre-wrap">{task.details}</p>}<p className="text-[10px] text-neutral-400 mt-1">{task.dueDate ? `Fecha límite: ${task.dueDate} · ` : ''}{task.status}</p></div><button onClick={() => removeTask(task)} aria-label="Eliminar tarea" className="p-1 text-neutral-300 hover:text-rose-500"><Trash2 className="w-3.5 h-3.5"/></button></div></div>)}</div>
          </div>
          <section className="space-y-3">
            <div className="flex items-end justify-between gap-3"><div><h3 className="font-display text-xl font-bold text-[#2B0F1E]">Tu espacio de trabajo</h3><p className="mt-1 text-xs text-neutral-500">Accesos que has seleccionado en Configuración</p></div><span className="text-[11px] text-neutral-400">{visibleModules.length} módulos</span></div>
            {visibleModules.length === 0 ? <div className="rounded-2xl border border-dashed border-pink-200 bg-white p-5 text-center text-xs text-neutral-500">No has seleccionado módulos. Actívalos desde Configuración.</div> : (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 2xl:grid-cols-3">{visibleModules.map(module => { const Icon = module.icon; return <button key={module.id} onClick={() => onNavigate(module.id)} className="flex min-h-[92px] items-center gap-3 rounded-2xl border border-pink-100 bg-white p-4 text-left shadow-sm transition hover:-translate-y-0.5 hover:border-[#E0407F]/50 hover:shadow-md"><span className="rounded-xl bg-pink-50 p-3 text-[#E0407F]"><Icon className="h-5 w-5"/></span><span className="min-w-0 flex-1"><strong className="block text-sm text-[#2B0F1E]">{module.title}</strong><span className="mt-0.5 block text-[11px] text-neutral-500">{module.detail}</span></span><ChevronRight className="h-4 w-4 shrink-0 text-neutral-300"/></button>; })}</div>
            )}
          </section>
        </section>
      </div>

      {showBookingForm && <div className="fixed inset-0 z-[100] bg-black/50 backdrop-blur-sm flex items-center justify-center p-3 sm:p-6" onMouseDown={e => { if (e.target === e.currentTarget) setShowBookingForm(false); }}><div className="w-full max-w-xl max-h-[92vh] overflow-y-auto rounded-3xl bg-white shadow-2xl"><div className="flex items-center justify-between p-5 border-b border-pink-100"><div><h3 className="font-display text-xl font-bold text-[#2B0F1E]">Crear cita manual</h3><p className="text-xs text-neutral-500 mt-1">La cita quedará confirmada y aparecerá en la agenda.</p></div><button onClick={() => setShowBookingForm(false)} className="rounded-xl p-2 hover:bg-pink-50"><X className="w-5 h-5"/></button></div><form onSubmit={createManualBooking} className="p-5 space-y-4"><div className="grid grid-cols-1 sm:grid-cols-2 gap-3"><label className="text-xs font-semibold text-[#2B0F1E]">Nombre de la clienta<input value={booking.clientName} onChange={e => setBooking(v => ({...v, clientName: e.target.value}))} className="mt-1 w-full rounded-xl border border-pink-100 px-3 py-2.5 text-sm" required/></label><label className="text-xs font-semibold text-[#2B0F1E]">Teléfono<input value={booking.clientPhone} onChange={e => setBooking(v => ({...v, clientPhone: e.target.value}))} className="mt-1 w-full rounded-xl border border-pink-100 px-3 py-2.5 text-sm" required/></label><label className="text-xs font-semibold text-[#2B0F1E]">Email (opcional)<input type="email" value={booking.clientEmail} onChange={e => setBooking(v => ({...v, clientEmail: e.target.value}))} className="mt-1 w-full rounded-xl border border-pink-100 px-3 py-2.5 text-sm"/></label><label className="text-xs font-semibold text-[#2B0F1E]">Servicio<select value={booking.serviceId} onChange={e => setBooking(v => ({...v, serviceId: e.target.value}))} className="mt-1 w-full rounded-xl border border-pink-100 px-3 py-2.5 text-sm" required><option value="">Seleccionar servicio</option>{services.filter(service => service.active !== 0).map(service => <option key={service.id} value={service.id}>{service.name} · {service.durationMinutes ?? service.duration ?? 0} min · {money(service.price)}</option>)}</select></label><label className="text-xs font-semibold text-[#2B0F1E]">Especialista<select value={booking.specialistId} onChange={e => setBooking(v => ({...v, specialistId: e.target.value}))} className="mt-1 w-full rounded-xl border border-pink-100 px-3 py-2.5 text-sm"><option value="any">Cualquiera</option>{specialists.filter(person => person.active !== 0).map(person => <option key={person.id} value={person.id}>{person.name}</option>)}</select></label><label className="text-xs font-semibold text-[#2B0F1E]">Fecha<input type="date" value={booking.date} onChange={e => setBooking(v => ({...v, date: e.target.value}))} className="mt-1 w-full rounded-xl border border-pink-100 px-3 py-2.5 text-sm" required/></label><label className="text-xs font-semibold text-[#2B0F1E]">Hora<input type="time" value={booking.time} onChange={e => setBooking(v => ({...v, time: e.target.value}))} className="mt-1 w-full rounded-xl border border-pink-100 px-3 py-2.5 text-sm" required/></label></div><label className="block text-xs font-semibold text-[#2B0F1E]">Notas<textarea value={booking.notes} onChange={e => setBooking(v => ({...v, notes: e.target.value}))} rows={3} className="mt-1 w-full rounded-xl border border-pink-100 px-3 py-2.5 text-sm" placeholder="Detalles importantes para la cita"/></label>{bookingError && <p className="rounded-xl bg-rose-50 border border-rose-200 p-3 text-xs text-rose-700">{bookingError}</p>}<div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-2"><button type="button" onClick={() => setShowBookingForm(false)} className="rounded-xl border border-neutral-200 px-4 py-3 text-sm font-semibold text-neutral-600">Cancelar</button><button type="submit" disabled={bookingSaving} className="rounded-xl bg-[#2B0F1E] px-5 py-3 text-sm font-bold text-white disabled:opacity-50">{bookingSaving ? 'Guardando…' : 'Guardar y confirmar cita'}</button></div></form></div></div>}
    </div>
  );
};