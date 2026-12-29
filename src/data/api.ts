// Servicio API para comunicarse con el servidor Express
const API_BASE = '/api';

// ==================== SESIÓN STAFF ====================
// El token lo emite el servidor tras validar el PIN (POST /api/staff/login).
const STAFF_TOKEN_KEY = 'bettynails_staff_token';
export const STAFF_UNAUTHORIZED_EVENT = 'bettynails:staff-unauthorized';
export const CONFIG_UPDATED_EVENT = 'bettynails:config-updated';
export const SERVICES_UPDATED_EVENT = 'bettynails:services-updated';
export const CONTENT_UPDATED_EVENT = 'bettynails:content-updated';

export const normalizeWhatsAppDigits = (raw?: string, fallback = ''): string => {
  const digits = String(raw || '').replace(/\D/g, '').replace(/^00/, '');
  if (!/^\d{9,15}$/.test(digits)) return fallback;
  if (digits.length === 9 && /^[6789]/.test(digits)) return `34${digits}`;
  return digits;
};

export const formatPhoneDisplay = (raw?: string, fallback = ''): string => {
  const digits = String(raw || '').replace(/\D/g, '');
  if (!digits) return fallback;
  const local = digits.startsWith('34') && digits.length === 11 ? digits.slice(2) : digits;
  if (local.length === 9) {
    return `${local.slice(0, 3)} ${local.slice(3, 6)} ${local.slice(6)}`;
  }
  return String(raw || '').trim() || fallback;
};

export const staffSession = {
  getToken: () => sessionStorage.getItem(STAFF_TOKEN_KEY) || '',
  setToken: (token: string) => sessionStorage.setItem(STAFF_TOKEN_KEY, token),
  clear: () => sessionStorage.removeItem(STAFF_TOKEN_KEY)
};

// fetch con el token Staff adjunto (si existe). Un 401 con sesión activa la invalida.
const apiFetch = async (url: string, init: RequestInit = {}) => {
  const token = staffSession.getToken();
  const headers = new Headers(init.headers || {});
  if (token) headers.set('Authorization', `Bearer ${token}`);
  const res = await fetch(url, { ...init, headers });
  if (res.status === 401 && token) {
    staffSession.clear();
    window.dispatchEvent(new Event(STAFF_UNAUTHORIZED_EVENT));
  }
  return res;
};

export interface AppointmentUpdateResult {
  success?: boolean;
  error?: string;
  notification?: 'enviado' | 'no enviado' | null;
  managerNotification?: string | null;
}

// La cita ya está guardada aunque la entrega del aviso externo no se confirme.
export function warnAppointmentNotifications(result: AppointmentUpdateResult) {
  if (result.notification === 'no enviado') window.alert('Estado guardado, pero no se pudo enviar el correo.');
  if (result.managerNotification && result.managerNotification !== 'Aceptado por WhatsApp') {
    window.alert('Cita guardada, pero el aviso de WhatsApp no se ha confirmado.');
  }
}

export interface SiteContentResponse {
  content: Record<string, string>;
  defaults: Record<string, string>;
  updatedAt: string | null;
}

let configCache: { at: number; data: any } | null = null;
let configInflight: Promise<any> | null = null;

