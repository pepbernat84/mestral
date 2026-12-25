/**
 * src/components/common/NumberField.tsx
 *
 * Camp per a un nombre (pes, puntuació màxima, llindar, percentatge…).
 *
 * PER QUÈ EXISTEIX AQUEST FITXER: els camps `type="number"` del navegador
 *  - amb el Chrome en anglès es menjaven la coma: «7,5» es convertia en 75, i un pes de
 *    «0,5» en 5, sense cap avís;
 *  - no es podien buidar per escriure un altre nombre: en esborrar el 10 hi tornava a
 *    sortir el 10, i «20» acabava essent «1020».
 *
 * Accepta coma, punt o apòstrof. Mentre el que s'escriu no val, es marca i no es dona per
 * bo: dins un formulari, el navegador no deixa desar i diu per què; fora d'un formulari,
 * en sortir del camp torna a l'últim valor bo.
 */

import React, { useEffect, useRef, useState } from 'react';
import { numberText, parseDecimal } from '../../services/calculations/parse-number';

interface NumberFieldProps extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange' | 'type' | 'min' | 'max' | 'step'> {
  value: number | null | undefined;
  onChange: (value: number) => void;
  min?: number;
  max?: number;
  /** Només nombres enters. */
  integer?: boolean;
  /** Quant puja o baixa amb les fletxes amunt i avall. */
  step?: number;
}

export const NumberField: React.FC<NumberFieldProps> = ({
  value, onChange, min, max, integer = false, step = 1, onBlur, onKeyDown, className = '', ...rest
}) => {
  const [text, setText] = useState(() => numberText(value));
  const ref = useRef<HTMLInputElement>(null);

  /** Per què no val el que hi ha escrit (o null si és bo). */
  const problem = (t: string): string | null => {
    const n = parseDecimal(t);
    if (n === null) return t.trim() === '' ? 'Escriu un nombre.' : `«${t.trim()}» no és un nombre.`;
    if (integer && !Number.isInteger(n)) return 'Ha de ser un nombre sencer, sense decimals.';
    if (min !== undefined && max !== undefined && (n < min || n > max)) return `Ha d'estar entre ${numberText(min)} i ${numberText(max)}.`;
    if (min !== undefined && n < min) return `Ha de ser ${numberText(min)} o més.`;
    if (max !== undefined && n > max) return `Ha de ser ${numberText(max)} o menys.`;
    return null;
  };
  const error = problem(text);

  // El valor pot canviar des de fora («Reaplicar el barem del grup», un altre tipus…)
  useEffect(() => {
    setText(current => (parseDecimal(current) === (value ?? null) ? current : numberText(value)));
  }, [value]);
  // Dins un formulari, el navegador el dona per incorrecte i ho explica en desar
  useEffect(() => { ref.current?.setCustomValidity(error ?? ''); }, [error]);

  const accept = (t: string) => {
    setText(t);
    if (problem(t) === null) {
      const n = parseDecimal(t)!;
      if (n !== value) onChange(n);
    }
  };

  return (
    <input
      {...rest}
      ref={ref}
      type="text"
      inputMode={integer ? 'numeric' : 'decimal'}
      autoComplete="off"
      value={text}
      aria-invalid={error ? true : undefined}
      title={error ?? rest.title}
      onChange={e => accept(e.target.value)}
      onBlur={e => {
        if (error && !ref.current?.form) setText(numberText(value));
        onBlur?.(e);
      }}
      onKeyDown={e => {
        onKeyDown?.(e);
        if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || (e.key !== 'ArrowUp' && e.key !== 'ArrowDown')) return;
        e.preventDefault();
        const from = parseDecimal(text) ?? value ?? min ?? 0;
        const next = Math.round((from + (e.key === 'ArrowUp' ? step : -step)) * 1e6) / 1e6;
        accept(numberText(Math.min(max ?? Infinity, Math.max(min ?? -Infinity, next))));
      }}
      className={`${className} ${error ? '!border-rose-500 !bg-rose-50 !text-rose-900' : ''}`}
    />
  );
};
