import React, { useState } from 'react';
import { ArrowCounterClockwiseIcon, CheckIcon, UploadSimpleIcon } from '@phosphor-icons/react';
import { TREATMENT_PHOTOS, treatmentPhotoId } from '../../website.js';
import { readImage } from '../data/readImage';
import { isCustomIconImage } from './BeautyIcons';

type Service = { name?: string; icon?: string; category?: string };

export function ServicePhoto({ service, className = '' }: { service: Service; className?: string }) {
  const fallback = '/tratamientos/' + treatmentPhotoId(service.icon, service.category) + '.webp';
  const src = isCustomIconImage(service.icon) ? service.icon : fallback;
  return <img key={src} src={src} alt="" width={960} height={640} loading="lazy"
    decoding="async" referrerPolicy="no-referrer" className={className}
    onError={event => {
      if (event.currentTarget.getAttribute('src') !== fallback) event.currentTarget.src = fallback;
    }} />;
}

export function ServicePhotoPicker({ service, onChange }: {
  service: Service;
  onChange: (photo: string) => Promise<void> | void;
}) {
  const [saving, setSaving] = useState(false);
  const custom = isCustomIconImage(service.icon);
  const automatic = !custom && !service.icon?.startsWith('photo:');
  const current = custom ? null : treatmentPhotoId(service.icon, service.category);

  async function select(photo: string) {
    if (saving) return;
    setSaving(true);
    try { await onChange(photo); } finally { setSaving(false); }
  }

  return <fieldset disabled={saving} className="min-w-0 space-y-3 rounded-2xl border border-neutral-200 bg-white p-3 sm:p-4">
    <legend className="sr-only">Foto de {service.name}</legend>
    <div className="flex items-center gap-3">
      <ServicePhoto service={service} className="w-24 aspect-[3/2] shrink-0 rounded-lg object-cover" />
      <div>
        <p className="text-sm font-bold text-[#401824]">{service.name}</p>
        <p className="text-xs text-neutral-600" role="status">{saving ? 'Guardando…' : custom ? 'Foto propia' : automatic ? 'Según categoría' : 'Foto del catálogo'}</p>
      </div>
    </div>
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
      {TREATMENT_PHOTOS.map(({ id, label }) => (
        <button type="button" className="relative overflow-hidden rounded-lg border border-neutral-200 text-xs font-medium text-[#401824] aria-pressed:ring-2 aria-pressed:ring-[#88213C]"
          key={id} aria-label={`Usar foto de ${label} para ${service.name}`} aria-pressed={id === current}
          onClick={() => select('photo:' + id)}>
          <ServicePhoto service={{ icon: 'photo:' + id }} className="w-full aspect-[3/2] object-cover" />
          <span className="block py-1.5">{label}</span>
          {id === current && <CheckIcon size={20} weight="bold" className="absolute right-1 top-1 rounded-full bg-[#88213C] p-1 text-white" />}
        </button>
      ))}
    </div>
    <div className="flex flex-wrap gap-2 text-xs font-semibold text-[#401824]">
      <label className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-lg border border-neutral-300 px-3 focus-within:ring-2 hover:bg-[#FFF9F3]">
        <UploadSimpleIcon size={17} /> Subir foto
        <input type="file" accept="image/png,image/jpeg,image/webp" className="sr-only"
          aria-label={`Subir foto de ${service.name}`}
          onChange={event => {
            readImage(event.target.files?.[0], select, 960);
            event.target.value = '';
          }} />
      </label>
      {!automatic && <button type="button" className="inline-flex min-h-11 items-center gap-2 px-2" onClick={() => select('')}>
        <ArrowCounterClockwiseIcon size={16} /> Usar categoría
      </button>}
    </div>
  </fieldset>;
}
