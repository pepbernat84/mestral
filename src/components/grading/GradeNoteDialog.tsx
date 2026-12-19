/**
 * src/components/grading/GradeNoteDialog.tsx
 *
 * Observació curta d'una nota («ha fet la prova amb més temps», «ha copiat»…),
 * per a qualsevol tipus de nota. Es desa al camp `feedback` de la nota, el
 * mateix que ja feien servir les rúbriques: les versions anteriors el conserven.
 */

import React, { useState } from 'react';
import { ModalOverlay } from '../common/ModalOverlay';
import { ModalHeader } from '../common/ModalHeader';
import { PenLine } from '../icons/Icons';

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
  onSave: (text: string) => void;
  onClose: () => void;
}

export const GradeNoteDialog: React.FC<GradeNoteDialogProps> = ({ studentName, activityTitle, initial, onSave, onClose }) => {
  const [text, setText] = useState(initial);
  const add = (phrase: string) =>
    setText(t => {
      const base = t.trim();
      if (!base) return phrase;
      return `${base.replace(/[.\s]*$/, '')}. ${phrase}`.slice(0, NOTE_MAX);
    });
  const save = () => { onSave(text.trim()); onClose(); };

  return (
    <ModalOverlay onClose={onClose} className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4">
      <div data-testid="grade-note-dialog" className="bg-white rounded-2xl shadow-2xl max-w-md w-full overflow-hidden border border-slate-200">
        <ModalHeader icon={PenLine} title="Observació de la nota" subtitle={`${studentName} · ${activityTitle}`} onClose={onClose} />
        <div className="p-5 space-y-3">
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
          <p className="text-xs text-slate-500">Surt a la graella (una «i» al costat de la nota), a la fitxa de l'alumne i, si ho tries, al butlletí. {text.length}/{NOTE_MAX}</p>
        </div>
        <div className="flex items-center justify-between gap-2 px-5 py-4 border-t border-slate-200 bg-slate-50">
          {initial ? (
            <button type="button" onClick={() => { onSave(''); onClose(); }} className="btn btn-ghost btn-sm text-rose-700">Treure l'observació</button>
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
