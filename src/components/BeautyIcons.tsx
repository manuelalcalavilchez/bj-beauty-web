import React from 'react';
import { Eye, Hand, Footprints, Paintbrush, Droplets, Flower2, WandSparkles, Scissors, Gem, Brush, CircleDot, Star, Leaf, Sun, Palette } from 'lucide-react';

export interface IconProps {
  className?: string;
}

// Trazos de la colección Bettynails. Se conservan las claves de los servicios guardados.
export const IconBloom = ({ className }: IconProps) => (
  <svg viewBox="0 0 48 48" className={className} aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8">
    {Array.from({ length: 8 }, (_, i) =>
      <path key={i} transform={`rotate(${i * 45} 24 24)`} d="M24 24C10 8 24-4 28 7Q31 15 24 24Z" />
    )}
  </svg>
);

const strokeIcon = (paths: React.ReactNode) => ({ className }: IconProps) => (
  <svg className={className} viewBox="0 0 48 48" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {paths}
  </svg>
);

const IconBrows = strokeIcon(<>
  <path d="M4 17C17 5 31 6 44 14C29 10 20 12 10 18Q6 21 4 17Z" fill="currentColor" stroke="none"/>
  <path d="M7 25Q24 39 41 22M10 28L7 31M15 30L13 34M21 31L20 36M27 31L28 36M33 29L36 33M38 26L42 29"/>
</>);
const IconBrowsArch = strokeIcon(<>
  <path d="M4 24Q22 4 44 21C30 17 20 19 9 27Q4 30 4 24Z M12 35Q25 23 37 28M15 14L18 10M24 11L25 6"/>
</>);
const IconManicure = strokeIcon(<>
  <g transform="rotate(32 24 24)">
    <path d="M15 40V20C15 9 20 5 24 5S33 9 33 20V40M15 31Q24 36 33 31"/>
    <path d="M17 20C17 10 21 5 24 5S31 10 31 20C31 29 17 29 17 20ZM18 15Q24 10 30 15"/>
  </g>
  <path d="M10 8V16M6 12H14M37 29V39M32 34H42"/>
</>);
const IconNailPolish = strokeIcon(<>
  <path d="M19 18V5H29V18M16 19H32L36 26V38Q36 42 32 42H16Q12 42 12 38V26ZM12 27H36M17 31V37M23 9V14"/>
  <path d="M38 7V15M34 11H42"/>
</>);
const IconPedicure = strokeIcon(<>
  <path d="M16 16C8 21 18 29 16 34C13 42 23 46 28 40C32 35 28 31 31 25C35 17 30 14 25 14Q20 14 16 16Z"/>
  <ellipse cx="14" cy="10" rx="3.7" ry="4.6" transform="rotate(-20 14 10)"/>
  <circle cx="23" cy="7" r="2.4"/><circle cx="30" cy="8" r="2"/><circle cx="36" cy="12" r="1.7"/><circle cx="38" cy="18" r="1.3"/>
  <path d="M18 20Q21 23 21 27"/>
</>);
const IconSpaFoot = strokeIcon(<>
  <path d="M12 12L15 25Q15 29 21 29H37C41 29 42 25 36 24L28 22Q22 20 21 8M4 33Q9 30 14 33T24 33T34 33T44 33M9 39Q14 36 19 39T29 39T39 39"/>
  <circle cx="34" cy="13" r="3"/><circle cx="40" cy="7" r="1.5"/>
</>);
const IconLotus = strokeIcon(<path d="M24 39C9 39 5 28 4 20Q18 19 24 39Q30 19 44 20C43 28 39 39 24 39ZM16 23Q15 15 24 5Q33 15 32 23M24 17V35"/>);
const IconDiamond = strokeIcon(<path d="M24 3L40 24L24 45L8 24ZM24 3L30 24L24 45L18 24ZM8 24H40"/>);
const IconHeartOutline = strokeIcon(<path d="M24 41C19 35 5 28 5 17C5 5 20 5 24 18C28 5 43 5 43 17C43 28 29 35 24 41ZM10 18Q10 14 14 13"/>);
const IconSparkles = strokeIcon(<path d="M20 6Q21 24 36 25Q21 26 20 43Q19 26 4 25Q19 24 20 6ZM36 4V16M30 10H42M37 34V42M33 38H41"/>);
const IconCrown = strokeIcon(<path d="M9 33L5 14L16 23L24 8L32 23L43 14L39 33ZM10 38H38M24 22V27"/>);
const IconTiara = strokeIcon(<path d="M5 31L7 19L16 24L24 10L32 24L41 19L43 31Q24 27 5 31ZM9 36Q24 33 39 36M24 20L26 23L24 26L22 23Z"/>);

