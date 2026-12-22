/**
 * src/components/grading/ViewModeMenu.tsx
 *
 * Desplegable «Vista» de la graella (Graella, Fitxa, Plànol, Diari,
 * Assistència, Per àrea). Abans eren sis botons en fila que, amb pantalles
 * mitjanes, sortien de la barra; ara és un sol botó amb la vista actual.
 */

import React, { useEffect, useRef, useState } from 'react';
import { Grid, Users, Armchair, FileText, Calendar, BarChart2, Check, ChevronDown, CheckSquare, Clock } from '../icons/Icons';

export type GridViewMode = 'GRID' | 'CARDS' | 'SEATING' | 'OBSERVATIONS' | 'ATTENDANCE' | 'SUBJECTS' | 'ACTIVITY' | 'PLANNER';

const VIEWS: { mode: GridViewMode; label: string; hint: string; Icon: React.FC<any> }[] = [
  { mode: 'GRID', label: 'Graella', hint: 'Totes les notes de la classe', Icon: Grid },
  { mode: 'CARDS', label: 'Fitxa alumne', hint: "Un alumne cada vegada, ideal al mòbil", Icon: Users },
  { mode: 'ACTIVITY', label: 'Per activitat', hint: 'Una activitat per a tota la classe, ideal al mòbil', Icon: CheckSquare },
  { mode: 'SEATING', label: "Plànol d'aula", hint: 'Distribució de les taules', Icon: Armchair },
  { mode: 'OBSERVATIONS', label: "Diari d'aula", hint: 'Observacions del dia a dia', Icon: FileText },
  { mode: 'ATTENDANCE', label: 'Assistència', hint: 'Passar llista', Icon: Calendar },
  { mode: 'PLANNER', label: 'Horari i programació', hint: 'Què es fa a cada sessió de la setmana', Icon: Clock },
  { mode: 'SUBJECTS', label: 'Per àrea', hint: 'Nota final per àrea (la del GestIB)', Icon: BarChart2 },
];

interface ViewModeMenuProps {
  value: GridViewMode;
  onChange: (mode: GridViewMode) => void;
}

export const ViewModeMenu: React.FC<ViewModeMenuProps> = ({ value, onChange }) => {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const current = VIEWS.find(v => v.mode === value) ?? VIEWS[0];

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

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen(o => !o)}
        aria-haspopup="menu"
        aria-expanded={open}
        title="Canviar de vista (Alt+M)"
        className="flex items-center gap-1.5 whitespace-nowrap text-xs font-bold bg-white hover:bg-slate-50 text-sky-950 rounded-xl pl-2.5 pr-2 py-1.5 border border-slate-300 shadow-2xs cursor-pointer touch-manipulation"
      >
        <span className="text-slate-500 font-semibold">Vista:</span>
        <current.Icon className="w-3.5 h-3.5 text-sky-700" />
        <span>{current.label}</span>
        <ChevronDown className={`w-3.5 h-3.5 text-slate-500 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>

      {open && (
        <div role="menu" className="max-sm:fixed max-sm:inset-x-4 max-sm:w-auto absolute right-0 z-50 mt-1.5 w-72 bg-white rounded-2xl border border-slate-200 shadow-xl p-1.5">
          {VIEWS.map(({ mode, label, hint, Icon }) => {
            const on = mode === value;
            return (
              <button
                key={mode}
                type="button"
                role="menuitemradio"
                aria-checked={on}
                onClick={() => { onChange(mode); setOpen(false); }}
                className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-left transition cursor-pointer ${on ? 'bg-sky-50' : 'hover:bg-slate-50'}`}
              >
                <Icon className={`w-4 h-4 shrink-0 ${on ? 'text-sky-700' : 'text-slate-500'}`} />
                <span className="min-w-0 flex-1">
                  <span className={`block text-xs font-bold ${on ? 'text-sky-950' : 'text-slate-800'}`}>{label}</span>
                  <span className="block text-xs text-slate-500 truncate">{hint}</span>
                </span>
                {on && <Check size={14} className="text-sky-700 shrink-0" />}
              </button>
            );
          })}
          <p className="px-2.5 pt-1 pb-0.5 text-xs text-slate-500">Drecera: Alt+M</p>
        </div>
      )}
    </div>
  );
};
