import React from 'react';

/** The letter P as a road with its marking (the same drawing: index.html, public/icon.svg). The marking takes the colour of the ground. */
export const Logo: React.FC<{ size: number; ground?: string }> = ({ size, ground = 'var(--color-nav)' }) => (
  <svg width={size * 37 / 44} height={size} viewBox="15 10 37 44" fill="none" aria-hidden="true">
    <path d="M21 54V16h14.6a10.4 10.4 0 0 1 0 20.8H21" stroke="currentColor" strokeWidth="12" strokeLinejoin="round" />
    <path d="M21 54V16h14.6a10.4 10.4 0 0 1 0 20.8H29" stroke={ground} strokeWidth="2.1" strokeDasharray="5.6 3.8" />
  </svg>
);
