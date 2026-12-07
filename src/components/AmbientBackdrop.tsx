import React from 'react';
import { ActiveTab } from '../types';

interface AmbientBackdropProps {
  activeTab: ActiveTab;
}

const AURA_CLASS_BY_TAB: Record<ActiveTab, string> = {
  home: 'aura-home',
  search: 'aura-search',
  drugs: 'aura-drugs',
  guidelines: 'aura-guidelines',
  manage: 'aura-manage',
};

/**
 * Zero-Blur Workspace-Aware Ambient Surface.
 * Uses pure layered CSS radial-gradients (no Gaussian blur filters or SVG grain)
 * for smooth 60–120fps scrolling on mobile and desktop.
 */
export const AmbientBackdrop: React.FC<AmbientBackdropProps> = ({ activeTab }) => {
  const auraClass = AURA_CLASS_BY_TAB[activeTab] || AURA_CLASS_BY_TAB.home;

  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none fixed inset-0 z-0 print:hidden select-none ${auraClass}`}
    />
  );
};
