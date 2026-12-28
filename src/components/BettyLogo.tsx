import React from 'react';
import { renderBeautyIcon } from './BeautyIcons';
import { readLogo } from '../data/logo';
import { BRAND_MARKS } from '../data/brandMarks';

export function BettyLogo({ logoIcon, variant = 'compact' }: { logoIcon?: string; variant?: 'compact' | 'full' }) {
  const { mark, full } = readLogo(logoIcon);
  if (full) {
    return <img src={full} className={`brand-logo brand-logo-${variant}`} alt="Bettynails" />;
  }
  return (
    <span className={`wordmark wordmark-${variant}`} data-mark={Object.hasOwn(BRAND_MARKS, mark) ? mark : undefined}>
      {renderBeautyIcon(mark, 'brand-mark')}
      <span>Betty<i>nails</i></span>
    </span>
  );
}
