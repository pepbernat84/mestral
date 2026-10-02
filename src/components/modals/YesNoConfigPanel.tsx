/**
 * src/components/modals/YesNoConfigPanel.tsx
 *
 * Configuració d'una activitat «Sí / No / A vegades» (formularis de crear i
 * editar activitat). Vegeu services/activities/yes-no-scale.ts.
 */

import React from 'react';
import { QualitativeLevelOption } from '../../types/models';

interface YesNoConfigPanelProps {
  levels: QualitativeLevelOption[];
  onChange: (levels: QualitativeLevelOption[]) => void;
}

export const YesNoConfigPanel: React.FC<YesNoConfigPanelProps> = ({ levels, onChange }) => (
  <div className="p-4 bg-emerald-50/50 border border-emerald-200 rounded-2xl space-y-3">
    <div>
      <h4 className="font-bold text-xs text-emerald-950">Sí / No / A vegades</h4>
      <p className="text-[11px] text-slate-600">
        Per a coses com «Ha fet els deures?» o «Porta el material?». A la graella, amb el teclat: S, N o A (o 1, 2, 3).
      </p>
    </div>
    <div className="grid grid-cols-3 gap-2">
      {levels.map((lvl, idx) => (
        <label key={lvl.code} className="flex flex-col items-center gap-1.5 p-2 bg-white rounded-xl border border-slate-200">
          <span className={`px-2 py-0.5 rounded text-[11px] font-bold border ${lvl.color}`}>{lvl.label}</span>
          <span className="flex items-center gap-1 text-[11px] text-slate-500">
            Val
            <input
              type="number"
              min="0"
              max="10"
              step="0.5"
              value={lvl.numericalEquivalent ?? ''}
              onChange={e => {
                const next = [...levels];
                const v = Math.max(0, Math.min(10, parseFloat(e.target.value) || 0));
                next[idx] = { ...next[idx], numericalEquivalent: v };
                onChange(next);
              }}
              aria-label={`Valor de «${lvl.label}» per a la mitjana`}
              className="w-14 px-1.5 py-0.5 text-xs font-bold text-center bg-slate-50 border border-slate-200 rounded-lg outline-none"
            />
          </span>
        </label>
      ))}
    </div>
    <p className="text-[11px] text-slate-500">
      Aquests valors (sobre 10) són els que compten per a la mitjana. Si no vols que compti a la nota, posa-hi pes 0.
    </p>
  </div>
);
