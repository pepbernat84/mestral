/**
 * src/components/grading/formula/FormulaBuilder.tsx
 * Interactive visual formula builder for calculated columns in Mestral
 */

import React, { useState, useMemo, useRef } from 'react';
import { formatNota } from '../../../services/calculations/format';
import { Calculator, CheckCircle, AlertCircle, Sparkles, HelpCircle } from '../../icons/Icons';
import { NumberField } from '../../common/NumberField';
import { validateFormula, evaluateFormula } from '../../../services/calculations/formula-evaluator';
import { clean } from '../../../services/calculations/round';

export interface AvailableActivityToken {
  code: string;
  title: string;
  weight?: number;
  term?: string;
}

interface FormulaBuilderProps {
  formula: string;
  onChange: (formula: string) => void;
  decimalPlaces?: number;
  onDecimalPlacesChange?: (decimals: number) => void;
  availableActivities: AvailableActivityToken[];
}

export const FormulaBuilder: React.FC<FormulaBuilderProps> = ({
  formula,
  onChange,
  decimalPlaces = 2,
  onDecimalPlacesChange,
  availableActivities,
}) => {
  const [showCheatsheet, setShowCheatsheet] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  // Available token codes: e.g. ['A1', 'A2', 'A3']
  const availableCodes = useMemo(
    () => availableActivities.map(a => a.code),
    [availableActivities]
  );

  // Validation
  const validation = useMemo(
    () => validateFormula(formula, availableCodes),
    [formula, availableCodes]
  );

  // Sample values for live preview simulation
  const [sampleValues, setSampleValues] = useState<Record<string, number>>(() => {
    const initial: Record<string, number> = {};
    availableActivities.forEach((act, idx) => {
      // Default realistic sample grades
      const defaults = [8.5, 7.0, 9.0, 6.5, 5.0];
      initial[act.code] = defaults[idx % defaults.length];
    });
    return initial;
  });

  // Keep sample values up to date with detected variables
  const previewResult = useMemo(() => {
    if (!validation.isValid || !formula.trim()) return null;
    return evaluateFormula(formula, sampleValues, decimalPlaces);
  }, [formula, validation.isValid, sampleValues, decimalPlaces]);

  // Insert token or function at cursor position
  const insertAtCursor = (textToInsert: string) => {
    const input = inputRef.current;
    if (!input) {
      onChange((formula ? formula + ' ' : '') + textToInsert);
      return;
    }

    // (?? i no ||: amb el cursor al començament, 0, s'hi afegia al final)
    const start = input.selectionStart ?? formula.length;
    const end = input.selectionEnd ?? formula.length;
    const before = formula.substring(0, start);
    const after = formula.substring(end);

    // Add spaces around operators if appropriate
    let formatted = textToInsert;
    if (before && !before.endsWith(' ') && !before.endsWith('(') && !textToInsert.startsWith(')')) {
      formatted = ' ' + formatted;
    }
    if (after && !after.startsWith(' ') && !after.startsWith(')') && !textToInsert.endsWith('(')) {
      formatted = formatted + ' ';
    }

    const newFormula = before + formatted + after;
    onChange(newFormula);

    setTimeout(() => {
      input.focus();
      const nextPos = start + formatted.length;
      input.setSelectionRange(nextPos, nextPos);
    }, 10);
  };

  // Quick preset templates
  const applyPreset = (type: 'weighted' | 'average' | 'max' | 'min' | 'sum') => {
    if (availableActivities.length === 0) return;

    const codes = availableActivities.map(a => a.code);
    let newFormula = '';

    if (type === 'weighted') {
      // Amb els pesos de cada activitat i dividint per la suma: exacte. Repartir-los en
      // tants per u arrodonits (0,333 · 0,333 · 0,333) feia que tot deus donés un 9,99.
      const weighted = availableActivities.map(a => ({ code: a.code, w: a.weight ?? 1 })).filter(a => a.w > 0);
      const total = clean(weighted.reduce((acc, a) => acc + a.w, 0));
      if (weighted.length === 0) newFormula = `MITJANA(${codes.join('; ')})`;
      else if (weighted.length === 1) newFormula = weighted[0].code;
      else {
        const terms = weighted.map(a => (a.w === 1 ? a.code : `${a.code} * ${String(a.w).replace('.', ',')}`));
        newFormula = `(${terms.join(' + ')}) / ${String(total).replace('.', ',')}`;
      }
    } else if (type === 'average') {
      newFormula = `MITJANA(${codes.join('; ')})`;
    } else if (type === 'max') {
      newFormula = `MAX(${codes.join('; ')})`;
    } else if (type === 'min') {
      newFormula = `MIN(${codes.join('; ')})`;
    } else if (type === 'sum') {
      newFormula = codes.join(' + ');
    }

    onChange(newFormula);
  };

  return (
    <div className="space-y-4 bg-slate-50/70 p-4 rounded-2xl border border-slate-200 text-xs">
      {/* Header with Title & Decimals */}
      <div className="flex items-center justify-between">
        <div className="flex items-center space-x-2">
          <div className="p-1.5 bg-blue-100 text-blue-700 rounded-lg">
            <Calculator className="w-4 h-4" />
          </div>
          <div>
            <h4 className="font-bold text-slate-800 text-sm">Editor de la fórmula</h4>
            <p className="text-xs text-slate-500">Defineix càlculs a partir de les activitats existents</p>
          </div>
        </div>

        {/* Decimal places selector */}
        {onDecimalPlacesChange && (
          <div className="flex items-center space-x-1.5 bg-white px-2.5 py-1 rounded-xl border border-slate-200">
            <span className="text-xs text-slate-500 font-bold">Decimals:</span>
            <select
              value={decimalPlaces}
              onChange={e => onDecimalPlacesChange(parseInt(e.target.value, 10))}
              className="font-bold text-slate-800 bg-transparent outline-none cursor-pointer text-xs"
            >
              <option value={0}>0 (Ex: 8)</option>
              <option value={1}>1 (Ex: 8,5)</option>
              <option value={2}>2 (Ex: 8,45)</option>
            </select>
          </div>
        )}
      </div>

      {/* Main Formula Text Input */}
      <div>
        <label htmlFor="formula-input" className="block font-bold text-slate-700 mb-1">
          Fórmula *
        </label>
        <div className="relative">
          <input
            ref={inputRef}
            id="formula-input"
            type="text"
            value={formula}
            onChange={e => onChange(e.target.value)}
            placeholder="Exemple: A1 * 0,4 + A2 * 0,6 o bé MITJANA(A1; A2)"
            className="w-full px-3.5 py-2.5 bg-white border border-slate-300 rounded-xl font-mono text-sm font-semibold text-slate-900 focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none shadow-xs"
          />
        </div>
      </div>

      {/* Available Activity Chips / Tokens */}
      <div>
        <div className="flex items-center justify-between mb-1.5">
          <span className="font-bold text-slate-700 text-xs">
            Activitats disponibles per inserir (fes clic per afegir a la fórmula):
          </span>
          <span className="text-xs text-slate-500 font-medium">
            {availableActivities.length} activitats
          </span>
        </div>

        {availableActivities.length === 0 ? (
          <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-amber-800 text-xs">
            Encara no hi ha altres activitats creades en aquest grup. Crea primer les activitats que vols fer servir al càlcul.
          </div>
        ) : (
          <div className="flex flex-wrap gap-1.5 max-h-36 overflow-y-auto p-1 bg-white rounded-xl border border-slate-200">
            {availableActivities.map(act => (
              <button
                key={act.code}
                type="button"
                onClick={() => insertAtCursor(act.code)}
                className="group inline-flex items-center space-x-1.5 px-2.5 py-1 bg-slate-50 hover:bg-blue-50 hover:border-blue-300 border border-slate-200 rounded-lg text-slate-700 transition shadow-2xs"
                title={`Inserir ${act.code} (${act.title}) a la fórmula`}
              >
                <span className="px-1.5 py-0.5 bg-blue-100 group-hover:bg-blue-200 text-blue-800 rounded font-mono font-bold text-xs">
                  +{act.code}
                </span>
                <span className="font-medium text-slate-800 max-w-[140px] truncate text-xs">
                  {act.title}
                </span>
                {act.weight !== undefined && (
                  <span className="text-xs text-slate-500">
                    x{act.weight}
                  </span>
                )}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Quick Operators & Presets Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
        {/* Basic math operator keys */}
        <div className="flex items-center space-x-1 bg-white p-1 rounded-xl border border-slate-200">
          {['+', '-', '*', '/', '(', ')'].map(op => (
            <button
              key={op}
              type="button"
              onClick={() => insertAtCursor(op)}
              className="w-7 h-7 flex items-center justify-center font-mono font-bold text-slate-700 hover:bg-slate-100 rounded-lg text-xs transition"
            >
              {op}
            </button>
          ))}
        </div>

        {/* Preset formula templates */}
        {availableActivities.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-xs font-bold text-slate-500">Plantilles:</span>
            <button
              type="button"
              onClick={() => applyPreset('average')}
              className="px-2 py-1 bg-white hover:bg-slate-100 border border-slate-200 text-slate-700 rounded-lg font-bold text-xs shadow-2xs transition"
              title="Mitjana aritmètica de totes les activitats: MITJANA(A1; A2…)"
            >
              Mitjana simple
            </button>
            <button
              type="button"
              onClick={() => applyPreset('weighted')}
              className="px-2 py-1 bg-white hover:bg-slate-100 border border-slate-200 text-slate-700 rounded-lg font-bold text-xs shadow-2xs transition"
              title="Cada activitat, amb el seu pes: (A1 + A2 * 2) / 3"
            >
              Mitjana ponderada
            </button>
            <button
              type="button"
              onClick={() => applyPreset('max')}
              className="px-2 py-1 bg-white hover:bg-slate-100 border border-slate-200 text-slate-700 rounded-lg font-bold text-xs shadow-2xs transition"
              title="Agafar la millor nota: MAX(A1; A2…)"
            >
              ⭐ Millor nota
            </button>
          </div>
        )}
      </div>

      {/* Validation Status Banner */}
      {formula.trim() && (
        <div>
          {validation.isValid ? (
            <div className="p-2.5 bg-emerald-50 border border-emerald-200 rounded-xl flex items-center justify-between text-emerald-900">
              <div className="flex items-center space-x-2">
                <CheckCircle className="w-4 h-4 text-emerald-600 shrink-0" />
                <span className="font-bold text-xs">Sintaxi correcta</span>
                <span className="text-xs text-emerald-700">
                  (Activitats utilitzades: {validation.referencedVars.join(', ') || 'Cap'})
                </span>
              </div>
            </div>
          ) : (
            <div className="p-2.5 bg-rose-50 border border-rose-200 rounded-xl flex items-center space-x-2 text-rose-800">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
              <div className="text-xs">
                <strong className="font-bold">Error a la fórmula: </strong>
                <span>{validation.error}</span>
              </div>
            </div>
          )}
          {validation.warning && (
            <p className="mt-2 p-2.5 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-900" data-testid="formula-warning">{validation.warning}</p>
          )}
        </div>
      )}

      {/* Live Preview Simulation Box */}
      {validation.isValid && formula.trim() && validation.referencedVars.length > 0 && (
        <div className="p-3 bg-white rounded-xl border border-blue-200 shadow-2xs space-y-2">
          <div className="flex items-center justify-between">
            <span className="font-bold text-slate-800 text-xs flex items-center space-x-1">
              <Sparkles className="w-3.5 h-3.5 text-blue-600" />
              <span>Simulació en temps real:</span>
            </span>
            {previewResult && (
              <div className="flex items-center space-x-1.5 font-mono text-xs">
                <span className="text-slate-500 font-bold">Resultat:</span>
                <span className="px-2 py-0.5 bg-blue-600 text-white font-bold rounded-md text-sm">
                  {previewResult.value !== null ? formatNota(previewResult.value, decimalPlaces) : '-'}
                </span>
              </div>
            )}
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1">
            {validation.referencedVars.map(code => {
              const act = availableActivities.find(a => a.code === code);
              return (
                <div key={code} className="bg-slate-50 p-2 rounded-lg border border-slate-200">
                  <div className="flex items-center justify-between mb-1">
                    <span className="font-mono font-bold text-blue-700 text-xs">{code}</span>
                    <span className="text-xs text-slate-500 truncate max-w-[70px]" title={act?.title}>
                      {act?.title || code}
                    </span>
                  </div>
                  <NumberField
                    aria-label={`Nota d'exemple per a ${act?.title || code}`}
                    min={0}
                    max={10}
                    step={0.5}
                    value={sampleValues[code] ?? 7.5}
                    onChange={val => setSampleValues(prev => ({ ...prev, [code]: val }))}
                    className="w-full px-2 py-1 bg-white border border-slate-300 rounded font-mono font-bold text-xs text-slate-800"
                  />
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Cheatsheet Toggle & Help */}
      <div className="pt-1">
        <button
          type="button"
          onClick={() => setShowCheatsheet(!showCheatsheet)}
          className="text-xs font-bold text-slate-500 hover:text-slate-800 flex items-center space-x-1 transition"
        >
          <HelpCircle className="w-3.5 h-3.5" />
          <span>{showCheatsheet ? 'Amagar guia de funcions' : 'Veure funcions i exemples admesos'}</span>
        </button>

        {showCheatsheet && (
          <div className="mt-2 p-3 bg-white rounded-xl border border-slate-200 space-y-2 text-xs text-slate-600">
            <div className="font-bold text-slate-800">Funcions i operadors admesos:</div>
            <ul className="list-disc list-inside space-y-1">
              <li><code className="px-1 py-0.5 bg-slate-100 rounded text-slate-800 font-mono">MITJANA(A1; A2; …)</code> — Calcula la mitjana aritmètica de les activitats.</li>
              <li><code className="px-1 py-0.5 bg-slate-100 rounded text-slate-800 font-mono">A1 * 0,4 + A2 * 0,6</code> — Mitjana ponderada per percentatges. També pots escriure <code className="px-1 py-0.5 bg-slate-100 rounded text-slate-800 font-mono">40% * A1 + 60% * A2</code>.</li>
              <li><code className="px-1 py-0.5 bg-slate-100 rounded text-slate-800 font-mono">MAX(A1; A2)</code> / <code className="px-1 py-0.5 bg-slate-100 rounded text-slate-800 font-mono">MIN(A1; A2)</code> — Puntuació màxima o mínima entre diverses activitats.</li>
              <li><code className="px-1 py-0.5 bg-slate-100 rounded text-slate-800 font-mono">SUMA(A1; A2; …)</code> — Suma de les notes.</li>
              <li><code className="px-1 py-0.5 bg-slate-100 rounded text-slate-800 font-mono">ARRODONIR(expressió; decimals)</code> — Arrodoneix el resultat als decimals indicats.</li>
              <li><code className="px-1 py-0.5 bg-slate-100 rounded text-slate-800 font-mono">SI(condició; valor si es compleix; valor si no)</code> — Condicional lògic (ex: <code className="px-1 py-0.5 bg-slate-100 rounded text-slate-800 font-mono">SI(A1 &gt;= 5; A1; A2)</code>).</li>
            </ul>
          </div>
        )}
      </div>
    </div>
  );
};
