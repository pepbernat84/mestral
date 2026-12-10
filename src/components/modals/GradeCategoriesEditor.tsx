/**
 * src/components/modals/GradeCategoriesEditor.tsx
 *
 * «Nota final per categories» a Ajustos de la Classe: les categories amb el seu
 * percentatge (exàmens 60 %, treballs 30 %…) i a quina va cada activitat.
 * El càlcul és a services/calculations/grade-categories.ts.
 */

import React from 'react';
import { Activity } from '../../types/models';
import { GradeCategory, percentTotal } from '../../services/calculations/grade-categories';
import { Plus, Trash2 } from '../icons/Icons';

interface GradeCategoriesEditorProps {
  categories: GradeCategory[];
  onChange: (next: GradeCategory[]) => void;
  /** Activitats de la classe (sense les esborrades ni l'assistència). */
  activities: Activity[];
  /** Categoria de cada activitat (id d'activitat → id de categoria, '' = cap). */
  assignment: Record<string, string>;
  onAssign: (activityId: string, categoryId: string) => void;
  newId: () => string;
}

const PRESET: Omit<GradeCategory, 'id'>[] = [
  { name: 'Exàmens', percent: 60 },
  { name: 'Treballs', percent: 30 },
  { name: 'Actitud', percent: 10 },
];

const TERM_LABEL: Record<string, string> = { T1: '1r trim.', T2: '2n trim.', T3: '3r trim.' };

