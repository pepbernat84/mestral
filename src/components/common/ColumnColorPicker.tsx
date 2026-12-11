/**
 * src/components/common/ColumnColorPicker.tsx
 *
 * Selector del color d'una columna de la graella (activitat o mitjana).
 * Colors a services/activities/column-colors.ts.
 */

import React from 'react';
import { Check } from '../icons/Icons';
import { pickableColumnColors } from '../../services/activities/column-colors';

interface ColumnColorPickerProps {
  value?: string;
  onChange: (key: string | undefined) => void;
  /** Text de l'opció sense color (p. ex. «Cap» o «Per defecte»). */
  noneLabel: string;
  label?: string;
}

export const ColumnColorPicker: React.FC<ColumnColorPickerProps> = ({ value, onChange, noneLabel, label = 'Color de la columna' }) => (
  <div>
    <span className="block font-bold text-slate-700 mb-1.5 text-xs">{label}</span>
    <div className="flex flex-wrap items-center gap-1.5" role="radiogroup" aria-label={label}>
      <button
        type="button"
        role="radio"
        aria-checked={!value}
        onClick={() => onChange(undefined)}
        className={`h-7 px-2.5 rounded-full border text-[11px] font-semibold transition cursor-pointer ${
          !value ? 'border-sky-600 ring-2 ring-sky-500/30 bg-white text-slate-800' : 'border-slate-300 bg-white text-slate-500 hover:border-slate-400'
        }`}
      >
        {noneLabel}
      </button>
      {pickableColumnColors(value).map(c => (
        <button
          key={c.key}
          type="button"
          role="radio"
          aria-checked={value === c.key}
          aria-label={c.label}
          title={c.label}
          onClick={() => onChange(c.key)}
          className={`w-7 h-7 rounded-full ${c.swatch} flex items-center justify-center transition cursor-pointer ${
            value === c.key ? 'ring-2 ring-offset-2 ring-slate-700' : 'hover:scale-110'
          }`}
        >
          {value === c.key && <Check size={14} className="text-white drop-shadow" />}
        </button>
      ))}
    </div>
  </div>
);
