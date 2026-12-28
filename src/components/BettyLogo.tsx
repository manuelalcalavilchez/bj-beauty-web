import React from 'react';
import { renderBeautyIcon } from './BeautyIcons';

export function BettyLogo({ logoIcon, variant = 'compact' }: { logoIcon?: string; variant?: 'compact' | 'full' }) {
  const logo = !logoIcon || logoIcon === '/assets/logo.jpg' ? 'bloom' : logoIcon;
  return (
    <span className={`wordmark wordmark-${variant}`}>
      {renderBeautyIcon(logo, 'brand-mark')}
      <span>Betty<i>nails</i></span>
    </span>
  );
}
