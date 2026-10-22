/**
 * src/components/reports/PhraseBankModal.tsx
 *
 * Gestió del banc de frases per als comentaris del butlletí: afegir, editar,
 * esborrar i afegir les frases d'exemple. És del docent (no de cap classe) i,
 * amb Google Drive, és el mateix a tots els seus ordinadors (rubric-bank-sync.ts).
 */

import React, { useMemo, useState } from 'react';
import { v4 as uuidv4 } from 'uuid';
import { ModalOverlay } from '../common/ModalOverlay';
import { requestConfirm } from '../common/ConfirmDialog';
import { useToast } from '../common/Toast';
import { X, Plus, Trash2, Edit } from '../icons/Icons';
import { CommentPhrase, SubjectOption } from '../../types/models';
import { nativeDb } from '../../db/native-db';
import { EXAMPLE_PHRASES, PHRASE_LEVELS, groupPhrasesByCategory } from '../../services/reports/comment-phrases';

interface PhraseBankModalProps {
  isOpen: boolean;
  onClose: () => void;
  phrases: CommentPhrase[];
  /** Àrees que es poden triar (les de la classe oberta). */
  subjects: SubjectOption[];
}

type Draft = { id?: string; text: string; area: string; level: string; category: string };
const EMPTY: Draft = { text: '', area: '', level: '', category: '' };

