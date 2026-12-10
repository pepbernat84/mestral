/**
 * src/components/modals/GradeCategoriesEditor.tsx
 *
 * «Nota per categories» a Ajustos de la Classe: per a cada àrea, les categories
 * amb el seu percentatge (exàmens 60 %, treballs 30 %…) i a quina va cada
 * activitat d'aquella àrea. El càlcul és a services/calculations/grade-categories.ts.
 */

import React, { useState } from 'react';
import { Activity } from '../../types/models';
import { GradeCategory, percentTotal } from '../../services/calculations/grade-categories';
import { isInArea } from '../../services/calculations/activity-areas';
import { Plus, Trash2 } from '../icons/Icons';

export interface AreaOption { code: string; label: string }

interface GradeCategoriesEditorProps {
  /** Àrees que es poden configurar (les de la classe amb activitats o amb categories). */
  areas: AreaOption[];
  /** Totes les categories de la classe (de totes les àrees). */
  categories: GradeCategory[];
  onChange: (next: GradeCategory[]) => void;
  /** Activitats de la classe (sense les esborrades ni l'assistència). */
  activities: Activity[];
  /** Categoria de cada activitat a cada àrea (id d'activitat → àrea → id de categoria). */
  assignment: Record<string, Record<string, string>>;
  onAssign: (activityId: string, area: string, categoryId: string) => void;
  newId: () => string;
}

const PRESET: { name: string; percent: number }[] = [
  { name: 'Exàmens', percent: 60 },
  { name: 'Treballs', percent: 30 },
  { name: 'Actitud', percent: 10 },
];

const TERM_LABEL: Record<string, string> = { T1: '1r trim.', T2: '2n trim.', T3: '3r trim.' };

