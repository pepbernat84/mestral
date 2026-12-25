/**
 * src/components/modals/GradeConversionBox.tsx
 *
 * Què fer amb les notes que ja hi ha en canviar el tipus o l'escala d'una activitat
 * (services/grades/convert-grades.ts en diu què és possible i amb quin exemple).
 */

import React from 'react';
import { AlertTriangle } from '../icons/Icons';
import type { GradeConversion } from '../../services/grades/convert-grades';

/** KEEP: el mateix número · CONVERT: passar-les · LEAVE: no tocar-les. */
export type ConversionChoice = 'KEEP' | 'CONVERT' | 'LEAVE';

export const defaultConversionChoice = (plan: GradeConversion): ConversionChoice =>
  plan.kind === 'SCALE' && plan.canKeepNumber ? 'KEEP' : plan.canConvert ? 'CONVERT' : 'LEAVE';

export const GradeConversionBox: React.FC<{
  plan: GradeConversion;
  /** Quantes notes d'alumnes de la classe hi ha. */
  count: number;
  choice: ConversionChoice;
  onChange: (choice: ConversionChoice) => void;
  locked: boolean;
}> = ({ plan, count, choice, onChange, locked }) => {
  const notes = count === 1 ? 'la nota que ja hi ha' : `les ${count} notes que ja hi ha`;
  const options: { value: ConversionChoice; label: string; detail?: string }[] = [];
  if (plan.kind === 'SCALE') {
    if (plan.canKeepNumber) options.push({ value: 'KEEP', label: 'Deixar el mateix número', detail: plan.keepExample });
    options.push({ value: 'CONVERT', label: 'Passar-les a la nova escala', detail: plan.convertExample });
  } else if (plan.kind === 'TYPE') {
    options.push({ value: 'CONVERT', label: 'Passar-les al nou tipus', detail: plan.convertExample });
    options.push({ value: 'LEAVE', label: 'No passar-les', detail: 'es guarden, però no es veuran ni comptaran' });
  } else if (plan.kind === 'LEVELS') {
    options.push({ value: 'CONVERT', label: 'Passar-les a les categories noves', detail: plan.convertExample });
    options.push({ value: 'LEAVE', label: 'Deixar-les amb la categoria vella' });
  }

  return (
    <div className="p-3.5 rounded-2xl border border-amber-300 bg-amber-50 text-xs text-amber-950 space-y-2" data-testid="grade-conversion">
      <p className="flex items-start gap-2 font-bold">
        <AlertTriangle className="w-4 h-4 shrink-0 text-amber-600" />
        <span>
          {locked
            ? 'La columna està bloquejada i aquest canvi afectaria les seves notes.'
            : plan.kind === 'HIDDEN'
            ? `${count === 1 ? 'La nota que ja hi ha no es pot' : `Les ${count} notes que ja hi ha no es poden`} passar a aquest tipus.`
            : plan.kind === 'LEVELS'
            ? `${count === 1 ? '1 nota té' : `${count} notes tenen`} una categoria que ja no hi és.`
            : `Què fer amb ${notes}?`}
        </span>
      </p>
      {locked ? (
        <p>Desbloqueja-la al menú de la columna si la vols canviar.</p>
      ) : plan.kind === 'HIDDEN' ? (
        <p>Es guarden, però deixaran de veure's i de comptar a les mitjanes. Si tornes al tipus d'abans, tornaran a sortir.</p>
      ) : (
        <div role="radiogroup" aria-label={`Què fer amb ${notes}`} className="space-y-1.5">
          {options.map(o => (
            <label key={o.value} className={`flex items-start gap-2 px-2.5 py-2 rounded-lg border cursor-pointer ${choice === o.value ? 'border-amber-500 bg-white' : 'border-transparent hover:bg-white/60'}`}>
              <input type="radio" name="grade-conversion" checked={choice === o.value} onChange={() => onChange(o.value)} className="mt-0.5 accent-amber-600" />
              <span>
                <span className="font-semibold">{o.label}</span>
                {o.detail && <span className="block text-amber-900">{plan.kind === 'TYPE' && o.value === 'LEAVE' ? o.detail : `Per exemple: ${o.detail}`}</span>}
              </span>
            </label>
          ))}
        </div>
      )}
    </div>
  );
};
