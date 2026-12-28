import React from 'react';
import { renderBeautyIcon } from './BeautyIcons';
import { readLogo } from '../data/logo';

export function BettyLogo({ logoIcon, variant = 'compact' }: { logoIcon?: string; variant?: 'compact' | 'full' }) {
  const { mark, full } = readLogo(logoIcon);
  if (full) {
    return <img src={full} className={`brand-logo brand-logo-${variant}`} alt="Bettynails" />;
  }
  return (
    <span className={`wordmark wordmark-${variant}`}>
      {renderBeautyIcon(mark, 'brand-mark')}
      <span>Betty<i>nails</i></span>
    </span>
  );
}