export const GradeCategoriesEditor: React.FC<GradeCategoriesEditorProps> = ({ areas, categories, onChange, activities, assignment, onAssign, newId }) => {
  const [selected, setSelected] = useState<string>(() => areas.find(a => categories.some(c => c.area === a.code))?.code ?? areas[0]?.code ?? '');
  const area = areas.some(a => a.code === selected) ? selected : areas[0]?.code ?? '';
  const areaLabel = areas.find(a => a.code === area)?.label ?? area;

  if (areas.length === 0) {
    return <p className="text-[12px] text-slate-500">Quan la classe tingui activitats, aquí podreu repartir la nota de cada àrea per categories.</p>;
  }

  const mine = categories.filter(c => c.area === area);
  const others = categories.filter(c => c.area !== area);
  const setMine = (next: GradeCategory[]) => onChange([...others, ...next]);
  const update = (id: string, patch: Partial<GradeCategory>) => setMine(mine.map(c => (c.id === id ? { ...c, ...patch } : c)));
  const total = percentTotal(mine);
  const valid = new Set(mine.map(c => c.id));
  const inArea = activities.filter(a => isInArea(a, area));
  /** Pes 0 (p. ex. una columna calculada auxiliar): no compta mai, no cal categoria. */
  const counts = (a: Activity) => {
    const w = a.subjectWeights?.[area];
    return (typeof w === 'number' ? w : a.weight ?? 1) > 0;
  };
  const current = (a: Activity) => (valid.has(assignment[a.id]?.[area] ?? '') ? assignment[a.id][area] : '');
  const unassigned = inArea.filter(a => counts(a) && !current(a)).length;
  const areasWithout = areas.filter(a => a.code !== area && !categories.some(c => c.area === a.code));

  const copyToOthers = () => {
    const copies = areasWithout.flatMap(a => mine.map(c => ({ id: newId(), name: c.name, percent: c.percent, area: a.code })));
    onChange([...categories, ...copies]);
  };

  return (
    <div className="space-y-4" data-testid="grade-categories">
      {/* Àrees */}
      <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Àrea">
        {areas.map(a => {
          const n = categories.filter(c => c.area === a.code).length;
          const on = a.code === area;
          return (
            <button
              key={a.code}
              type="button"
              role="tab"
              aria-selected={on}
              onClick={() => setSelected(a.code)}
              className={`px-2.5 py-1.5 rounded-lg text-[12px] font-bold border transition cursor-pointer ${
                on ? 'bg-sky-600 text-white border-sky-600' : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
              }`}
            >
              {a.label}
              <span className={`ml-1.5 font-semibold ${on ? 'text-sky-100' : 'text-slate-500'}`}>{n > 0 ? `· ${n} cat.` : '· sense'}</span>
            </button>
          );
        })}
      </div>

      {mine.length === 0 ? (
        <div className="space-y-3">
          <p className="text-[12px] text-slate-600 leading-relaxed">
            Ara la nota de <strong>{areaLabel}</strong> és la mitjana de les seves activitats segons el pes de cadascuna.
            Si la programació diu, per exemple, <strong>exàmens 60 %, treballs 30 % i actitud 10 %</strong>, podeu fer que
            Mestral ho calculi així.
          </p>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setMine(PRESET.map(p => ({ ...p, id: newId(), area })))}
              className="px-3 py-2 text-xs font-bold text-white bg-sky-600 hover:bg-sky-700 rounded-lg cursor-pointer"
            >
              Exàmens 60 % · Treballs 30 % · Actitud 10 %
            </button>
            <button
              type="button"
              onClick={() => setMine([{ id: newId(), name: '', percent: 100, area }])}
              className="px-3 py-2 text-xs font-bold text-slate-700 bg-white hover:bg-slate-50 border border-slate-200 rounded-lg cursor-pointer"
            >
              Les meves categories
            </button>
          </div>
        </div>
      ) : (
        <>
          <div className="space-y-2">
            {mine.map((c, i) => (
              <div key={c.id} className="flex items-center gap-2">
                <input
                  type="text"
                  value={c.name}
                  onChange={e => update(c.id, { name: e.target.value })}
                  placeholder="Nom (p. ex. Exàmens)"
                  aria-label={`Nom de la categoria ${i + 1} de ${areaLabel}`}
                  className="flex-1 min-w-0 px-3 py-2 border border-slate-200 rounded-lg text-sm focus:ring-2 focus:ring-sky-500/20 focus:border-sky-500 outline-none"
                />
                <div className="flex items-center gap-1 shrink-0">
                  <input
                    type="number"
                    min="0"
                    max="100"
                    step="any"
                    value={Number.isFinite(c.percent) ? c.percent : ''}
                    onChange={e => update(c.id, { percent: e.target.value === '' ? 0 : parseFloat(e.target.value) || 0 })}
                    aria-label={`Percentatge de ${c.name || `la categoria ${i + 1}`}`}
                    className="w-20 px-2 py-2 border border-slate-200 rounded-lg text-sm font-bold text-right focus:ring-2 focus:ring-sky-500/20 focus:border-sky-500 outline-none"
                  />
                  <span className="text-sm font-bold text-slate-600">%</span>
                </div>
                <button
                  type="button"
                  onClick={() => setMine(mine.filter(x => x.id !== c.id))}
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
                onClick={() => setMine([...mine, { id: newId(), name: '', percent: Math.max(0, Math.round((100 - total) * 100) / 100), area }])}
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
              <span className="text-xs font-bold text-slate-700">A quina categoria va cada activitat de {areaLabel}</span>
              {unassigned > 0 && (
                <span className="text-[11px] font-semibold text-amber-800 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded-lg">
                  {unassigned === 1 ? '1 sense categoria: no compta' : `${unassigned} sense categoria: no compten`}
                </span>
              )}
            </div>
            {inArea.length === 0 ? (
              <p className="text-[11px] text-slate-500">Encara no hi ha activitats d'aquesta àrea. En crear-ne una, triareu la seva categoria.</p>
            ) : (
              <ul className="max-h-60 overflow-y-auto divide-y divide-slate-100 border border-slate-200 rounded-lg">
                {inArea.map(a => {
                  const value = current(a);
                  return (
                    <li key={a.id} className="flex items-center gap-2 px-3 py-1.5">
                      <span className="flex-1 min-w-0 truncate text-[12px] text-slate-800" title={a.title}>
                        {a.title}
                        <span className="text-slate-500"> · {TERM_LABEL[a.term] ?? a.term}{a.evaluationType === 'CALCULATED' ? ' · calculada' : ''}{counts(a) ? '' : ' · pes 0, no compta'}</span>
                      </span>
                      <select
                        value={value}
                        onChange={e => onAssign(a.id, area, e.target.value)}
                        aria-label={`Categoria de ${a.title}`}
                        className={`text-[12px] px-2 py-1 border rounded-lg shrink-0 max-w-[45%] ${value || !counts(a) ? 'border-slate-200 text-slate-800' : 'border-amber-300 text-amber-800 bg-amber-50'}`}
                      >
                        <option value="">— Sense categoria —</option>
                        {mine.map(c => <option key={c.id} value={c.id}>{c.name || 'Sense nom'}</option>)}
                      </select>
                    </li>
                  );
                })}
              </ul>
            )}
            <p className="text-[11px] text-slate-500 leading-relaxed">
              Dins de cada categoria, cada activitat compta segons el seu pes. Si una categoria encara no té cap nota, el seu
              percentatge es reparteix entre les altres (i la graella ho diu). Amb categories, la «Mitjana global» és la mitjana
              de les notes de cada àrea.
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            {areasWithout.length > 0 && (
              <button type="button" onClick={copyToOthers} className="text-[11px] font-bold text-sky-700 hover:text-sky-900 cursor-pointer">
                Copiar aquestes categories a les àrees que no en tenen ({areasWithout.length})
              </button>
            )}
            <button
              type="button"
              onClick={() => setMine([])}
              className="text-[11px] font-semibold text-slate-500 hover:text-rose-600 cursor-pointer"
            >
              No fer servir categories a {areaLabel}
            </button>
          </div>
        </>
      )}
    </div>
  );
};
