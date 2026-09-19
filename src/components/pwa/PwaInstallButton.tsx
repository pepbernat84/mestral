/**
 * src/components/pwa/PwaInstallButton.tsx
 * Reusable Install PWA Button with responsive variants for Navbar, Sidebar, and Modals.
 */

import React from 'react';
import { Smartphone, Download } from '../icons/Icons';

interface PwaInstallButtonProps {
  onClick: () => void;
  variant?: 'navbar' | 'sidebar' | 'banner' | 'settings';
  isCollapsed?: boolean;
  className?: string;
}

export const PwaInstallButton: React.FC<PwaInstallButtonProps> = ({
  onClick,
  variant = 'navbar',
  isCollapsed = false,
  className = '',
}) => {
  if (variant === 'navbar') {
    return (
      <button
        type="button"
        onClick={onClick}
        className={`flex items-center space-x-1.5 px-3 py-1.5 text-xs font-bold text-sky-800 bg-sky-50 hover:bg-sky-100 border border-sky-200 rounded-xl shadow-2xs transition cursor-pointer active:scale-95 ${className}`}
        title="Instal·lar Mestral al telèfon o ordinador"
      >
        <Smartphone className="w-3.5 h-3.5 text-sky-600" />
        <span className="hidden sm:inline">Instal·lar App</span>
        <span className="sm:hidden">App</span>
      </button>
    );
  }

  if (variant === 'sidebar') {
    if (isCollapsed) {
      return (
        <button
          type="button"
          onClick={onClick}
          className={`p-2 text-sky-300 hover:text-white hover:bg-slate-800 rounded-xl transition cursor-pointer ${className}`}
          title="Instal·lar Mestral com a App"
        >
          <Smartphone size={16} />
        </button>
      );
    }

    return (
      <button
        type="button"
        onClick={onClick}
        className={`w-full flex items-center space-x-2 px-3 py-2 text-xs font-semibold text-sky-200 bg-slate-800/80 hover:bg-slate-800 border border-slate-700/60 rounded-xl transition cursor-pointer ${className}`}
        title="Instal·lar Mestral al telèfon o ordinador"
      >
        <Smartphone size={15} className="text-sky-300 shrink-0" />
        <span className="truncate">Instal·lar Mestral</span>
      </button>
    );
  }

  if (variant === 'settings') {
    return (
      <button
        type="button"
        onClick={onClick}
        className={`w-full sm:w-auto flex items-center justify-center space-x-2 px-4 py-2.5 text-xs font-bold text-sky-800 bg-sky-50 hover:bg-sky-100 border border-sky-200 rounded-xl transition cursor-pointer shadow-2xs ${className}`}
      >
        <Smartphone className="w-4 h-4 text-sky-600" />
        <span>Instal·lar Mestral al dispositiu</span>
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex items-center space-x-2 px-4 py-2 text-xs font-bold text-white bg-sky-700 hover:bg-sky-800 rounded-xl transition shadow-xs cursor-pointer ${className}`}
    >
      <Download size={15} />
      <span>Instal·lar App</span>
    </button>
  );
};
