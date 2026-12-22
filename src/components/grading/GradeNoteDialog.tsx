/**
 * src/components/grading/GradeNoteDialog.tsx
 *
 * Observació curta d'una nota («ha fet la prova amb més temps», «ha copiat»…),
 * per a qualsevol tipus de nota. Es desa al camp `feedback` de la nota, el
 * mateix que ja feien servir les rúbriques: les versions anteriors el conserven.
 * A la mateixa finestra s'hi posen les icones de la cel·la (grade-icons.ts).
 */

import React, { useState } from 'react';
import { ModalOverlay } from '../common/ModalOverlay';
import { ModalHeader } from '../common/ModalHeader';
import { PenLine } from '../icons/Icons';
import { GradeIconCode } from '../../services/grades/grade-icons';
import { GradeIcon, useGradeIcons } from './GradeIcon';

export const NOTE_MAX = 300;

/** Frases habituals: un toc les afegeix al text. */
export const NOTE_PRESETS = [
  'Ha fet la prova amb més temps',
  'Prova adaptada',
  'Ha copiat',
  'Ha fet la prova un altre dia',
  'No ha portat el material',
  'Ha millorat respecte de l\'anterior',
];

interface GradeNoteDialogProps {
  studentName: string;
  activityTitle: string;
  initial: string;
  initialIcons: GradeIconCode[];
  /** Secció d'adjunts (es desen sols, a part del botó «Desar»). */
  attachments?: React.ReactNode;
  onSave: (text: string, icons: GradeIconCode[]) => void;
  onClose: () => void;
}

export const GradeNoteDialog: React.FC<GradeNoteDialogProps> = ({ studentName, activityTitle, initial, initialIcons, attachments, onSave, onClose }) => {
  const [text, setText] = useState(initial);
  const [icons, setIcons] = useState(initialIcons);
  const offered = useGradeIcons().filter(i => !i.hidden || initialIcons.includes(i.code));
  const add = (phrase: string) =>
    setText(t => {
      const base = t.trim();
      if (!base) return phrase;
      return `${base.replace(/[.\s]*$/, '')}. ${phrase}`.slice(0, NOTE_MAX);
    });
  const save = () => { onSave(text.trim(), icons); onClose(); };

  return (
    <ModalOverlay onClose={onClose} className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4">
      <div data-testid="grade-note-dialog" className="bg-white rounded-2xl shadow-2xl max-w-md w-full overflow-hidden border border-slate-200">
        <ModalHeader icon={PenLine} title="Observació, icones i adjunts" subtitle={`${studentName} · ${activityTitle}`} onClose={onClose} />
        <div className="p-5 space-y-3 max-h-[65vh] overflow-y-auto">
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Icones">
            {offered.map(i => {
              const on = icons.includes(i.code);
              return (
                <button
                  key={i.code}
                  type="button"
                  aria-pressed={on}
                  onClick={() => setIcons(list => (on ? list.filter(c => c !== i.code) : [...list, i.code]))}
                  className={`h-9 px-2 inline-flex items-center gap-1.5 rounded-lg border text-xs font-semibold ${on ? 'border-sky-600 bg-sky-50 text-sky-950 ring-1 ring-sky-600' : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'}`}
                >
                  <GradeIcon code={i.code} size={18} />
                  {i.label}
                </button>
              );
            })}
          </div>
          <textarea
            value={text}
            onChange={e => setText(e.target.value.slice(0, NOTE_MAX))}
            onKeyDown={e => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); save(); } }}
            rows={3}
            maxLength={NOTE_MAX}
            data-autofocus
            aria-label="Observació"
            placeholder="Ex.: ha fet la prova amb més temps"
            className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-sky-500/30 focus:border-sky-500 outline-none resize-none"
          />
          <div className="flex flex-wrap gap-1.5" aria-label="Frases habituals">
            {NOTE_PRESETS.map(p => (
              <button key={p} type="button" onClick={() => add(p)} className="px-2.5 h-8 rounded-full border border-slate-200 bg-slate-50 text-xs text-slate-700 hover:bg-slate-100">
                {p}
              </button>
            ))}
          </div>
          {attachments}
          <p className="text-xs text-slate-500">Tot surt a la graella i a la fitxa de l'alumne. L'observació, si ho tries, també al butlletí; les icones i els adjunts no, ni compten per a la nota. {text.length}/{NOTE_MAX}</p>
        </div>
        <div className="flex items-center justify-between gap-2 px-5 py-4 border-t border-slate-200 bg-slate-50">
          {initial ? (
            <button type="button" onClick={() => { onSave('', icons); onClose(); }} className="btn btn-ghost btn-sm text-rose-700">Treure l'observació</button>
          ) : <span />}
          <div className="flex gap-2">
            <button type="button" onClick={onClose} className="btn btn-secondary">Cancel·lar</button>
            <button type="button" onClick={save} className="btn btn-primary">Desar</button>
          </div>
        </div>
      </div>
    </ModalOverlay>
  );
};
