/**
 * src/components/grading/AreaFilter.tsx
 *
 * Filtre d'àrees de la graella amb selecció múltiple: «Totes», una àrea, o
 * diverses (p. ex. Català + Matemàtiques per veure un projecte compartit amb la
 * nota de cada àrea i la de totes dues).
 */

import React, { useEffect, useRef, useState } from 'react';
import { Group, getSelectableSubjects } from '../../types/models';
import { Check } from '../icons/Icons';

interface AreaFilterProps {
  group: Group;
  /** Buit = totes les àrees. */
  value: string[];
  onChange: (areas: string[]) => void;
  /** Obre l'editor de matèries de la classe. */
  onManage?: () => void;
}

export const AreaFilter: React.FC<AreaFilterProps> = ({ group, value, onChange, onManage }) => {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const subjects = getSelectableSubjects(group, value);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('pointerdown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const labelOf = (code: string) => subjects.find(s => s.code === code)?.shortLabel ?? code;
  const summary =
    value.length === 0 ? 'Totes les àrees'
    : value.length <= 2 ? value.map(labelOf).join(' + ')
    : `${value.length} àrees`;

  const toggle = (code: string) => {
    const next = value.includes(code) ? value.filter(c => c !== code) : [...value, code];
    // Ordre estable: el de les àrees del grup
    onChange(subjects.map(s => s.code).filter(c => next.includes(c)));
  };

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen(o => !o)}
        aria-haspopup="listbox"
        aria-expanded={open}
        className="text-xs font-bold bg-slate-100 hover:bg-slate-200/70 text-slate-800 rounded-xl px-3 py-1.5 border border-slate-200 outline-none cursor-pointer shadow-2xs max-w-[220px] truncate"
        title="Tria una o més àrees"
      >
        {summary} <span className="text-slate-400">▾</span>
      </button>

      {open && (
        <div
          role="listbox"
          aria-multiselectable="true"
          className="absolute z-50 mt-1.5 w-60 max-h-80 overflow-y-auto bg-white rounded-2xl border border-slate-200 shadow-xl p-1.5"
        >
          <button
            type="button"
            role="option"
            aria-selected={value.length === 0}
            onClick={() => { onChange([]); setOpen(false); }}
            className="w-full flex items-center gap-2 px-2.5 py-2 rounded-xl text-xs font-bold text-slate-800 hover:bg-slate-50 text-left"
          >
            <span className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 ${value.length === 0 ? 'bg-sky-600 border-sky-600 text-white' : 'border-slate-300'}`}>
              {value.length === 0 && <Check size={11} />}
            </span>
            Totes les àrees
          </button>
          <div className="my-1 border-t border-slate-100" />
          {subjects.map(s => {
            const on = value.includes(s.code);
            return (
              <button
                key={s.code}
                type="button"
                role="option"
                aria-selected={on}
                onClick={() => toggle(s.code)}
                className="w-full flex items-center gap-2 px-2.5 py-2 rounded-xl text-xs font-semibold text-slate-700 hover:bg-slate-50 text-left"
              >
                <span className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 ${on ? 'bg-sky-600 border-sky-600 text-white' : 'border-slate-300'}`}>
                  {on && <Check size={11} />}
                </span>
                <span className="truncate">{s.label}</span>
              </button>
            );
          })}
          <p className="px-2.5 pt-1.5 pb-1 text-[11px] text-slate-500 leading-snug">
            Amb dues o més àrees, la graella mostra la nota de cada àrea i la mitjana de totes.
          </p>
          {onManage && (
            <>
              <div className="my-1 border-t border-slate-100" />
              <button
                type="button"
                onClick={() => { setOpen(false); onManage(); }}
                className="w-full px-2.5 py-2 rounded-xl text-xs font-bold text-sky-700 hover:bg-sky-50 text-left"
              >
                Gestionar matèries (canviar noms, afegir, amagar)…
              </button>
            </>
          )}
        </div>
      )}
    </div>
  );
};
