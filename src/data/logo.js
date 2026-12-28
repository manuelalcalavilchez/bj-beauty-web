import { BRAND_MARKS, DEFAULT_MARK, faviconSvg } from './brandMarks.js';

// El campo logo admite tanto los emblemas ya guardados como un par de archivos.
const uploadedImage = /^data:image\/(?:webp|png|jpeg);base64,[A-Za-z0-9+/]+=*$/;
const currentMark = value => ['bloom', 'lotus', 'flower2', 'leaf'].includes(value) ? DEFAULT_MARK : value;

export function readLogo(value = '') {
  const fallback = { mark: DEFAULT_MARK, full: '' };
  if (!value || typeof value !== 'string' || value === '/assets/logo.jpg') return fallback;
  if (!value.startsWith('{')) return { mark: currentMark(value), full: '' };
  try {
    const { mark, full } = JSON.parse(value);
    return {
      mark: typeof mark === 'string' && mark ? currentMark(mark) : fallback.mark,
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
  if (uploadedImage.test(mark)) return mark;
  if (mark !== DEFAULT_MARK && Object.hasOwn(BRAND_MARKS, mark)) {
    return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(faviconSvg(mark));
  }
  return '/favicon.svg';
}
