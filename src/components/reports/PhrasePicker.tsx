/**
 * src/components/reports/PhrasePicker.tsx
 *
 * Botó «Frases» de sota l'observació de cada alumne al butlletí. Obre una llista
 * amb les frases del banc: primer les suggerides per a aquest alumne (segons les
 * seves notes del trimestre), després totes per categoria. Un clic l'afegeix al
 * text amb el nom de l'alumne posat. Vegeu services/reports/comment-phrases.ts.
 */

import React, { useMemo, useState } from 'react';
import { CommentPhrase } from '../../types/models';
import { PhraseContext, fillPhrase, groupPhrasesByCategory, suggestPhrases } from '../../services/reports/comment-phrases';

interface PhrasePickerProps {
  phrases: CommentPhrase[];
  context: PhraseContext;
  firstName: string;
  onPick: (text: string) => void;
  onManage: () => void;
}

export const PhrasePicker: React.FC<PhrasePickerProps> = ({ phrases, context, firstName, onPick, onManage }) => {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');

  const suggested = useMemo(() => suggestPhrases(phrases, context), [phrases, context]);
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q ? phrases.filter(p => `${p.text} ${p.category ?? ''}`.toLowerCase().includes(q)) : phrases;
  }, [phrases, query]);
  const groups = useMemo(() => groupPhrasesByCategory(filtered), [filtered]);

  const chip = (p: CommentPhrase, highlighted = false) => (
    <button
      key={p.id}
      type="button"
      onClick={() => onPick(fillPhrase(p.text, firstName))}
      title="Afegir aquesta frase a l'observació"
      className={`text-left text-[11px] leading-snug px-2.5 py-1.5 rounded-lg border transition cursor-pointer ${
        highlighted
          ? 'bg-sky-50 border-sky-200 text-sky-950 hover:bg-sky-100'
          : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
      }`}
    >
      {fillPhrase(p.text, firstName)}
      {(p.area || p.level) && (
        <span className="ml-1.5 text-[10px] font-semibold text-slate-500">
          {[p.area, p.level].filter(Boolean).join(' · ')}
        </span>
      )}
    </button>
  );

  return (
    <div className="print:hidden">
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={() => setOpen(o => !o)}
          aria-expanded={open}
          className="text-[11px] font-semibold text-sky-700 hover:text-sky-900 cursor-pointer"
        >
          {open ? '▾ Amagar frases' : `▸ Frases${suggested.length > 0 ? ` (${suggested.length} suggerides)` : ''}`}
        </button>
        {open && (
          <button type="button" onClick={onManage} className="text-[11px] text-slate-500 hover:text-slate-800 underline cursor-pointer">
            Gestionar les frases
          </button>
        )}
      </div>

      {open && (
        <div className="mt-2 p-3 rounded-xl border border-slate-200 bg-slate-50/70 space-y-3 max-h-80 overflow-y-auto">
          {phrases.length === 0 ? (
            <p className="text-[11px] text-slate-600">
              Encara no tens cap frase al banc.{' '}
              <button type="button" onClick={onManage} className="font-semibold text-sky-700 underline cursor-pointer">
                Crea'n o afegeix les d'exemple
              </button>
              .
            </p>
          ) : (
            <>
              <input
                type="search"
                value={query}
                onChange={e => setQuery(e.target.value)}
                placeholder="Cercar una frase…"
                aria-label="Cercar una frase"
                className="w-full px-2.5 py-1.5 text-[11px] bg-white border border-slate-200 rounded-lg outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-sky-500"
              />
              {!query && suggested.length > 0 && (
                <div className="space-y-1.5">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-sky-800">Suggerides per a {firstName || "l'alumne/a"}</div>
                  <div className="flex flex-col gap-1.5">{suggested.map(p => chip(p, true))}</div>
                </div>
              )}
              {groups.map(([category, list]) => (
                <div key={category} className="space-y-1.5">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">{category}</div>
                  <div className="flex flex-col gap-1.5">{list.map(p => chip(p))}</div>
                </div>
              ))}
              {groups.length === 0 && <p className="text-[11px] text-slate-500">Cap frase no conté «{query}».</p>}
            </>
          )}
        </div>
      )}
    </div>
  );
};
