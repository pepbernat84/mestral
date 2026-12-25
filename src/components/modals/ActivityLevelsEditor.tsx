/**
 * src/components/modals/ActivityLevelsEditor.tsx
 *
 * Categories pròpies d'una activitat qualitativa (formularis de crear i d'editar).
 */

import React from 'react';
import { Group, QualitativeLevelOption, getGroupQualitativeLevels } from '../../types/models';
import { NumberField } from '../common/NumberField';
import { Plus, Trash2 } from '../icons/Icons';
import { newLevel, withCode } from '../../services/grades/level-scale';

/** Còpia de l'escala de la classe (per no tocar l'original en editar-la aquí). */
export const groupScaleCopy = (group: Group): QualitativeLevelOption[] => JSON.parse(JSON.stringify(getGroupQualitativeLevels(group)));

export const ActivityLevelsEditor: React.FC<{
  group: Group;
  levels: QualitativeLevelOption[];
  onChange: (levels: QualitativeLevelOption[]) => void;
}> = ({ group, levels, onChange }) => {
  const change = (idx: number, next: QualitativeLevelOption) => onChange(levels.map((l, i) => (i === idx ? next : l)));
  return (
    <div className="p-4 bg-slate-50 border border-slate-200 rounded-2xl space-y-3">
      <div className="flex items-center justify-between">
        <div>
          <h4 className="font-bold text-xs text-slate-800">Categories d'avaluació d'aquesta activitat</h4>
          <p className="text-xs text-slate-500">
            Pots fer servir les categories de la classe o canviar-ne els noms i la puntuació per a les mitjanes.
          </p>
        </div>
        <button
          type="button"
          onClick={() => onChange(groupScaleCopy(group))}
          className="text-xs font-bold text-sky-700 hover:text-sky-900 underline"
        >
          Tornar a les de la classe
        </button>
      </div>

      <div className="space-y-2">
        {levels.map((lvl, idx) => (
          <div key={idx} className="flex items-center gap-2 bg-white p-2 rounded-xl border border-slate-200 shadow-2xs">
            <input
              type="text"
              value={lvl.code}
              onChange={e => change(idx, withCode(lvl, e.target.value))}
              className="w-14 px-2 py-1 text-center tabular-nums font-bold text-xs bg-slate-50 border border-slate-200 rounded-lg outline-none"
              placeholder="Codi"
              aria-label={`Codi de la categoria ${idx + 1}`}
            />
            <input
              type="text"
              value={lvl.label}
              onChange={e => change(idx, { ...lvl, label: e.target.value })}
              className="flex-1 min-w-0 px-3 py-1 text-xs font-semibold text-slate-800 bg-slate-50 border border-slate-200 rounded-lg outline-none"
              placeholder="Nom de la categoria"
              aria-label={`Nom de la categoria ${idx + 1}`}
            />
            <div className="flex items-center space-x-1 shrink-0">
              <span className="text-xs text-slate-500 font-bold">Pt. mitjana:</span>
              <NumberField
                min={0}
                max={10}
                step={0.5}
                value={lvl.numericalEquivalent}
                onChange={n => change(idx, { ...lvl, numericalEquivalent: n })}
                aria-label={`Puntuació de ${lvl.shortLabel || lvl.code} per a les mitjanes`}
                className="w-16 px-2 py-1 text-xs font-bold text-center text-slate-800 bg-slate-50 border border-slate-200 rounded-lg outline-none"
              />
            </div>
            <button
              type="button"
              disabled={levels.length <= 1}
              onClick={() => onChange(levels.filter((_, i) => i !== idx))}
              className="p-1 text-slate-500 hover:text-rose-600 disabled:opacity-50"
              title="Eliminar categoria"
              aria-label={`Eliminar la categoria ${lvl.shortLabel || lvl.code}`}
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
        ))}
      </div>

      <button
        type="button"
        onClick={() => onChange([...levels, newLevel(levels)])}
        className="text-xs font-bold text-sky-700 hover:text-sky-900 flex items-center space-x-1 pt-1 cursor-pointer"
      >
        <Plus className="w-3.5 h-3.5" />
        <span>Afegir categoria a aquesta activitat</span>
      </button>
    </div>
  );
};