export const IconWhatsApp: React.FC<IconProps> = ({ className = '' }) => (
  <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
    <path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2zm5.2 14.1c-.2.6-1.3 1.2-1.8 1.2-.5.1-1 .2-3.3-.7-2.8-1.2-4.6-4-4.7-4.2-.1-.2-1.1-1.5-1.1-2.8s.7-2 1-2.3c.2-.3.5-.3.7-.3h.5c.2 0 .4 0 .6.5l.9 2.1c.1.2.1.4 0 .6l-.4.6c-.1.2-.3.3-.1.6.2.3.8 1.3 1.7 2.1 1.1 1 2 1.3 2.3 1.4.3.1.4.1.6-.1l.8-1c.2-.3.4-.2.6-.1l2 1c.3.1.5.2.5.3.1.2.1.7-.1 1.4z" />
  </svg>
);

export const LOGO_ICON_OPTIONS = [
  { id: 'bloom', label: 'Flor Bettynails' },
  { id: 'nail_polish', label: 'Esmalte' },
  { id: 'lotus', label: 'Flor de Loto' },
  { id: 'diamond', label: 'Diamante' },
  { id: 'heart', label: 'Corazón' },
  { id: 'sparkles', label: 'Destellos' },
] as const;

export const SERVICE_ICON_OPTIONS = [
  { id: 'brows', label: 'Cejas' },
  { id: 'brows_arch', label: 'Diseño de cejas' },
  { id: 'eye', label: 'Pestañas' },
  { id: 'manicure', label: 'Manicura' },
  { id: 'nail_polish', label: 'Esmaltado' },
  { id: 'hand', label: 'Tratamiento de manos' },
  { id: 'pedicure', label: 'Pedicura' },
  { id: 'spa_foot', label: 'Spa de pies' },
  { id: 'paintbrush', label: 'Nail art' },
  { id: 'circle_dot', label: 'Gel / Semipermanente' },
  { id: 'palette', label: 'Diseño personalizado' },
  { id: 'wand_sparkles', label: 'Laminado / Belleza' },
  { id: 'scissors', label: 'Depilación / Perfilado' },
  { id: 'brush', label: 'Maquillaje' },
  { id: 'droplets', label: 'Hidratación' },
  { id: 'flower2', label: 'Spa / Bienestar' },
  { id: 'leaf', label: 'Cuidado natural' },
  { id: 'gem', label: 'Servicio premium' },
  { id: 'diamond', label: 'Diamante' },
  { id: 'heart', label: 'Corazón' },
  { id: 'crown', label: 'Corona' },
  { id: 'star', label: 'Favorito' },
  { id: 'sun', label: 'Luminosidad' },
  { id: 'sparkles', label: 'Brillo / Arte' },
] as const;

const ICON_COMPONENTS: Record<string, React.ComponentType<IconProps>> = {
  bloom: IconBloom,
  crown: IconCrown,
  tiara: IconTiara,
  brows: IconBrows,
  brows_arch: IconBrowsArch,
  manicure: IconManicure,
  nail_polish: IconNailPolish,
  pedicure: IconPedicure,
  spa_foot: IconSpaFoot,
  lotus: IconLotus,
  diamond: IconDiamond,
  heart: IconHeartOutline,
  sparkles: IconSparkles,
  eye: Eye,
  hand: Hand,
  footprints: Footprints,
  paintbrush: Paintbrush,
  circle_dot: CircleDot,
  palette: Palette,
  wand_sparkles: WandSparkles,
  scissors: Scissors,
  brush: Brush,
  droplets: Droplets,
  flower2: Flower2,
  leaf: Leaf,
  gem: Gem,
  star: Star,
  sun: Sun,
};

export const isCustomIconImage = (iconKey?: string): boolean => {
  const v = String(iconKey || '').trim();
  return v.startsWith('data:image/') || v.startsWith('http://') || v.startsWith('https://');
};

export const defaultIconForCategory = (category?: string): string => {
  if (category === 'manicura') return 'manicure';
  if (category === 'pedicura') return 'pedicure';
  if (category === 'cejas') return 'brows';
  return 'sparkles';
};

export const renderBeautyIcon = (
  iconKey?: string,
  className = 'w-11 h-11',
  fallbackCategory?: string
): React.ReactNode => {
  const key = String(iconKey || '').trim();
  if (isCustomIconImage(key)) {
    return (
      <img
        src={key}
        alt=""
        referrerPolicy="no-referrer"
        className={`${className} object-cover rounded-full`}
      />
    );
  }
  const resolvedKey = Object.hasOwn(ICON_COMPONENTS, key) ? key : defaultIconForCategory(fallbackCategory);
  const IconComp = ICON_COMPONENTS[resolvedKey] || IconSparkles;
  return <IconComp className={className} />;
};
