/**
 * src/components/modals/AreaWeightsEditor.tsx
 *
 * «Aquesta activitat també compta a…»: afegeix àrees a una activitat (un
 * projecte de Català i Matemàtiques) i el pes que hi té a cadascuna.
 * L'àrea principal es tria amb el selector de sempre; aquí només les altres.
 */

import React from 'react';
import { Group, getGroupSubjects, getSelectableSubjects } from '../../types/models';
import { Plus, X } from '../icons/Icons';

interface AreaWeightsEditorProps {
  group: Group;
  mainArea: string;
  extraAreas: string[];
  /** Pes per àrea; si una àrea no hi és, fa servir el pes general. */
  weights: Record<string, number>;
  baseWeight: number;
  onChange: (extraAreas: string[], weights: Record<string, number>) => void;
}

export const AreaWeightsEditor: React.FC<AreaWeightsEditorProps> = ({
  group,
  mainArea,
  extraAreas,
  weights,
  baseWeight,
  onChange,
}) => {
  const all = getGroupSubjects(group);
  const selectable = getSelectableSubjects(group, [mainArea, ...extraAreas]);
  const used = new Set([mainArea, ...extraAreas]);
  const available = selectable.filter(s => !used.has(s.code));
  const label = (code: string) => all.find(s => s.code === code)?.label ?? code;
  const weightOf = (code: string) => (typeof weights[code] === 'number' ? weights[code] : baseWeight);

  const setWeight = (code: string, value: number) => onChange(extraAreas, { ...weights, [code]: value });
  const addArea = () => {
    if (available.length === 0) return;
    onChange([...extraAreas, available[0].code], weights);
  };
  const changeArea = (index: number, code: string) => {
    const next = [...extraAreas];
    const old = next[index];
    next[index] = code;
    const { [old]: _removed, ...rest } = weights;
    onChange(next, rest);
  };
  const removeArea = (index: number) => {
    const code = extraAreas[index];
    const { [code]: _removed, ...rest } = weights;
    onChange(extraAreas.filter((_, i) => i !== index), rest);
  };

  const weightInput = (code: string) => (
    <label className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-500 shrink-0">
      pes
      <input
        type="number"
        min="0"
        step="any"
        value={weightOf(code)}
        onChange={e => setWeight(code, e.target.value === '' ? 0 : parseFloat(e.target.value) || 0)}
        className="w-16 px-2 py-1 border border-slate-300 rounded-lg text-xs font-bold text-slate-800 outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-sky-500"
        aria-label={`Pes a ${label(code)}`}
      />
    </label>
  );

  if (extraAreas.length === 0) {
    return available.length > 0 ? (
      <button
        type="button"
        onClick={addArea}
        className="flex items-center gap-1 text-[11px] font-semibold text-sky-700 hover:text-sky-900"
      >
        <Plus size={12} /> També compta a una altra àrea (p. ex. un projecte)
      </button>
    ) : null;
  }

  return (
    <div className="p-3 rounded-2xl border border-sky-200 bg-sky-50/50 space-y-2">
      <p className="text-[11px] font-bold text-slate-700">Aquesta activitat compta a:</p>

      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-bold text-slate-800 truncate">{label(mainArea)} <span className="font-medium text-slate-500">(principal)</span></span>
        {weightInput(mainArea)}
      </div>

      {extraAreas.map((code, i) => (
        <div key={`${code}-${i}`} className="flex items-center justify-between gap-2">
          <select
            value={code}
            onChange={e => changeArea(i, e.target.value)}
            className="min-w-0 flex-1 px-2 py-1 border border-slate-300 rounded-lg text-xs bg-white font-bold text-slate-800 outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-sky-500"
            aria-label="Àrea addicional"
          >
            {selectable.filter(s => s.code === code || !used.has(s.code)).map(s => (
              <option key={s.code} value={s.code}>{s.label}</option>
            ))}
          </select>
          {weightInput(code)}
          <button
            type="button"
            onClick={() => removeArea(i)}
            className="p-1 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg shrink-0"
            aria-label={`Treure ${label(code)}`}
            title="Treure aquesta àrea"
          >
            <X size={14} />
          </button>
        </div>
      ))}

      <div className="flex items-center justify-between gap-2 pt-0.5">
        {available.length > 0 ? (
          <button type="button" onClick={addArea} className="flex items-center gap-1 text-[11px] font-semibold text-sky-700 hover:text-sky-900">
            <Plus size={12} /> Afegir àrea
          </button>
        ) : <span />}
        <span className="text-[11px] text-slate-500 text-right">
          La nota compta sencera a cada àrea amb el seu pes. A la mitjana global, només una vegada.
        </span>
      </div>
    </div>
  );
};
