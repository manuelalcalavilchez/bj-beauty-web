// Compartido por la API y la web. El primer tema es el predeterminado.
export const THEMES = [
  { id: 'classic', label: 'Clásica', description: 'Cereza y marfil, con tipografía de revista. Para salones de estilo atemporal.' },
  { id: 'modern', label: 'Moderna', description: 'Lavanda, líneas limpias y fotografía a la izquierda. Para estudios urbanos.' },
  { id: 'alternative', label: 'Alternativa', description: 'Negro, lima y titulares en bloque. Para nail art y diseños atrevidos.' },
  { id: 'natural', label: 'Natural', description: 'Verde salvia y formas suaves. Para centros de cuidado y bienestar.' },
  { id: 'editorial', label: 'Editorial', description: 'Fotografía a toda anchura y texto superpuesto. Para destacar el trabajo visual.' },
];
export const DEFAULT_THEME = THEMES[0].id;
export const isTheme = value => THEMES.some(theme => theme.id === value);

// Las fotos se eligen por servicio. El catálogo anterior guardaba un identificador de icono.
export const TREATMENT_PHOTOS = [
  { id: 'cejas', label: 'Cejas' },
  { id: 'manicura', label: 'Manicura' },
  { id: 'pedicura', label: 'Pedicura' },
  { id: 'esmaltes', label: 'Esmaltes' },
];

export function treatmentPhotoId(value, category) {
  const manual = TREATMENT_PHOTOS.find(photo => value === 'photo:' + photo.id);
  if (manual) return manual.id;
  if (TREATMENT_PHOTOS.some(photo => photo.id === category)) return category;
  if (['brows', 'brows_arch', 'eye'].includes(value)) return 'cejas';
  if (['manicure', 'hand', 'french'].includes(value)) return 'manicura';
  if (['pedicure', 'footprints', 'spa_foot'].includes(value)) return 'pedicura';
  return 'esmaltes';
}

export function validTreatmentPhoto(value) {
  if (typeof value !== 'string' || value.length > 2000000) return false;
  return value === '' || TREATMENT_PHOTOS.some(photo => value === 'photo:' + photo.id)
    || /^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/]+=*$/.test(value);
}

export const SITE_CONTENT_DEFAULTS = {
  web_theme: DEFAULT_THEME,
  hero_kicker: 'Estudio de uñas y cejas',
  hero_title: 'Tu estilo,',
  hero_title_highlight: 'al detalle.',
  hero_subtitle: 'Manicura, pedicura y diseño de cejas. Elige tu servicio y reserva tu cita online.',
  hero_cta_booking: 'Reservar cita',
  hero_cta_whatsapp: 'WhatsApp',
  services_kicker: 'Carta de tratamientos',
  services_title: 'Nuestros servicios',
  services_intro: 'Elige un tratamiento para ver las horas disponibles.',
  services_empty: 'No hay servicios activos publicados.',
  gallery_kicker: 'Galería',
  gallery_title: 'Resultados que enamoran',
  gallery_cta: 'Reservar',
  gallery_empty_title: 'La galería está pendiente de fotografías.',
  gallery_empty_text: 'Añade las imágenes reales desde Staff y aparecerán aquí.',
  closing_title: 'Reserva tu cita',
  closing_subtitle: 'Elige el día y la hora que mejor te vengan.',
  closing_cta_booking: 'Reservar cita',
  instagram_handle: '',
  instagram_url: '',
  facebook_url: '',
  tiktok_url: ''
};
