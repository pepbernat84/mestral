/**
 * src/components/common/ModalHeader.tsx
 *
 * Capçalera de finestra única: icona opcional en un requadre blau clar, títol,
 * subtítol, accions i el botó de tancar (40 px). Abans cada finestra tenia la
 * seva: amb el logotip, amb icona de color, grisa, sense icona… i botons de
 * tancar de 24 a 36 px (revisió visual, desembre de 2026).
 */

import React from 'react';
import { X } from '../icons/Icons';

interface ModalHeaderProps {
  icon?: React.ComponentType<{ className?: string; size?: number }>;
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  onClose?: () => void;
  /** El botó de tancar desactivat (p. ex. mentre es desa). */
  closeDisabled?: boolean;
  /** Botons addicionals a la dreta, abans del de tancar. */
  actions?: React.ReactNode;
  titleId?: string;
  /** Per a les finestres on la capçalera no és la primera línia (p. ex. impressió). */
  className?: string;
}

export const ModalHeader: React.FC<ModalHeaderProps> = ({ icon: Icon, title, subtitle, onClose, closeDisabled, actions, titleId, className = '' }) => (
  <div className={`flex items-start justify-between gap-3 px-5 sm:px-6 py-4 border-b border-slate-200 bg-white shrink-0 ${className}`}>
    <div className="flex items-center gap-3 min-w-0">
      {Icon && (
        <span className="flex items-center justify-center w-10 h-10 rounded-xl bg-sky-50 text-sky-700 shrink-0" aria-hidden="true">
          <Icon className="w-5 h-5" />
        </span>
      )}
      <div className="min-w-0">
        <h2 id={titleId} className="text-lg font-semibold text-slate-900 leading-tight">{title}</h2>
        {subtitle && <p className="mt-0.5 text-sm text-slate-600">{subtitle}</p>}
      </div>
    </div>
    <div className="flex items-center gap-1 shrink-0">
      {actions}
      {onClose && (
        <button type="button" onClick={onClose} disabled={closeDisabled} aria-label="Tancar" title="Tancar (Esc)" className="icon-btn !w-10 !h-10">
          <X className="w-5 h-5" />
        </button>
      )}
    </div>
  </div>
);
