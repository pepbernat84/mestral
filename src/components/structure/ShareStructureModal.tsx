/**
 * src/components/structure/ShareStructureModal.tsx
 *
 * Compartir l'estructura de la classe actual (activitats, rúbriques, fórmules,
 * pesos, colors i ajustos) amb un altre docent, SENSE dades de l'alumnat.
 * Per Google Drive (si hi ha sessió) o descarregant el fitxer.
 */

import React, { useEffect, useMemo, useState } from 'react';
import { ModalOverlay } from '../common/ModalOverlay';
import { useToast } from '../common/Toast';
import { X, Handshake, Download, Check, AlertTriangle } from '../icons/Icons';
import { Activity, Group } from '../../types/models';
import { nativeDb } from '../../db/native-db';
import { sortActivityColumns } from '../../services/activities/column-order';
import { copyableActivities } from '../../services/activities/copy-activities';
import { buildClassStructure } from '../../services/structure/class-structure';
import { downloadStructure, shareStructure } from '../../services/structure/structure-share';
import { isValidEmail } from '../../services/rubrics/rubric-share-format';
import { explainSyncError } from '../../services/gdrive/sync-errors';

interface ShareStructureModalProps {
  isOpen: boolean;
  onClose: () => void;
  group: Group;
  /** Correu de la sessió de Google; sense, només es pot descarregar el fitxer. */
  currentUserEmail?: string;
}

const TERMS: { key: Activity['term']; label: string }[] = [
  { key: 'T1', label: '1r trimestre' },
  { key: 'T2', label: '2n trimestre' },
  { key: 'T3', label: '3r trimestre' },
];

