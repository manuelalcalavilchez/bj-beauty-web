import React, { useEffect, useMemo, useState } from 'react';
import {
  ChartLineUpIcon as Activity,
  PaletteIcon as Palette,
  CalendarPlusIcon as CalendarDays,
  CheckIcon as Check,
  CaretLeftIcon as ChevronLeft,
  CaretRightIcon as ChevronRight,
  ClockIcon as Clock3,
  ClipboardTextIcon as ClipboardList,
  FileTextIcon as FileText,
  ImageSquareIcon as Image,
  PlusIcon as Plus,
  SlidersHorizontalIcon as Settings2,
  ShoppingBagIcon as ShoppingBag,
  TrashIcon as Trash2,
  UserIcon as UserRound,
  UsersIcon as Users,
  XIcon as X
} from '@phosphor-icons/react';
import { Appointment } from '../types';
import { apiService, warnAppointmentNotifications } from '../data/api';

type StaffTask = { id: string; title: string; details?: string; dueDate?: string; status: 'Pendiente' | 'En curso' | 'Completada'; createdAt?: string };
type WorkingHour = { day: string; open: string; close: string; breakStart?: string; breakEnd?: string; enabled: boolean };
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
  { id: 'apariencia', label: 'Apariencia', detail: 'Vista previa y estilo de la web pública' },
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
  const pause = dayHours?.breakStart && dayHours.breakEnd ? toMinutes(dayHours.breakEnd) - toMinutes(dayHours.breakStart) : 0;
  const totalOpenMinutes = Math.max(1, endMinute - startMinute - pause);
  const occupiedMinutes = confirmedToday.reduce((sum, appt) => sum + Math.max(0, Number(appt.totalDuration || 0)), 0);
  const occupancy = dayHours?.enabled ? Math.min(100, Math.round(occupiedMinutes / totalOpenMinutes * 100)) : 0;
  const todayLabel = dateObj.toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  const timelineHeight = Math.max(480, Math.ceil(totalOpenMinutes / 60) * 68);

  const monthStart = new Date(dateObj.getFullYear(), dateObj.getMonth(), 1);
  const calendarStart = new Date(monthStart);
  calendarStart.setDate(1 - ((monthStart.getDay() + 6) % 7));
  const monthDays = Array.from({ length: 42 }, (_, index) => {
    const day = new Date(calendarStart);
    day.setDate(calendarStart.getDate() + index);
    return day;
  });
  const monthLabel = dateObj.toLocaleDateString('es-ES', { month: 'long', year: 'numeric' });
  const appointmentsForDate = (date: Date) => appointments
    .filter(item => item.date === toDateKey(date) && item.status !== 'Cancelada')
    .sort((a, b) => a.time.localeCompare(b.time));
  const setAppointmentStatus = async (id: string, status: 'Completada' | 'Confirmada') => {
    const result = await apiService.updateAppointment(id, { status });
    if (result?.success) {
      setAppointments(prev => prev.map(item => item.id === id ? { ...item, status } : item));
      warnAppointmentNotifications(result);
    }
    else window.alert(result?.error || 'No se pudo actualizar el estado de la cita.');
  };
  const toggleAppointmentCompleted = (id: string, completed: boolean) => setAppointmentStatus(id, completed ? 'Completada' : 'Confirmada');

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
    setAppointments(prev => [{...appointment, ...result}, ...prev]);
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
    { id: 'apariencia', title: 'Apariencia', detail: 'Estilo de la web pública', icon: Palette },
    { id: 'contenidos', title: 'Contenidos web', detail: 'Textos y mensajes de la web', icon: FileText },
    { id: 'cancellations', title: 'Cancelaciones', detail: 'Solicitudes pendientes', icon: X },
    { id: 'growth', title: 'Ofertas y campañas', detail: 'Promociones, bonos e Instagram', icon: ShoppingBag },
    { id: 'config', title: 'Horarios y configuración', detail: 'Disponibilidad y datos del salón', icon: Clock3 }
  ];
  const visibleModules = modules.filter(module => dashboardModules.includes(module.id));

  return (
    <div className="space-y-6 sm:space-y-8">
      <section className="rounded-[2rem] bg-gradient-to-br from-[#401824] via-[#4A1731] to-[#761C35] text-white p-5 sm:p-8 shadow-lg">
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
            <button onClick={() => { setBooking({ clientName: '', clientPhone: '', clientEmail: '', serviceId: '', specialistId: 'any', date: selectedDate, time: '10:00', notes: '' }); setBookingError(''); setShowBookingForm(true); }} className="inline-flex items-center justify-center gap-2 rounded-xl bg-white text-[#401824] px-5 py-3 font-bold text-sm hover:bg-pink-100 transition-colors">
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
        <section className="rounded-3xl border border-[#88213C]/20 bg-white p-5 sm:p-6 shadow-sm">
          <div className="mb-4">
            <h3 className="font-display text-xl font-bold text-[#401824]">Personaliza tu Centro de control</h3>
            <p className="mt-1 text-xs text-neutral-500">Marca los módulos que quieres tener a mano en tu jornada. Los cambios se guardan automáticamente.</p>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {DASHBOARD_MODULE_OPTIONS.map(module => (
              <label key={module.id} className="flex cursor-pointer items-start gap-3 rounded-2xl border border-[#88213C]/15 bg-[#FFF9FB] p-4 transition hover:border-[#88213C]/50">
                <input type="checkbox" checked={dashboardModules.includes(module.id)}
                  onChange={event => onDashboardModulesChange(event.target.checked ? [...dashboardModules, module.id] : dashboardModules.filter(id => id !== module.id))}
                  className="mt-1 h-4 w-4 accent-[#88213C]" />
                <span className="min-w-0"><strong className="block text-sm text-[#401824]">{module.label}</strong><span className="mt-1 block text-xs leading-relaxed text-neutral-500">{module.detail}</span></span>
              </label>
            ))}
          </div>
        </section>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1.6fr)_minmax(300px,.9fr)] gap-5">
        <section className="bg-white rounded-3xl border border-[#88213C]/20 shadow-sm overflow-hidden">
          <div className="p-5 sm:p-6 border-b border-pink-100 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="font-display text-xl font-bold text-[#401824]">Agenda mensual</h3>
              <p className="text-xs text-neutral-500 mt-1 capitalize">{monthLabel} · selecciona un día para ver sus citas</p>
            </div>
            <div className="flex items-center gap-2">
              <button aria-label="Mes anterior" onClick={() => { const d = new Date(dateObj); d.setMonth(d.getMonth() - 1); setSelectedDate(toDateKey(new Date(d.getFullYear(), d.getMonth(), Math.min(dateObj.getDate(), new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate())))); }} className="p-2 rounded-lg border border-pink-100 hover:bg-pink-50"><ChevronLeft className="w-4 h-4" /></button>
              <strong className="min-w-[130px] text-center text-sm capitalize text-[#401824]">{monthLabel}</strong>
              <button aria-label="Mes siguiente" onClick={() => { const d = new Date(dateObj); d.setMonth(d.getMonth() + 1); setSelectedDate(toDateKey(new Date(d.getFullYear(), d.getMonth(), Math.min(dateObj.getDate(), new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate())))); }} className="p-2 rounded-lg border border-pink-100 hover:bg-pink-50"><ChevronRight className="w-4 h-4" /></button>
              <button onClick={() => setSelectedDate(toDateKey(new Date()))} className="rounded-lg border border-pink-100 px-3 py-2 text-xs font-semibold hover:bg-pink-50">Hoy</button>
            </div>
          </div>
          <div className="p-4 sm:p-6">
            <div className="grid grid-cols-7 gap-1 sm:gap-2 mb-2">
              {['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'].map(day => <div key={day} className="py-2 text-center text-[10px] font-bold uppercase tracking-wide text-neutral-500">{day}</div>)}
            </div>
            <div className="grid grid-cols-7 gap-1 sm:gap-2">
              {monthDays.map(day => {
                const key = toDateKey(day);
                const items = appointmentsForDate(day);
                const inMonth = day.getMonth() === dateObj.getMonth();
                const selected = key === selectedDate;
                const isToday = key === toDateKey(new Date());
                return <button type="button" key={key} onClick={() => setSelectedDate(key)} className={`min-h-[76px] sm:min-h-[112px] rounded-xl border p-1.5 sm:p-2 text-left transition ${selected ? 'border-[#88213C] bg-pink-50 ring-2 ring-[#88213C]/20' : inMonth ? 'border-pink-100 bg-white hover:border-[#88213C]/60' : 'border-neutral-100 bg-neutral-50 text-neutral-300'} ${isToday ? 'ring-2 ring-[#401824]/20' : ''}`}>
                  <div className="flex items-center justify-between gap-1">
                    <span className={`text-xs font-bold ${inMonth ? 'text-[#401824]' : 'text-neutral-300'}`}>{day.getDate()}</span>
                    {items.length > 0 && <span className="rounded-full bg-[#FFF9F3] px-1.5 py-0.5 text-[9px] font-bold text-[#401824]">{items.length}</span>}
                  </div>
                  <div className="mt-1 space-y-1">
                    {items.slice(0, 2).map(item => <div key={item.id} className={`truncate rounded px-1 py-1 text-[9px] leading-tight ${item.status === 'Completada' ? 'bg-emerald-100 text-emerald-900' : 'bg-[#FFF9F3] text-[#401824]'}`}><b>{item.time}</b><span className="hidden sm:inline"> · {item.clientName}</span></div>)}
                    {items.length > 2 && <p className="text-[9px] text-neutral-500">+{items.length - 2} más</p>}
                  </div>
                </button>;
              })}
            </div>
            <div className="mt-5 rounded-2xl border border-pink-100 bg-[#FFFBFD] p-4 sm:p-5">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                <div><h4 className="font-display text-lg font-bold capitalize text-[#401824]">{dateObj.toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</h4><p className="text-xs text-neutral-500">Marca la casilla cuando la cita se haya realizado.</p></div>
                <span className="rounded-full bg-white px-3 py-1 text-xs font-semibold text-[#401824]">{dayAppointments.length} citas</span>
              </div>
              {dayAppointments.length === 0 ? <p className="py-5 text-center text-sm text-neutral-400">No hay citas para este día.</p> : <div className="space-y-2">
                {dayAppointments.map(appt => {
                  const serviceLabel = appt.serviceIds.map(id => services.find(service => service.id === id)?.name).filter(Boolean).join(' + ') || 'Servicio';
                  const specialist = specialists.find(item => item.id === appt.specialistId)?.name;
                  const completed = appt.status === 'Completada';
                  return <div key={appt.id} className={`flex items-center gap-3 rounded-xl border p-3 transition ${completed ? 'border-emerald-200 bg-emerald-50' : 'border-pink-100 bg-white'}`}>
                    <input type="checkbox" checked={completed} disabled={appt.status === 'Pendiente'} onChange={event => toggleAppointmentCompleted(appt.id, event.target.checked)} aria-label={`Marcar cita de ${appt.clientName} como realizada`} className="h-5 w-5 shrink-0 accent-emerald-600" />
                    <span className="min-w-0 flex-1"><strong className={`block text-sm ${completed ? 'text-emerald-900 line-through' : 'text-[#401824]'}`}>{appt.time} · {appt.clientName}</strong><span className="block truncate text-xs text-neutral-500">{serviceLabel}{specialist ? ` · ${specialist}` : ''}</span></span>
                    <span className="shrink-0 text-xs font-semibold text-neutral-500">{completed ? 'Realizada' : appt.status === 'Pendiente' ? 'Por confirmar' : 'Confirmada'}</span>
                    {appt.status === 'Pendiente' && <button onClick={() => setAppointmentStatus(appt.id,'Confirmada')} className="rounded bg-amber-100 px-2 py-1 text-xs font-bold text-amber-800">Confirmar</button>}
                  </div>;
                })}
              </div>}
            </div>
          </div>
        </section>

        <section className="space-y-5">
          <div className="bg-white rounded-3xl border border-[#88213C]/20 shadow-sm p-5 sm:p-6">
            <div className="flex items-center justify-between gap-2 mb-4"><div><h3 className="font-display text-xl font-bold text-[#401824]">Notas y tareas</h3><p className="text-xs text-neutral-500 mt-1">Pedidos, materiales y recordatorios</p></div><ShoppingBag className="w-5 h-5 text-[#88213C]"/></div>
            <form onSubmit={addTask} className="space-y-2 mb-5">
              <input value={taskTitle} onChange={e => setTaskTitle(e.target.value)} placeholder="Ej. Pedir esmalte rojo" className="w-full rounded-xl border border-pink-100 px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-pink-200" required />
              <textarea value={taskDetails} onChange={e => setTaskDetails(e.target.value)} placeholder="Detalle o nota (opcional)" rows={2} className="w-full resize-y rounded-xl border border-pink-100 px-3 py-2.5 text-xs focus:outline-none focus:ring-2 focus:ring-pink-200" />
              <div className="flex gap-2"><input type="date" aria-label="Fecha límite" value={taskDueDate} onChange={e => setTaskDueDate(e.target.value)} className="min-w-0 flex-1 rounded-xl border border-pink-100 px-2 py-2 text-xs"/><button type="submit" disabled={taskSaving || !taskTitle.trim()} className="inline-flex items-center gap-1.5 rounded-xl bg-[#401824] px-4 py-2 text-xs font-bold text-white disabled:opacity-50"><Plus className="w-3.5 h-3.5"/> Añadir</button></div>
            </form>
            <div className="space-y-2 max-h-[360px] overflow-y-auto">
              {tasks.length === 0 ? <p className="rounded-xl bg-pink-50/70 p-4 text-center text-xs text-neutral-500">Todavía no hay tareas. Añade aquí pedidos o recordatorios.</p> : tasks.map(task => <div key={task.id} className={`rounded-xl border p-3 ${task.status === 'Completada' ? 'border-emerald-100 bg-emerald-50/60' : 'border-pink-100 bg-white'}`}><div className="flex items-start gap-2"><button onClick={() => changeTaskStatus(task, task.status === 'Completada' ? 'Pendiente' : task.status === 'Pendiente' ? 'En curso' : 'Completada')} title="Cambiar estado" className={`mt-0.5 shrink-0 rounded-full p-1 ${task.status === 'Completada' ? 'bg-emerald-500 text-white' : 'border border-pink-200 text-[#88213C]'}`}>{task.status === 'Completada' ? <Check className="w-3 h-3"/> : <Clock3 className="w-3 h-3"/>}</button><div className="min-w-0 flex-1"><p className={`text-xs font-bold text-[#401824] ${task.status === 'Completada' ? 'line-through opacity-60' : ''}`}>{task.title}</p>{task.details && <p className="text-[11px] text-neutral-500 mt-1 whitespace-pre-wrap">{task.details}</p>}<p className="text-[10px] text-neutral-400 mt-1">{task.dueDate ? `Fecha límite: ${task.dueDate} · ` : ''}{task.status}</p></div><button onClick={() => removeTask(task)} aria-label="Eliminar tarea" className="p-1 text-neutral-300 hover:text-rose-500"><Trash2 className="w-3.5 h-3.5"/></button></div></div>)}</div>
          </div>
          <section className="space-y-3">
            <div className="flex items-end justify-between gap-3"><div><h3 className="font-display text-xl font-bold text-[#401824]">Tu espacio de trabajo</h3><p className="mt-1 text-xs text-neutral-500">Accesos que has seleccionado en Configuración</p></div><span className="text-[11px] text-neutral-400">{visibleModules.length} módulos</span></div>
            {visibleModules.length === 0 ? <div className="rounded-2xl border border-dashed border-pink-200 bg-white p-5 text-center text-xs text-neutral-500">No has seleccionado módulos. Actívalos desde Configuración.</div> : (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 2xl:grid-cols-3">{visibleModules.map(module => { const Icon = module.icon; return <button key={module.id} onClick={() => onNavigate(module.id)} className="flex min-h-[92px] items-center gap-3 rounded-2xl border border-pink-100 bg-white p-4 text-left shadow-sm transition hover:-translate-y-0.5 hover:border-[#88213C]/50 hover:shadow-md"><span className="rounded-xl bg-pink-50 p-3 text-[#88213C]"><Icon className="h-5 w-5"/></span><span className="min-w-0 flex-1"><strong className="block text-sm text-[#401824]">{module.title}</strong><span className="mt-0.5 block text-[11px] text-neutral-500">{module.detail}</span></span><ChevronRight className="h-4 w-4 shrink-0 text-neutral-300"/></button>; })}</div>
            )}
          </section>
        </section>
      </div>

      {showBookingForm && <div className="fixed inset-0 z-[100] bg-black/50 backdrop-blur-sm flex items-center justify-center p-3 sm:p-6" onMouseDown={e => { if (e.target === e.currentTarget) setShowBookingForm(false); }}><div className="w-full max-w-xl max-h-[92vh] overflow-y-auto rounded-3xl bg-white shadow-2xl"><div className="flex items-center justify-between p-5 border-b border-pink-100"><div><h3 className="font-display text-xl font-bold text-[#401824]">Crear cita manual</h3><p className="text-xs text-neutral-500 mt-1">La cita quedará confirmada y aparecerá en la agenda.</p></div><button onClick={() => setShowBookingForm(false)} className="rounded-xl p-2 hover:bg-pink-50"><X className="w-5 h-5"/></button></div><form onSubmit={createManualBooking} className="p-5 space-y-4"><div className="grid grid-cols-1 sm:grid-cols-2 gap-3"><label className="text-xs font-semibold text-[#401824]">Nombre de la clienta<input value={booking.clientName} onChange={e => setBooking(v => ({...v, clientName: e.target.value}))} className="mt-1 w-full rounded-xl border border-pink-100 px-3 py-2.5 text-sm" required/></label><label className="text-xs font-semibold text-[#401824]">Teléfono<input value={booking.clientPhone} onChange={e => setBooking(v => ({...v, clientPhone: e.target.value}))} className="mt-1 w-full rounded-xl border border-pink-100 px-3 py-2.5 text-sm" required/></label><label className="text-xs font-semibold text-[#401824]">Email (opcional)<input type="email" value={booking.clientEmail} onChange={e => setBooking(v => ({...v, clientEmail: e.target.value}))} className="mt-1 w-full rounded-xl border border-pink-100 px-3 py-2.5 text-sm"/></label><label className="text-xs font-semibold text-[#401824]">Servicio<select value={booking.serviceId} onChange={e => setBooking(v => ({...v, serviceId: e.target.value}))} className="mt-1 w-full rounded-xl border border-pink-100 px-3 py-2.5 text-sm" required><option value="">Seleccionar servicio</option>{services.filter(service => service.active !== 0).map(service => <option key={service.id} value={service.id}>{service.name} · {service.durationMinutes ?? service.duration ?? 0} min · {money(service.price)}</option>)}</select></label><label className="text-xs font-semibold text-[#401824]">Especialista<select value={booking.specialistId} onChange={e => setBooking(v => ({...v, specialistId: e.target.value}))} className="mt-1 w-full rounded-xl border border-pink-100 px-3 py-2.5 text-sm"><option value="any">Cualquiera</option>{specialists.filter(person => person.active !== 0).map(person => <option key={person.id} value={person.id}>{person.name}</option>)}</select></label><label className="text-xs font-semibold text-[#401824]">Fecha<input type="date" value={booking.date} onChange={e => setBooking(v => ({...v, date: e.target.value}))} className="mt-1 w-full rounded-xl border border-pink-100 px-3 py-2.5 text-sm" required/></label><label className="text-xs font-semibold text-[#401824]">Hora<input type="time" value={booking.time} onChange={e => setBooking(v => ({...v, time: e.target.value}))} className="mt-1 w-full rounded-xl border border-pink-100 px-3 py-2.5 text-sm" required/></label></div><label className="block text-xs font-semibold text-[#401824]">Notas<textarea value={booking.notes} onChange={e => setBooking(v => ({...v, notes: e.target.value}))} rows={3} className="mt-1 w-full rounded-xl border border-pink-100 px-3 py-2.5 text-sm" placeholder="Detalles importantes para la cita"/></label>{bookingError && <p className="rounded-xl bg-rose-50 border border-rose-200 p-3 text-xs text-rose-700">{bookingError}</p>}<div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-2"><button type="button" onClick={() => setShowBookingForm(false)} className="rounded-xl border border-neutral-200 px-4 py-3 text-sm font-semibold text-neutral-600">Cancelar</button><button type="submit" disabled={bookingSaving} className="rounded-xl bg-[#401824] px-5 py-3 text-sm font-bold text-white disabled:opacity-50">{bookingSaving ? 'Guardando…' : 'Guardar y confirmar cita'}</button></div></form></div></div>}
    </div>
  );
};