export const GradeCategoriesEditor: React.FC<GradeCategoriesEditorProps> = ({ categories, onChange, activities, assignment, onAssign, newId }) => {
  const total = percentTotal(categories);
  const valid = new Set(categories.map(c => c.id));
  /** Pes 0 (p. ex. una columna calculada auxiliar): no compta mai, no cal categoria. */
  const counts = (a: Activity) => (a.weight ?? 1) > 0;
  const unassigned = activities.filter(a => counts(a) && !valid.has(assignment[a.id] ?? '')).length;

  const update = (index: number, patch: Partial<GradeCategory>) =>
    onChange(categories.map((c, i) => (i === index ? { ...c, ...patch } : c)));

  if (categories.length === 0) {
    return (
      <div className="space-y-3">
        <p className="text-[12px] text-slate-600 leading-relaxed">
          Ara la nota final és la mitjana de totes les activitats segons el pes de cadascuna. Si la vostra programació
          diu, per exemple, <strong>exàmens 60 %, treballs 30 % i actitud 10 %</strong>, podeu fer que Mestral ho calculi així.
        </p>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => onChange(PRESET.map(p => ({ ...p, id: newId() })))}
            className="px-3 py-2 text-xs font-bold text-white bg-sky-600 hover:bg-sky-700 rounded-lg cursor-pointer"
          >
            Exàmens 60 % · Treballs 30 % · Actitud 10 %
          </button>
          <button
            type="button"
            onClick={() => onChange([{ id: newId(), name: '', percent: 100 }])}
            className="px-3 py-2 text-xs font-bold text-slate-700 bg-white hover:bg-slate-50 border border-slate-200 rounded-lg cursor-pointer"
          >
            Les meves categories
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4" data-testid="grade-categories">
      <div className="space-y-2">
        {categories.map((c, i) => (
          <div key={c.id} className="flex items-center gap-2">
            <input
              type="text"
              value={c.name}
              onChange={e => update(i, { name: e.target.value })}
              placeholder="Nom (p. ex. Exàmens)"
              aria-label={`Nom de la categoria ${i + 1}`}
              className="flex-1 min-w-0 px-3 py-2 border border-slate-200 rounded-lg text-sm focus:ring-2 focus:ring-sky-500/20 focus:border-sky-500 outline-none"
            />
            <div className="flex items-center gap-1 shrink-0">
              <input
                type="number"
                min="0"
                max="100"
                step="any"
                value={Number.isFinite(c.percent) ? c.percent : ''}
                onChange={e => update(i, { percent: e.target.value === '' ? 0 : parseFloat(e.target.value) || 0 })}
                aria-label={`Percentatge de ${c.name || `la categoria ${i + 1}`}`}
                className="w-20 px-2 py-2 border border-slate-200 rounded-lg text-sm font-bold text-right focus:ring-2 focus:ring-sky-500/20 focus:border-sky-500 outline-none"
              />
              <span className="text-sm font-bold text-slate-600">%</span>
            </div>
            <button
              type="button"
              onClick={() => onChange(categories.filter((_, j) => j !== i))}
              aria-label={`Treure la categoria ${c.name || i + 1}`}
              className="p-2 text-slate-500 hover:text-rose-600 hover:bg-rose-50 rounded-lg cursor-pointer shrink-0"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          </div>
        ))}
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <button
            type="button"
            onClick={() => onChange([...categories, { id: newId(), name: '', percent: Math.max(0, Math.round((100 - total) * 100) / 100) }])}
            className="flex items-center gap-1 text-xs font-bold text-sky-700 hover:text-sky-900 cursor-pointer"
          >
            <Plus size={14} /> Afegir una categoria
          </button>
          <span
            data-testid="grade-categories-total"
            className={`text-xs font-bold px-2 py-1 rounded-lg border ${total === 100 ? 'bg-emerald-50 text-emerald-800 border-emerald-200' : 'bg-amber-50 text-amber-800 border-amber-200'}`}
          >
            Total: {total.toLocaleString('ca-ES')} %{total === 100 ? ' ✓' : ' · ha de fer 100 %'}
          </span>
        </div>
      </div>

      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-bold text-slate-700">A quina categoria va cada activitat</span>
          {unassigned > 0 && (
            <span className="text-[11px] font-semibold text-amber-800 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded-lg">
              {unassigned === 1 ? '1 sense categoria: no compta' : `${unassigned} sense categoria: no compten`}
            </span>
          )}
        </div>
        {activities.length === 0 ? (
          <p className="text-[11px] text-slate-500">Encara no hi ha activitats. En crear-ne una, triareu la seva categoria.</p>
        ) : (
          <ul className="max-h-60 overflow-y-auto divide-y divide-slate-100 border border-slate-200 rounded-lg">
            {activities.map(a => {
              const current = valid.has(assignment[a.id] ?? '') ? assignment[a.id] : '';
              return (
                <li key={a.id} className="flex items-center gap-2 px-3 py-1.5">
                  <span className="flex-1 min-w-0 truncate text-[12px] text-slate-800" title={a.title}>
                    {a.title}
                    <span className="text-slate-500"> · {TERM_LABEL[a.term] ?? a.term}{a.evaluationType === 'CALCULATED' ? ' · calculada' : ''}{counts(a) ? '' : ' · pes 0, no compta'}</span>
                  </span>
                  <select
                    value={current}
                    onChange={e => onAssign(a.id, e.target.value)}
                    aria-label={`Categoria de ${a.title}`}
                    className={`text-[12px] px-2 py-1 border rounded-lg shrink-0 max-w-[45%] ${current || !counts(a) ? 'border-slate-200 text-slate-800' : 'border-amber-300 text-amber-800 bg-amber-50'}`}
                  >
                    <option value="">— Sense categoria —</option>
                    {categories.map(c => <option key={c.id} value={c.id}>{c.name || 'Sense nom'}</option>)}
                  </select>
                </li>
              );
            })}
          </ul>
        )}
        <p className="text-[11px] text-slate-500 leading-relaxed">
          Dins de cada categoria, cada activitat compta segons el seu pes. Si una categoria encara no té cap nota, el seu
          percentatge es reparteix entre les altres (i la graella ho diu). Les columnes calculades auxiliars (amb pes 0) no hi compten.
        </p>
      </div>

      <button
        type="button"
        onClick={() => onChange([])}
        className="text-[11px] font-semibold text-slate-500 hover:text-rose-600 cursor-pointer"
      >
        No fer servir categories (tornar a la mitjana de totes les activitats)
      </button>
    </div>
  );
};
