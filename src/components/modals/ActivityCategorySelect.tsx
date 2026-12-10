/**
 * src/components/modals/ActivityCategorySelect.tsx
 *
 * Categoria d'una activitat a cada àrea que en fa servir (crear / editar
 * activitat). Només surt per a les àrees amb categories (grade-categories.ts).
 */

import React from 'react';
import { Group, getGroupSubjects } from '../../types/models';
import { activeCategories, categoriesForArea } from '../../services/calculations/grade-categories';

interface Props {
  group: Group;
  /** Àrees de l'activitat (la principal i les altres on compta). */
  areas: string[];
  value: Record<string, string>;
  onChange: (area: string, categoryId: string) => void;
  /** Una columna calculada amb pes 0 no compta igualment: no cal avisar. */
  countsForFinal: boolean;
}

export const ActivityCategorySelect: React.FC<Props> = ({ group, areas, value, onChange, countsForFinal }) => {
  const all = activeCategories(group);
  const shown = [...new Set(areas)].filter(area => categoriesForArea(all, area).length > 0);
  if (shown.length === 0) return null;
  const labelOf = (code: string) => getGroupSubjects(group).find(s => s.code === code)?.label ?? code;
  return (
    <div className="space-y-2">
      {shown.map(area => {
        const categories = categoriesForArea(all, area);
        const current = categories.some(c => c.id === value[area]) ? value[area] : '';
        return (
          <div key={area}>
            <label className="block font-semibold text-slate-700 mb-1">
              Categoria{shown.length > 1 || areas.length > 1 ? ` a ${labelOf(area)}` : ''} (per a la nota de l'àrea)
            </label>
            <select
              value={current}
              onChange={e => onChange(area, e.target.value)}
              data-testid={`activity-category-${area}`}
              className={`w-full px-3 py-2 border rounded-xl text-xs bg-white font-bold outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-sky-500 transition ${
                current || !countsForFinal ? 'border-slate-300' : 'border-amber-400 bg-amber-50'
              }`}
            >
              <option value="">— Sense categoria —</option>
              {categories.map(c => <option key={c.id} value={c.id}>{c.name} ({c.percent.toLocaleString('ca-ES')} %)</option>)}
            </select>
            {!current && countsForFinal && (
              <p className="text-[11px] text-amber-800 mt-1">Sense categoria, aquesta activitat no comptarà a la nota de {labelOf(area)}.</p>
            )}
          </div>
        );
      })}
    </div>
  );
};
