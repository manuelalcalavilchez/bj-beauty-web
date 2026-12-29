import React, { useEffect, useState } from 'react';
import {
  CookieIcon as Cookie,
  XIcon as X
} from '@phosphor-icons/react';
import { apiService, CONFIG_UPDATED_EVENT } from '../data/api';

type LegalConfig = { legalTitular?: string; legalNif?: string; legalAddress?: string; legalEmail?: string; legalPhone?: string; legalRegistry?: string; legalCustomNotice?: string; privacyCustomText?: string; cookiesCustomText?: string };
type LegalKind = 'legal' | 'privacy' | 'cookies';
const CONSENT_KEY = 'bettynails_cookie_consent_v1';

const LEGAL_LINKS: { kind: LegalKind; label: string }[] = [
  { kind: 'legal', label: 'Aviso Legal' },
  { kind: 'privacy', label: 'Privacidad' },
  { kind: 'cookies', label: 'Cookies' },
];

export const LegalAndCookies: React.FC = () => {
  const [config, setConfig] = useState<LegalConfig>({});
  const [page, setPage] = useState<LegalKind | null>(null);
  const [banner, setBanner] = useState(false);
  const [optionsOpen, setOptionsOpen] = useState(false);
  const [preferences, setPreferences] = useState({ necessary: true, analytics: false, marketing: false });

  useEffect(() => {
    const refresh = () => apiService.getConfig().then((data: LegalConfig) => setConfig(data || {}));
    refresh();
    window.addEventListener(CONFIG_UPDATED_EVENT, refresh);
    const openPrivacy = () => setPage('privacy'); window.addEventListener('bettynails:open-privacy', openPrivacy);
    try { if (!localStorage.getItem(CONSENT_KEY)) setBanner(true); } catch { setBanner(true); }
    return () => {
      window.removeEventListener(CONFIG_UPDATED_EVENT, refresh);
      window.removeEventListener('bettynails:open-privacy', openPrivacy);
    };
  }, []);

  // Bloquea el scroll de fondo mientras hay un diálogo legal abierto (importante en móvil).
  useEffect(() => {
    if (!page) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = previous; };
  }, [page]);

  const save = (choice: typeof preferences) => {
    const value = { ...choice, necessary: true, savedAt: new Date().toISOString() };
    try { localStorage.setItem(CONSENT_KEY, JSON.stringify(value)); } catch { /* storage may be unavailable */ }
    setPreferences(value); setBanner(false);
  };

  const rows = [
    ['Titular', config.legalTitular], ['NIF/CIF', config.legalNif], ['Domicilio', config.legalAddress],
    ['Email', config.legalEmail], ['Teléfono', config.legalPhone], ['Datos registrales', config.legalRegistry]
  ].filter(([, value]) => typeof value === 'string' && value.trim());
  const heading = page === 'legal' ? 'Aviso Legal' : page === 'privacy' ? 'Política de Privacidad' : 'Política de Cookies';

  const checkboxRow = 'flex min-h-11 items-center gap-2.5 rounded-lg px-1';

  return <>
    <nav aria-label="Información legal" className="flex flex-wrap items-center justify-center gap-x-1 gap-y-1">
      {LEGAL_LINKS.map((link) => (
        <button
          key={link.kind}
          type="button"
          onClick={() => setPage(link.kind)}
          className="inline-flex min-h-11 items-center rounded-lg px-2.5 text-[12px] font-medium text-[var(--accent)] underline decoration-[var(--line)] decoration-1 underline-offset-4 transition-colors hover:text-[var(--accent)] active:text-[var(--accent)]"
        >
          {link.label}
        </button>
      ))}
      <button
        type="button"
        onClick={() => setBanner(true)}
        className="inline-flex min-h-11 items-center rounded-lg px-2.5 text-[12px] font-medium text-[var(--accent)] underline decoration-[var(--line)] decoration-1 underline-offset-4 transition-colors hover:text-[var(--accent)] active:text-[var(--accent)]"
      >
        Preferencias
      </button>
    </nav>

    {page && <div className="fixed inset-0 z-[100] flex items-end justify-center bg-black/60 p-0 backdrop-blur-[2px] sm:items-center sm:p-4" role="dialog" aria-modal="true" aria-label={heading}>
      <section className="nav-safe flex max-h-[88dvh] w-full max-w-2xl flex-col overflow-hidden rounded-t-3xl bg-white text-[var(--ink)] shadow-2xl sm:max-h-[85vh] sm:rounded-2xl">
        <header className="flex items-center justify-between gap-4 border-b border-[var(--line)]/40 px-5 py-3.5">
          <h2 className="font-serif text-xl font-bold">{heading}</h2>
          <button
            type="button"
            onClick={() => setPage(null)}
            aria-label="Cerrar"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[var(--tint)] text-[var(--ink)] active:scale-95"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </header>

        <div className="flex-1 overflow-y-auto overscroll-contain px-5 py-4">
          {page === 'legal' && <><div className="space-y-2 text-sm">{rows.map(([label, value]) => <p key={label}><strong>{label}:</strong> {value}</p>)}</div>{config.legalCustomNotice?.trim() && <p className="mt-4 whitespace-pre-wrap text-sm">{config.legalCustomNotice}</p>}</>}
          {page === 'privacy' && <><p className="text-[14px] leading-relaxed">Los datos personales facilitados mediante los formularios se utilizan para gestionar solicitudes de cita, atender consultas y mantener la relación con el cliente. La base jurídica es la gestión de la solicitud y, cuando corresponda, el consentimiento. Los datos se conservarán durante el tiempo necesario para atender la solicitud y cumplir las obligaciones legales. Puedes ejercer tus derechos de acceso, rectificación, supresión, oposición, limitación y portabilidad contactando con el responsable mediante los datos que figuran en el Aviso Legal.</p>{config.legalEmail?.trim() && <p className="mt-3 text-sm">Contacto de privacidad: {config.legalEmail}</p>}{config.privacyCustomText?.trim() && <p className="mt-4 whitespace-pre-wrap text-sm">{config.privacyCustomText}</p>}</>}
          {page === 'cookies' && <><p className="text-[14px] leading-relaxed">Este sitio utiliza almacenamiento técnico necesario para recordar las preferencias de consentimiento. Las cookies o tecnologías no necesarias solo deben activarse con tu autorización. Puedes aceptar, rechazar o configurar tus preferencias en cualquier momento desde el enlace del pie de página.</p>{config.cookiesCustomText?.trim() && <p className="mt-4 whitespace-pre-wrap text-sm">{config.cookiesCustomText}</p>}</>}
        </div>

        <div className="nav-safe border-t border-[var(--line)]/40 px-5 py-3">
          <button
            type="button"
            onClick={() => setPage(null)}
            className="flex h-12 w-full items-center justify-center rounded-xl bg-[var(--ink)] text-xs font-bold uppercase tracking-wider text-white active:opacity-90"
          >
            Cerrar
          </button>
        </div>
      </section>
    </div>}

    {banner && (
      <div
        role="dialog"
        aria-label="Preferencias de cookies"
        className="fixed inset-x-2 bottom-[calc(4.5rem+env(safe-area-inset-bottom,0px))] z-[110] mx-auto max-w-md rounded-2xl border border-[var(--accent)]/25 bg-white p-4 text-[var(--ink)] shadow-[0_16px_40px_rgba(43,15,30,0.22)] sm:inset-x-4 sm:max-w-xl sm:p-5 lg:bottom-5 lg:left-6 lg:right-auto lg:mx-0"
      >
        <div className="flex items-start gap-2.5">
          <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[var(--tint)] text-[var(--accent)]">
            <Cookie className="h-4 w-4" aria-hidden="true" />
          </span>
          <div className="min-w-0 flex-1">
            <h3 className="font-serif text-[15px] font-bold leading-tight">Cookies</h3>
            <p className="mt-0.5 text-[11.5px] leading-snug text-[var(--muted)]">
              Solo usamos almacenamiento necesario. Tú decides el resto.
            </p>
          </div>
          <button
            type="button"
            onClick={() => save(preferences)}
            aria-label="Cerrar y mantener solo las necesarias"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-[var(--muted)] active:bg-[var(--tint)]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="mt-2.5 grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => save({ necessary: true, analytics: false, marketing: false })}
            className="h-11 w-full rounded-xl border border-[var(--line)] bg-white text-[12px] font-bold text-[var(--ink)] active:bg-[var(--tint)]"
          >
            Solo necesarias
          </button>
          <button
            type="button"
            onClick={() => save({ necessary: true, analytics: true, marketing: true })}
            className="h-11 w-full rounded-xl bg-[var(--ink)] text-[12px] font-bold text-white active:opacity-90"
          >
            Aceptar todo
          </button>
        </div>

        {optionsOpen && (
          <div className="mt-2 rounded-xl bg-[var(--tint)]/70 p-2">
            <div className="flex flex-wrap gap-x-3">
              <label className={`${checkboxRow} text-[11.5px]`}><input type="checkbox" checked disabled className="h-4 w-4 accent-[var(--accent)]" /> Necesarias</label>
              <label className={`${checkboxRow} text-[11.5px]`}><input type="checkbox" checked={preferences.analytics} onChange={e => setPreferences(p => ({ ...p, analytics: e.target.checked }))} className="h-4 w-4 accent-[var(--accent)]" /> Analítica</label>
              <label className={`${checkboxRow} text-[11.5px]`}><input type="checkbox" checked={preferences.marketing} onChange={e => setPreferences(p => ({ ...p, marketing: e.target.checked }))} className="h-4 w-4 accent-[var(--accent)]" /> Marketing</label>
            </div>
            <button
              type="button"
              onClick={() => save(preferences)}
              className="mt-1 h-10 w-full rounded-lg bg-[var(--accent)] text-[12px] font-bold text-white active:opacity-90"
            >
              Guardar mis preferencias
            </button>
          </div>
        )}

        <div className="mt-1 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setOptionsOpen(o => !o)}
            aria-expanded={optionsOpen}
            className="min-h-11 px-1 text-[11px] font-semibold text-[var(--accent)] underline underline-offset-2"
          >
            {optionsOpen ? 'Ocultar opciones' : 'Configurar'}
          </button>
          <button
            type="button"
            onClick={() => { setBanner(false); setPage('cookies'); }}
            className="min-h-11 px-1 text-[11px] font-medium text-[var(--accent)] underline underline-offset-2"
          >
            Más información
          </button>
        </div>
      </div>
    )}
  </>;
};