export const ShareStructureModal: React.FC<ShareStructureModalProps> = ({ isOpen, onClose, group, currentUserEmail }) => {
  const { success, error: toastError } = useToast();
  const [activities, setActivities] = useState<Activity[] | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState<'drive' | 'file' | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setActivities(null);
    setError(null);
    let cancelled = false;
    nativeDb.queryByIndex<Activity>('activities', 'groupId', group.id).then(list => {
      if (cancelled) return;
      setActivities(list);
      setSelected(new Set(copyableActivities(list).map(a => a.id)));
    });
    return () => { cancelled = true; };
  }, [isOpen, group.id]);

  const copyable = useMemo(() => sortActivityColumns(copyableActivities(activities ?? [])), [activities]);

  const structure = useMemo(() => {
    if (!activities || selected.size === 0) return null;
    return buildClassStructure({
      group,
      activities,
      selectedIds: [...selected],
      sharedBy: currentUserEmail ?? '',
      now: new Date().toISOString(),
    });
  }, [activities, selected, group, currentUserEmail]);

  if (!isOpen) return null;

  const addedByFormula = structure ? structure.activities.length - selected.size : 0;
  const toggle = (id: string) =>
    setSelected(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  const toggleTerm = (ids: string[], on: boolean) =>
    setSelected(prev => {
      const next = new Set(prev);
      for (const id of ids) { if (on) next.add(id); else next.delete(id); }
      return next;
    });

  const handleDrive = async () => {
    if (!structure || busy) return;
    if (!isValidEmail(email)) { setError(`«${email.trim()}» no té forma de correu.`); return; }
    setBusy('drive');
    setError(null);
    try {
      await shareStructure(structure, email);
      success('Estructura compartida', `${email.trim()} ja hi té accés. Google li enviarà un correu.`);
      setEmail('');
      onClose();
    } catch (err) {
      const ex = explainSyncError(err, navigator.onLine);
      setError(ex.kind === 'UNKNOWN' ? (err as Error)?.message || 'Error desconegut.' : `${ex.title}. ${ex.hint}`);
    } finally {
      setBusy(null);
    }
  };

  const handleDownload = async () => {
    if (!structure || busy) return;
    setBusy('file');
    setError(null);
    try {
      await downloadStructure(structure);
      success('Fitxer preparat', 'Envia\'l al company o companya. L\'ha d\'obrir a Mestral → «Importar estructura».');
    } catch (err) {
      toastError('No s\'ha pogut desar el fitxer', (err as Error)?.message ?? '');
    } finally {
      setBusy(null);
    }
  };

  const count = structure?.activities.length ?? 0;

  return (
    <ModalOverlay onClose={busy ? undefined : onClose}>
      <div className="bg-white rounded-2xl shadow-2xl max-w-lg w-full border border-slate-200 flex flex-col max-h-[90vh]">
        <div className="flex items-center justify-between border-b border-slate-100 p-5 pb-3">
          <div className="flex items-center space-x-2.5 min-w-0">
            <div className="p-2 bg-sky-100 text-sky-700 rounded-xl shrink-0">
              <Handshake className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 className="text-base font-bold text-slate-800">Compartir l'estructura de la classe</h3>
              <p className="text-xs text-slate-500 truncate">{group.name}: perquè un company la faci servir a la seva classe.</p>
            </div>
          </div>
          <button type="button" onClick={onClose} disabled={!!busy} className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 cursor-pointer" aria-label="Tancar">
            <X size={18} />
          </button>
        </div>

        <div className="p-5 space-y-4 overflow-y-auto">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
            <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900">
              <p className="font-bold mb-1">S'envia</p>
              <p>Activitats amb rúbriques, fórmules, pesos, colors i títols curts. Matèries pròpies, barem i format dels noms.</p>
            </div>
            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-slate-700">
              <p className="font-bold mb-1">No s'envia</p>
              <p>Cap dada de l'alumnat: ni alumnes, ni notes, ni observacions, ni assistència, ni fotos, ni plànol, ni equips.</p>
            </div>
          </div>

          {!activities ? (
            <p className="text-sm text-slate-500">Carregant activitats…</p>
          ) : copyable.length === 0 ? (
            <p className="text-sm text-slate-500">Aquesta classe encara no té activitats per compartir.</p>
          ) : (
            <div className="space-y-3">
              {TERMS.map(({ key, label }) => {
                const items = copyable.filter(a => a.term === key);
                if (items.length === 0) return null;
                const ids = items.map(a => a.id);
                const allOn = ids.every(id => selected.has(id));
                return (
                  <fieldset key={key} className="border border-slate-200 rounded-xl">
                    <legend className="sr-only">{label}</legend>
                    <div className="flex items-center justify-between px-3 py-2 bg-slate-50 rounded-t-xl border-b border-slate-200">
                      <span className="text-xs font-bold uppercase tracking-wide text-slate-600">{label}</span>
                      <button type="button" onClick={() => toggleTerm(ids, !allOn)} className="text-xs font-semibold text-sky-700 hover:underline cursor-pointer">
                        {allOn ? 'Desmarcar-les totes' : 'Marcar-les totes'}
                      </button>
                    </div>
                    <ul className="divide-y divide-slate-100">
                      {items.map(a => (
                        <li key={a.id}>
                          <label className="flex items-start gap-2.5 px-3 py-2 cursor-pointer hover:bg-slate-50">
                            <input type="checkbox" checked={selected.has(a.id)} onChange={() => toggle(a.id)} className="mt-0.5 accent-sky-600" />
                            <span className="min-w-0 flex-1 text-sm text-slate-800 truncate">{a.title}</span>
                            {a.code && <span className="text-[11px] font-mono text-slate-400 shrink-0">{a.code}</span>}
                          </label>
                        </li>
                      ))}
                    </ul>
                  </fieldset>
                );
              })}
            </div>
          )}

          {addedByFormula > 0 && (
            <div className="flex gap-2 p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-800">
              <AlertTriangle size={16} className="shrink-0 mt-0.5" />
              <span>
                S'hi afegeixen {addedByFormula === 1 ? '1 activitat' : `${addedByFormula} activitats`} més perquè les fa servir una nota combinada triada.
              </span>
            </div>
          )}

          {currentUserEmail ? (
            <div className="space-y-1.5">
              <label htmlFor="share-structure-email" className="block text-xs font-semibold text-slate-700">Enviar per Google Drive</label>
              <div className="flex gap-2">
                <input
                  id="share-structure-email"
                  type="email"
                  inputMode="email"
                  autoComplete="email"
                  placeholder="nom@educaib.eu"
                  value={email}
                  onChange={e => setEmail(e.target.value)}
                  onKeyDown={e => { if (e.key === 'Enter' && email.trim() && structure && !busy) handleDrive(); }}
                  className="flex-1 min-w-0 px-3 py-2 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-sky-400"
                />
                <button
                  type="button"
                  onClick={handleDrive}
                  disabled={!structure || !email.trim() || !!busy}
                  className="px-4 py-2 rounded-xl text-sm font-bold text-white bg-sky-600 hover:bg-sky-700 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer shrink-0"
                >
                  {busy === 'drive' ? 'Enviant…' : 'Enviar'}
                </button>
              </div>
              <p className="text-[11px] text-slate-500">
                Rebrà un correu de Google. A Mestral l'obrirà amb «Importar estructura» → «Des de Google Drive».
              </p>
            </div>
          ) : (
            <p className="text-xs text-slate-500">
              Sense sessió de Google: descarrega el fitxer i envia'l per correu o com vulguis.
            </p>
          )}

          {error && <p className="text-xs text-red-600" role="alert">{error}</p>}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 p-4">
          <span className="text-xs text-slate-500 flex items-center gap-1">
            {count > 0 && <><Check size={14} className="text-emerald-600" /> {count === 1 ? '1 activitat' : `${count} activitats`}</>}
          </span>
          <div className="flex gap-2">
            <button type="button" onClick={onClose} disabled={!!busy} className="px-4 py-2 rounded-xl text-sm font-semibold text-slate-600 hover:bg-slate-100 cursor-pointer">
              Tancar
            </button>
            <button
              type="button"
              onClick={handleDownload}
              disabled={!structure || !!busy}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-sm font-bold text-sky-700 bg-sky-50 border border-sky-200 hover:bg-sky-100 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
            >
              <Download size={15} /> {busy === 'file' ? 'Preparant…' : 'Descarregar fitxer'}
            </button>
          </div>
        </div>
      </div>
    </ModalOverlay>
  );
};
