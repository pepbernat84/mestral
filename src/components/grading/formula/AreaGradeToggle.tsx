/**
 * src/components/grading/formula/AreaGradeToggle.tsx
 *
 * Casella «Aquesta fórmula és la nota de l'àrea» de l'editor d'una nota
 * combinada (vegeu GroupScorer.areaGradeFor).
 */

import React from 'react';

export const AreaGradeToggle: React.FC<{ checked: boolean; onChange: (v: boolean) => void; areaLabel?: string }> = ({ checked, onChange, areaLabel }) => (
  <label className="flex items-start gap-2.5 p-3 rounded-xl border border-emerald-200 bg-emerald-50/50 cursor-pointer" data-testid="area-grade-toggle">
    <input type="checkbox" checked={checked} onChange={e => onChange(e.target.checked)} className="mt-0.5 accent-emerald-600" />
    <span className="text-sm">
      <span className="font-semibold text-slate-900">És la nota de l'àrea{areaLabel ? ` (${areaLabel})` : ''}</span>
      <span className="block text-xs text-slate-600 mt-0.5">
        El resultat substitueix la mitjana de l'àrea a «Per àrea», al butlletí i a la nota final. Útil per a les recuperacions:
        <span className="font-semibold"> MAX(A1; A5)</span>. Mentre la fórmula no doni nota, es fa la mitjana de sempre.
        Si n'hi ha més d'una al període que es mira, compta la de data més recent.
      </span>
    </span>
  </label>
);
