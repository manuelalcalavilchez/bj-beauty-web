// Contornos compartidos por el emblema, el sello y el icono de la pestaña.
// Cada ruta se dibuja por separado para que los cruces de trazos queden llenos.
export const BRAND_MARKS = {
  monogram: {
    label: 'Monograma BN',
    paths: [
      'M4 6H32C48 6 57 12 57 22C57 31 50 36 41 38C55 39 63 45 63 56C63 69 51 76 33 76H4V74L12 73V9L4 8ZM23 9V37H29C40 37 46 32 46 22C46 13 40 9 31 9ZM23 40V73H32C45 73 51 67 51 56C51 46 44 40 32 40Z',
      'M34 32H52L86 78V46Q86 35 77 34V32H98V34Q89 35 89 46V96H86L46 42V81Q46 92 56 93V95H34V93Q43 92 43 81V39Q40 35 34 34Z'
    ],
  },
  french: {
    label: 'Francesa',
    paths: [
      'M71 11 C81 17 79 43 66 64 L56 80 C48 92 34 94 23 87 C12 80 8 67 16 54 L25 39 C38 18 61 4 71 11Z M30 40 L20 57 C13 67 16 77 26 83 C35 89 46 87 52 77 L63 60 C75 32 50 16 30 40Z M50 22 C56 16 66 13 69 17 C71 18 69 19 68 20 C62 18 56 21 52 24 C50 26 47 24 50 22Z',
      'M81 60C82 72 86 76 98 77C86 78 82 82 81 94C80 82 76 78 64 77C76 76 80 72 81 60Z',
      'M18 7C19 15 21 17 29 18C21 19 19 21 18 29C17 21 15 19 7 18C15 17 17 15 18 7Z'
    ],
  },
  lacquer: {
    label: 'Pincelada',
    paths: [
      'M56 35L77 4Q79 1 82 3L97 14Q100 16 97 19L72 47Z',
      'M59 43L64 47L54 61L49 57Z',
      'M46 57L56 65Q52 78 36 78C28 78 23 74 21 68Q30 73 38 65Z',
      'M6 57C0 67 5 84 20 91C33 97 52 94 65 88C76 83 84 81 95 86C84 73 71 74 55 79C29 88 12 82 6 57Z'
    ],
  },
};

export const DEFAULT_MARK = 'monogram';

export function faviconSvg(id) {
  const { paths } = BRAND_MARKS[id];
  const lines = paths.map(d => `<path d="${d}"/>`).join('');
  const [ink, paper] = id === 'monogram' ? ['#f9e3be', '#311b18'] : ['#fffaf6', '#681831'];
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-12 -12 124 124"><rect x="-12" y="-12" width="124" height="124" rx="26" fill="${paper}"/><g fill="${ink}" fill-rule="evenodd">${lines}</g></svg>`;
}