export const PhraseBankModal: React.FC<PhraseBankModalProps> = ({ isOpen, onClose, phrases, subjects }) => {
  const { success } = useToast();
  const [draft, setDraft] = useState<Draft | null>(null);
  const categories = useMemo(() => [...new Set(phrases.map(p => p.category?.trim()).filter(Boolean) as string[])].sort(), [phrases]);
  const groups = useMemo(() => groupPhrasesByCategory(phrases), [phrases]);
  const subjectLabel = (code?: string) => subjects.find(s => s.code === code)?.shortLabel ?? code;

  if (!isOpen) return null;

  const save = async () => {
    if (!draft || !draft.text.trim()) return;
    const now = new Date().toISOString();
    const existing = draft.id ? phrases.find(p => p.id === draft.id) : undefined;
    const phrase: CommentPhrase = {
      ...(existing ?? { id: uuidv4(), createdAt: now }),
      text: draft.text.trim(),
      area: draft.area || undefined,
      level: draft.level || undefined,
      category: draft.category.trim() || undefined,
      updatedAt: now,
      isDeleted: false,
    } as CommentPhrase;
    await nativeDb.put('comment_phrases', phrase);
    setDraft(null);
  };

  const remove = async (p: CommentPhrase) => {
    const ok = await requestConfirm({ title: 'Esborrar aquesta frase?', message: p.text, confirmLabel: 'Esborrar', danger: true });
    if (!ok) return;
    // Marcada com a esborrada: així també s'esborra als altres ordinadors
    await nativeDb.put('comment_phrases', { ...p, isDeleted: true, updatedAt: new Date().toISOString() });
  };

  const addExamples = async () => {
    const have = new Set(phrases.map(p => p.text));
    const now = new Date().toISOString();
    const toAdd = EXAMPLE_PHRASES.filter(e => !have.has(e.text)).map(e => ({ ...e, id: uuidv4(), createdAt: now, updatedAt: now } as CommentPhrase));
    if (toAdd.length > 0) await nativeDb.bulkPut('comment_phrases', toAdd);
    success(toAdd.length > 0 ? `S'han afegit ${toAdd.length} frases d'exemple` : 'Ja tens totes les frases d\'exemple', 'Les pots editar o esborrar.');
  };

  const field = 'w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-xl outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-sky-500';

  return (
    <ModalOverlay onClose={onClose} className="fixed inset-0 z-[110] flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm">
      <div className="bg-white rounded-2xl shadow-2xl max-w-2xl w-full max-h-[90vh] flex flex-col border border-slate-200">
        <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
          <div>
            <h3 id="phrase-bank-title" className="text-lg font-bold text-slate-800">Frases per als comentaris</h3>
            <p className="text-xs text-slate-500">
              Escriu <code className="bg-slate-100 px-1 rounded">{'{nom}'}</code> on vulguis el nom de l'alumne. Si lligues una frase a una àrea o a un nivell, se suggerirà als alumnes que hi encaixin.
            </p>
          </div>
          <button aria-label="Tancar" onClick={onClose} className="p-2 text-slate-500 hover:text-slate-700 rounded-full hover:bg-slate-50">
            <X size={18} />
          </button>
        </div>

        <div className="p-6 overflow-y-auto space-y-4">
          {draft ? (
            <div className="p-4 rounded-2xl border border-sky-200 bg-sky-50/40 space-y-3">
              <label className="block text-xs font-semibold text-slate-700">
                Frase
                <textarea
                  autoFocus
                  rows={3}
                  value={draft.text}
                  onChange={e => setDraft({ ...draft, text: e.target.value })}
                  placeholder="Ex: {nom} ha millorat molt la lectura aquest trimestre."
                  className={`${field} mt-1`}
                />
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <label className="block text-xs font-semibold text-slate-700">
                  Àrea
                  <select value={draft.area} onChange={e => setDraft({ ...draft, area: e.target.value })} className={`${field} mt-1`}>
                    <option value="">Qualsevol àrea</option>
                    {subjects.map(s => <option key={s.code} value={s.code}>{s.label}</option>)}
                  </select>
                </label>
                <label className="block text-xs font-semibold text-slate-700">
                  Nivell
                  <select value={draft.level} onChange={e => setDraft({ ...draft, level: e.target.value })} className={`${field} mt-1`}>
                    <option value="">Qualsevol nivell</option>
                    {PHRASE_LEVELS.map(l => <option key={l} value={l}>{l}</option>)}
                  </select>
                </label>
                <label className="block text-xs font-semibold text-slate-700">
                  Categoria
                  <input
                    list="phrase-categories"
                    value={draft.category}
                    onChange={e => setDraft({ ...draft, category: e.target.value })}
                    placeholder="Ex: Actitud"
                    className={`${field} mt-1`}
                  />
                  <datalist id="phrase-categories">{categories.map(c => <option key={c} value={c} />)}</datalist>
                </label>
              </div>
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setDraft(null)} className="px-4 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-100 rounded-xl">Cancel·lar</button>
                <button
                  type="button"
                  onClick={save}
                  disabled={!draft.text.trim()}
                  className="px-4 py-2 text-sm font-semibold text-white bg-sky-600 hover:bg-sky-700 disabled:opacity-50 rounded-xl"
                >
                  Desar la frase
                </button>
              </div>
            </div>
          ) : (
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setDraft(EMPTY)}
                className="flex items-center gap-1.5 px-4 py-2 text-sm font-semibold text-white bg-sky-600 hover:bg-sky-700 rounded-xl"
              >
                <Plus size={16} /> Nova frase
              </button>
              <button type="button" onClick={addExamples} className="px-4 py-2 text-sm font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-xl">
                Afegir les frases d'exemple
              </button>
            </div>
          )}

          {phrases.length === 0 && !draft && (
            <p className="text-sm text-slate-600">
              Encara no hi ha cap frase. Crea'n una o afegeix les d'exemple per començar (les pots canviar després).
            </p>
          )}

          {groups.map(([category, list]) => (
            <div key={category} className="space-y-1.5">
              <h4 className="text-[11px] font-bold uppercase tracking-wider text-slate-500">{category}</h4>
              <ul className="space-y-1.5">
                {list.map(p => (
                  <li key={p.id} className="flex items-start gap-2 p-2.5 rounded-xl border border-slate-200 bg-white">
                    <div className="flex-1 min-w-0 text-sm text-slate-700">
                      {p.text}
                      {(p.area || p.level) && (
                        <span className="ml-2 inline-block whitespace-nowrap text-[11px] font-semibold text-sky-800 bg-sky-50 border border-sky-200 px-1.5 py-0.5 rounded">
                          {[subjectLabel(p.area), p.level].filter(Boolean).join(' · ')}
                        </span>
                      )}
                    </div>
                    <button
                      type="button"
                      aria-label={`Editar la frase: ${p.text}`}
                      onClick={() => setDraft({ id: p.id, text: p.text, area: p.area ?? '', level: p.level ?? '', category: p.category ?? '' })}
                      className="p-1.5 text-slate-500 hover:text-sky-700 rounded-lg"
                    >
                      <Edit size={15} />
                    </button>
                    <button type="button" aria-label={`Esborrar la frase: ${p.text}`} onClick={() => remove(p)} className="p-1.5 text-slate-500 hover:text-rose-600 rounded-lg">
                      <Trash2 size={15} />
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </div>
    </ModalOverlay>
  );
};
