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
