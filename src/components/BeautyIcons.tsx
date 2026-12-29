import React from 'react';
import { HeartIcon, DiamondIcon, SparkleIcon, CrownSimpleIcon } from '@phosphor-icons/react';
export { WhatsappLogoIcon as IconWhatsApp } from '@phosphor-icons/react';
import { BRAND_MARKS, DEFAULT_MARK } from '../data/brandMarks';

export interface IconProps {
  className?: string;
}

const brandIcon = (paths: string[]) => ({ className }: IconProps) => (
  <svg viewBox="0 0 100 100" className={className} aria-hidden="true" fill="currentColor" fillRule="evenodd">
    {paths.map(path => <path key={path} d={path} />)}
  </svg>
);

export const LOGO_ICON_OPTIONS = [
  ...Object.entries(BRAND_MARKS).map(([id, { label }]) => ({ id, label })),
  { id: 'nail_polish', label: 'Esmalte' },
  { id: 'diamond', label: 'Diamante' },
  { id: 'heart', label: 'Corazón' },
  { id: 'sparkles', label: 'Destellos' },
] as const;

const ICON_COMPONENTS: Record<string, React.ComponentType<IconProps>> = {
  ...Object.fromEntries(Object.entries(BRAND_MARKS).map(([key, { paths }]) => [key, brandIcon(paths)])),
  crown: CrownSimpleIcon,
  tiara: CrownSimpleIcon,
  nail_polish: brandIcon(BRAND_MARKS.lacquer.paths),
  diamond: DiamondIcon,
  heart: HeartIcon,
  sparkles: SparkleIcon,
};

export const isCustomIconImage = (iconKey?: string): boolean => {
  const v = String(iconKey || '').trim();
  return v.startsWith('data:image/') || v.startsWith('http://') || v.startsWith('https://');
};

export const renderBeautyIcon = (
  iconKey?: string,
  className = 'w-11 h-11',
): React.ReactNode => {
  const key = String(iconKey || '').trim();
  if (isCustomIconImage(key)) {
    return (
      <img
        src={key}
        alt=""
        referrerPolicy="no-referrer"
        className={`${className} object-contain`}
      />
    );
  }
  const resolvedKey = Object.hasOwn(ICON_COMPONENTS, key) ? key : DEFAULT_MARK;
  const IconComp = ICON_COMPONENTS[resolvedKey];
  return <IconComp className={className} />;
};
