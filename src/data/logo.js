// El campo logo admite tanto los emblemas ya guardados como un par de archivos.
const uploadedImage = /^data:image\/(?:webp|png|jpeg);base64,[A-Za-z0-9+/]+=*$/;

export function readLogo(value = '') {
  const fallback = { mark: 'bloom', full: '' };
  if (!value || typeof value !== 'string' || value === '/assets/logo.jpg') return fallback;
  if (!value.startsWith('{')) return { mark: value, full: '' };
  try {
    const { mark, full } = JSON.parse(value);
    return {
      mark: typeof mark === 'string' && mark ? mark : fallback.mark,
      full: typeof full === 'string' && uploadedImage.test(full) ? full : '',
    };
  } catch {
    return fallback;
  }
}

export function changeLogo(value, changes) {
  const { mark, full } = { ...readLogo(value), ...changes };
  return full ? JSON.stringify({ mark, full }) : mark;
}

export function logoFavicon(value) {
  const { mark } = readLogo(value);
  return uploadedImage.test(mark) ? mark : '/favicon.svg';
}