export const apiService = {
  // STAFF
  async staffLogin(pin: string): Promise<{ success?: boolean; token?: string; error?: string; retryAfter?: number; remaining?: number }> {
    try {
      const res = await fetch(`${API_BASE}/staff/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pin })
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data?.token) {
        staffSession.setToken(data.token);
        return { success: true };
      }
      return { error: data?.error || 'No se pudo iniciar sesión', retryAfter: data?.retryAfter, remaining: data?.remaining };
    } catch (err) {
      console.error('Error en login Staff:', err);
      return { error: 'No se pudo contactar con el servidor' };
    }
  },

  async staffCheckSession(): Promise<boolean> {
    if (!staffSession.getToken()) return false;
    try {
      const res = await apiFetch(`${API_BASE}/staff/session`);
      return res.ok;
    } catch {
      return false;
    }
  },

  async staffLogout() {
    try {
      if (staffSession.getToken()) await apiFetch(`${API_BASE}/staff/logout`, { method: 'POST' });
    } catch { /* la sesión local se elimina igualmente */ }
    staffSession.clear();
  },

  // CONTENIDOS
  async getContent(): Promise<SiteContentResponse | null> {
    try {
      const res = await fetch(`${API_BASE}/content`);
      if (!res.ok) return null;
      return res.json();
    } catch (err) {
      console.error('Error fetching content:', err);
      return null;
    }
  },

  async updateContent(content: Record<string, string>): Promise<(SiteContentResponse & { success?: boolean; error?: string }) | { error: string }> {
    try {
      const res = await apiFetch(`${API_BASE}/content`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ content })
      });
      const data = await res.json();
      if (res.ok && data?.success) window.dispatchEvent(new Event(CONTENT_UPDATED_EVENT));
      return data;
    } catch (err) {
      console.error('Error updating content:', err);
      return { error: 'No se pudo contactar con el servidor' };
    }
  },

  // CRM
  async getCrmCustomers() {
    try { const res = await apiFetch(`${API_BASE}/crm/customers`); return res.ok ? res.json() : []; }
    catch (err) { return []; }
  },
  async saveCrmCustomer(customer: any) {
    try {
      const res = await apiFetch(`${API_BASE}/crm/customers`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(customer) });
      const data = await res.json(); return res.ok ? data : { error: data.error || 'No se pudo guardar el cliente.' };
    } catch (err) { return { error: 'No se pudo conectar con el servidor.' }; }
  },
  async getCrmInvoices() {
    try { const res = await apiFetch(`${API_BASE}/crm/invoices`); return res.ok ? res.json() : []; }
    catch (err) { return []; }
  },
  async createCrmInvoice(invoice: any) {
    try {
      const res = await apiFetch(`${API_BASE}/crm/invoices`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(invoice) });
      const data = await res.json(); return res.ok ? data : { error: data.error || 'No se pudo crear la factura.' };
    } catch (err) { return { error: 'No se pudo conectar con el servidor.' }; }
  },
  async updateCrmInvoiceStatus(id: string, status: string) {
    try {
      const res = await apiFetch(`${API_BASE}/crm/invoices/${encodeURIComponent(id)}/status`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ status }) });
      const data = await res.json(); return res.ok ? data : { error: data.error || 'No se pudo actualizar la factura.' };
    } catch (err) { return { error: 'No se pudo conectar con el servidor.' }; }
  },

  // CRECIMIENTO: ofertas, bonos regalo y campañas
  async getPublicOffers() { try { const res = await fetch(`${API_BASE}/public/offers`); return res.ok ? res.json() : []; } catch { return []; } },
  async getStaffOffers() { try { const res = await apiFetch(`${API_BASE}/staff/offers`); return res.ok ? res.json() : []; } catch { return []; } },
  async saveOffer(offer: any, id?: string) {
    try { const res = await apiFetch(`${API_BASE}/staff/offers${id ? `/${encodeURIComponent(id)}` : ''}`, { method: id ? 'PUT' : 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(offer) }); const data = await res.json(); return res.ok ? data : { error: data.error || 'No se pudo guardar la oferta.' }; }
    catch { return { error: 'No se pudo conectar con el servidor.' }; }
  },
  async deleteOffer(id: string) { try { const res = await apiFetch(`${API_BASE}/staff/offers/${encodeURIComponent(id)}`, { method: 'DELETE' }); return await res.json(); } catch { return { error: 'No se pudo conectar con el servidor.' }; } },
  async getVouchers() { try { const res = await apiFetch(`${API_BASE}/staff/vouchers`); return res.ok ? res.json() : []; } catch { return []; } },
  async createVoucher(voucher: any) { try { const res = await apiFetch(`${API_BASE}/staff/vouchers`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(voucher) }); const data = await res.json(); return res.ok ? data : { error: data.error || 'No se pudo emitir el bono.' }; } catch { return { error: 'No se pudo conectar con el servidor.' }; } },
  async sendVoucherEmail(id: string) { try { const res = await apiFetch('/api/staff/vouchers/' + encodeURIComponent(id) + '/send-email', { method: 'POST' }); const data = await res.json(); return res.ok ? data : { error: data.error || 'No se pudo enviar el bono.' }; } catch { return { error: 'No se pudo conectar con el servidor.' }; } },
  async redeemVoucher(id: string, amount: number, note = '') { try { const res = await apiFetch(`${API_BASE}/staff/vouchers/${encodeURIComponent(id)}/redeem`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ amount, note }) }); const data = await res.json(); return res.ok ? data : { error: data.error || 'No se pudo canjear el bono.' }; } catch { return { error: 'No se pudo conectar con el servidor.' }; } },
  async getVoucherTransactions(id: string) { try { const res = await apiFetch(`${API_BASE}/staff/vouchers/${encodeURIComponent(id)}/transactions`); return res.ok ? res.json() : []; } catch { return []; } },
  async getCampaigns() { try { const res = await apiFetch(`${API_BASE}/staff/campaigns`); return res.ok ? res.json() : []; } catch { return []; } },
  async saveCampaign(campaign: any, id?: string) { try { const res = await apiFetch(`${API_BASE}/staff/campaigns${id ? `/${encodeURIComponent(id)}` : ''}`, { method: id ? 'PUT' : 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(campaign) }); const data = await res.json(); return res.ok ? data : { error: data.error || 'No se pudo guardar la campaña.' }; } catch { return { error: 'No se pudo conectar con el servidor.' }; } },
  async deleteCampaign(id: string) { try { const res = await apiFetch(`${API_BASE}/staff/campaigns/${encodeURIComponent(id)}`, { method: 'DELETE' }); return await res.json(); } catch { return { error: 'No se pudo conectar con el servidor.' }; } },

  // TAREAS DE CABINA
  async getStaffTasks() {
    try { const res = await apiFetch(`${API_BASE}/staff/tasks`); return res.ok ? res.json() : []; }
    catch (err) { console.error('Error fetching staff tasks:', err); return []; }
  },
  async createStaffTask(task: any) {
    try { const res = await apiFetch(`${API_BASE}/staff/tasks`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(task) }); const data = await res.json(); return res.ok ? data : { error: data.error || 'No se pudo guardar la tarea.' }; }
    catch (err) { return { error: 'No se pudo conectar con el servidor.' }; }
  },
  async updateStaffTask(id: string, data: any) {
    try { const res = await apiFetch(`${API_BASE}/staff/tasks/${encodeURIComponent(id)}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) }); const result = await res.json(); return res.ok ? result : { error: result.error || 'No se pudo actualizar la tarea.' }; }
    catch (err) { return { error: 'No se pudo conectar con el servidor.' }; }
  },
  async deleteStaffTask(id: string) {
    try { const res = await apiFetch(`${API_BASE}/staff/tasks/${encodeURIComponent(id)}`, { method: 'DELETE' }); return await res.json(); }
    catch (err) { return { error: 'No se pudo conectar con el servidor.' }; }
  },

  // CITAS
  async getAppointments() {
    try {
      const res = await apiFetch(`${API_BASE}/appointments`);
      return res.json();
    } catch (err) {
      console.error('Error fetching appointments:', err);
      return [];
    }
  },

  async createAppointment(appointment: any) {
    try {
      const res = await apiFetch(`${API_BASE}/appointments`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(appointment)
      });
      return res.json();
    } catch (err) {
      console.error('Error creating appointment:', err);
      return { error: err };
    }
  },

  async updateAppointment(id: string, data: {status?: string; notes?: string | null}): Promise<AppointmentUpdateResult> {
    try {
      const res = await apiFetch(`${API_BASE}/appointments/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data)
      });
      return res.json();
    } catch (err) {
      console.error('Error updating appointment:', err);
      return { error: err instanceof Error ? err.message : 'No se pudo actualizar el estado de la cita.' };
    }
  },

  async deleteAppointment(id: string) {
    try {
      const res = await apiFetch(`${API_BASE}/appointments/${id}`, {
        method: 'DELETE'
      });
      return res.json();
    } catch (err) {
      console.error('Error deleting appointment:', err);
      return { error: err };
    }
  },

  // PORTAL CLIENTE Y SOLICITUDES DE CANCELACIÓN
  async getCustomerAppointments(locator: string, phone: string) {
    try {
      const params = new URLSearchParams({ locator, phone });
      const res = await fetch(`${API_BASE}/customer/appointments?${params.toString()}`);
      const data = await res.json();
      return res.ok ? data : { error: data.error || 'No se pudieron consultar las citas.' };
    } catch (err) { return { error: 'No se pudo conectar con el servidor.' }; }
  },

  async requestAppointmentCancellation(id: string, data: { locator: string; phone: string; reason: string }) {
    try {
      const res = await fetch(`${API_BASE}/customer/appointments/${encodeURIComponent(id)}/cancellation-requests`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data)
      });
      const result = await res.json();
      return res.ok ? result : { error: result.error || 'No se pudo enviar la solicitud.' };
    } catch (err) { return { error: 'No se pudo conectar con el servidor.' }; }
  },

  async getCancellationRequests() {
    try {
      const res = await apiFetch(`${API_BASE}/cancellation-requests`);
      return res.ok ? res.json() : [];
    } catch (err) { return []; }
  },

  async decideCancellationRequest(id: string, decision: 'Aceptada' | 'Rechazada', decisionNotes = '') {
    try {
      const res = await apiFetch(`${API_BASE}/cancellation-requests/${encodeURIComponent(id)}/decision`, {
        method: 'PUT', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ decision, decisionNotes })
      });
      const result = await res.json();
      return res.ok ? result : { error: result.error || 'No se pudo guardar la decisión.' };
    } catch (err) { return { error: 'No se pudo conectar con el servidor.' }; }
  },

  // DISEÑOS
  async getDesigns() {
    try {
      const res = await apiFetch(`${API_BASE}/designs`);
      return res.json();
    } catch (err) {
      console.error('Error fetching designs:', err);
      return [];
    }
  },

  async createDesign(design: any) {
    try {
      const res = await apiFetch(`${API_BASE}/designs`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(design)
      });
      return res.json();
    } catch (err) {
      console.error('Error creating design:', err);
      return { error: err };
    }
  },

  async updateDesign(id: string, data: any) {
    try {
      const res = await apiFetch(`${API_BASE}/designs/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data)
      });
      return res.json();
    } catch (err) {
      console.error('Error updating design:', err);
      return { error: err };
    }
  },

  async deleteDesign(id: string) {
    try {
      const res = await apiFetch(`${API_BASE}/designs/${id}`, {
        method: 'DELETE'
      });
      return res.json();
    } catch (err) {
      console.error('Error deleting design:', err);
      return { error: err };
    }
  },

  // CONFIGURACIÓN
  // La config se pide desde varios componentes (logo, hero, footer, cookies…).
  // En móvil cada petición extra pesa: cacheamos la respuesta y compartimos la petición en curso.
  async getConfig(force = false) {
    if (!force && configCache && Date.now() - configCache.at < 60_000) {
      return configCache.data;
    }
    if (!force && configInflight) return configInflight;
    configInflight = (async () => {
      try {
        const res = await apiFetch(`${API_BASE}/config`, { cache: 'no-cache' });
        const data = await res.json();
        configCache = { at: Date.now(), data };
        return data;
      } catch (err) {
        console.error('Error fetching config:', err);
        return {};
      } finally {
        configInflight = null;
      }
    })();
    return configInflight;
  },

  // Config completa para Staff (incluye datos legales y textos privados).
  async getStaffConfig() {
    try {
      const res = await apiFetch(`${API_BASE}/staff/config`);
      return res.ok ? await res.json() : {};
    } catch (err) {
      console.error('Error fetching staff config:', err);
      return {};
    }
  },

  async updateConfig(config: any) {
    try {
      const res = await apiFetch(`${API_BASE}/config`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(config)
      });
      const data = await res.json();
      if (data?.success) {
        configCache = null;
        window.dispatchEvent(new Event(CONFIG_UPDATED_EVENT));
      }
      return data;
    } catch (err) {
      console.error('Error updating config:', err);
      return { error: err };
    }
  },

  // SERVICIOS
  async getServices() {
    try {
      const res = await apiFetch(`${API_BASE}/services`);
      return res.json();
    } catch (err) {
      console.error('Error fetching services:', err);
      return [];
    }
  },

  async createService(service: any) {
    try {
      const res = await apiFetch(`${API_BASE}/services`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(service)
      });
      const data = await res.json();
      if (data?.success) window.dispatchEvent(new Event(SERVICES_UPDATED_EVENT));
      return data;
    } catch (err) {
      console.error('Error creating service:', err);
      return { error: err };
    }
  },

  async updateServicePhoto(id: string, photo: string) {
    try {
      const res = await apiFetch(`${API_BASE}/services/${encodeURIComponent(id)}/photo`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ photo })
      });
      const data = await res.json();
      if (res.ok && data?.success) window.dispatchEvent(new Event(SERVICES_UPDATED_EVENT));
      return data;
    } catch {
      return { error: 'No se pudo conectar con el servidor.' };
    }
  },

  async updateService(id: string, service: any) {
    try {
      const res = await apiFetch(`${API_BASE}/services/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(service)
      });
      const data = await res.json();
      if (data?.success) window.dispatchEvent(new Event(SERVICES_UPDATED_EVENT));
      return data;
    } catch (err) {
      console.error('Error updating service:', err);
      return { error: err };
    }
  },

  async deleteService(id: string) {
    try {
      const res = await apiFetch(`${API_BASE}/services/${id}`, {
        method: 'DELETE'
      });
      const data = await res.json();
      if (data?.success) window.dispatchEvent(new Event(SERVICES_UPDATED_EVENT));
      return data;
    } catch (err) {
      console.error('Error deleting service:', err);
      return { error: err };
    }
  },

  // ESPECIALISTAS
  async getSpecialists() {
    try {
      const res = await apiFetch(`${API_BASE}/specialists`);
      return res.json();
    } catch (err) {
      console.error('Error fetching specialists:', err);
      return [];
    }
  },

  async createSpecialist(specialist: any) {
    try {
      const res = await apiFetch(`${API_BASE}/specialists`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(specialist)
      });
      return res.json();
    } catch (err) {
      console.error('Error creating specialist:', err);
      return { error: err };
    }
  },

  async updateSpecialist(id: string, specialist: any) {
    try {
      const res = await apiFetch(`${API_BASE}/specialists/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(specialist)
      });
      return res.json();
    } catch (err) {
      console.error('Error updating specialist:', err);
      return { error: err };
    }
  },

  async deleteSpecialist(id: string) {
    try {
      const res = await apiFetch(`${API_BASE}/specialists/${id}`, {
        method: 'DELETE'
      });
      return res.json();
    } catch (err) {
      console.error('Error deleting specialist:', err);
      return { error: err };
    }
  },

  // GALERÍA
  async getGallery() {
    try {
      const res = await apiFetch(`${API_BASE}/gallery`);
      return res.json();
    } catch (err) {
      console.error('Error fetching gallery:', err);
      return [];
    }
  },

  async uploadPhoto(photo: any) {
    try {
      const res = await apiFetch(`${API_BASE}/gallery`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(photo)
      });
      return res.json();
    } catch (err) {
      console.error('Error uploading photo:', err);
      return { error: err };
    }
  },

  async deletePhoto(id: string) {
    try {
      const res = await apiFetch(`${API_BASE}/gallery/${id}`, {
        method: 'DELETE'
      });
      return res.json();
    } catch (err) {
      console.error('Error deleting photo:', err);
      return { error: err };
    }
  },

  // SOLICITUDES DE CITA
  async submitBookingRequest(request: any) {
    try {
      const res = await apiFetch(`${API_BASE}/booking-request`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(request)
      });
      return res.json();
    } catch (err) {
      console.error('Error submitting booking request:', err);
      return { error: err };
    }
  },

  async getBookingRequests() {
    try {
      const res = await apiFetch(`${API_BASE}/booking-requests`);
      return res.json();
    } catch (err) {
      console.error('Error fetching booking requests:', err);
      return [];
    }
  },

  async updateBookingRequest(id: string, status: string) {
    try {
      const res = await apiFetch(`${API_BASE}/booking-requests/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status })
      });
      return res.json();
    } catch (err) {
      console.error('Error updating booking request:', err);
      return { error: err };
    }
  },

  async deleteBookingRequest(id: string) {
    try {
      const res = await apiFetch(`${API_BASE}/booking-requests/${id}`, {
        method: 'DELETE'
      });
      return res.json();
    } catch (err) {
      console.error('Error deleting booking request:', err);
      return { error: err };
    }
  },

  // SALUD
  async checkHealth() {
    try {
      const res = await apiFetch(`${API_BASE}/health`);
      return res.ok;
    } catch {
      return false;
    }
  }
};
