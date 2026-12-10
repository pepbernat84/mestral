/**
 * src/components/modals/ActivityCategorySelect.tsx
 *
 * Categoria de la nota final d'una activitat (crear / editar activitat). Només
 * surt si la classe fa servir categories (grade-categories.ts).
 */

import React from 'react';
import { Group } from '../../types/models';
import { activeCategories } from '../../services/calculations/grade-categories';

interface Props {
  group: Group;
  value: string;
  onChange: (categoryId: string) => void;
  /** Una columna calculada amb pes 0 no compta igualment: no cal avisar. */
  countsForFinal: boolean;
}

export const ActivityCategorySelect: React.FC<Props> = ({ group, value, onChange, countsForFinal }) => {
  const categories = activeCategories(group);
  if (categories.length === 0) return null;
  const current = categories.some(c => c.id === value) ? value : '';
  return (
    <div>
      <label className="block font-semibold text-slate-700 mb-1">Categoria (per a la nota final)</label>
      <select
        value={current}
        onChange={e => onChange(e.target.value)}
        data-testid="activity-category"
        className={`w-full px-3 py-2 border rounded-xl text-xs bg-white font-bold outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-sky-500 transition ${
          current || !countsForFinal ? 'border-slate-300' : 'border-amber-400 bg-amber-50'
        }`}
      >
        <option value="">— Sense categoria —</option>
        {categories.map(c => <option key={c.id} value={c.id}>{c.name} ({c.percent.toLocaleString('ca-ES')} %)</option>)}
      </select>
      {!current && countsForFinal && (
        <p className="text-[11px] text-amber-800 mt-1">Sense categoria, aquesta activitat no comptarà a la nota final.</p>
      )}
    </div>
  );
};
