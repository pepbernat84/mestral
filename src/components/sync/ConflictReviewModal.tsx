/**
 * src/components/sync/ConflictReviewModal.tsx
 *
 * Revisió dels canvis que la sincronització ha sobreescrit.
 *
 * Quan dos docents editen la mateixa nota entre dues sincronitzacions, guanya
 * l'edició més recent. Aquesta finestra mostra què s'ha descartat i permet
 * recuperar-ho amb un clic, en lloc de perdre-ho en silenci.
 */

import React, { useState } from 'react';
import { ModalOverlay } from '../common/ModalOverlay';
import { AlertTriangle, RefreshCw, CheckCircle, X } from '../icons/Icons';
import { nativeDb } from '../../db/native-db';
import { Grade } from '../../types/models';
import { restoredEntity } from '../../services/gdrive/conflict-restore';
import {
  ConflictLogEntry,
  markConflictResolved,
  clearResolvedConflicts,
} from '../../services/gdrive/conflict-log';

const STORE_BY_ENTITY_TYPE: Record<ConflictLogEntry['entityType'], string> = {
  group: 'groups',
  student: 'students',
  activity: 'activities',
  grade: 'grades',
};

interface ConflictReviewModalProps {
  isOpen: boolean;
  onClose: () => void;
  conflicts: ConflictLogEntry[];
}

function formatMoment(iso: string): string {
  const d = new Date(iso);
  if (isNaN(d.getTime())) return iso;
  return d.toLocaleString('ca-ES', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
}

export const ConflictReviewModal: React.FC<ConflictReviewModalProps> = ({
  isOpen,
  onClose,
  conflicts,
}) => {
  const [busyId, setBusyId] = useState<string | null>(null);
  const [errorText, setErrorText] = useState<string | null>(null);

  if (!isOpen) return null;

  const pending = conflicts.filter(c => !c.resolved);

  /** Torna a aplicar la versió descartada amb una marca de temps nova, perquè guanyi. */
  const handleRestore = async (entry: ConflictLogEntry) => {
    setBusyId(entry.id);
    setErrorText(null);
    try {
      const item = entry.discardedItem as { id: string } & Record<string, unknown>;
      if (!item || typeof item !== 'object' || !item.id) {
        throw new Error('La versió desada no es pot recuperar.');
      }
      const restoredAt = new Date().toISOString();
      if (entry.entityType === 'grade') {
        // La nota descartada pot dur un id diferent del registre que ara ocupa
        // la cel·la (dos dispositius la van crear per separat). Un put directe
        // xocaria amb l'índex únic `student_activity`: es reaprofita el registre
        // existent de la cel·la i només s'hi torna a posar el valor.
        const grade = item as unknown as Grade;
        // (si el conflicte era només en un camp —la nota o el comentari—, només aquell)
        const only = entry.fields && entry.fields.length > 0 ? new Set(entry.fields) : null;
        await nativeDb.upsertGrade(grade.studentId, grade.activityId, existing => ({
          ...(existing ?? grade),
          ...(!existing || !only || only.has('value') ? { value: grade.value } : {}),
          ...(!existing || !only || only.has('feedback') ? { feedback: grade.feedback } : {}),
          updatedAt: restoredAt,
          updatedBy: grade.updatedBy,
          isDeleted: false,
        }));
      } else {
        // Damunt de l'element tal com és ara, i només els camps on s'havia perdut
        // alguna cosa (conflict-restore.ts): no es toca la foto de l'alumne, ni
        // l'enllaç de la classe amb Drive, ni el que l'altre docent ha canviat a part.
        const store = STORE_BY_ENTITY_TYPE[entry.entityType];
        const current = await nativeDb.get<Record<string, unknown>>(store, item.id);
        await nativeDb.put(store, restoredEntity(entry.entityType, current, item, entry.fields, restoredAt) as { id: string });
      }
      markConflictResolved(entry.id);
    } catch (err: any) {
      setErrorText(err?.message || 'No s\'ha pogut restaurar aquesta versió.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <ModalOverlay onClose={onClose} className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4">
      <div className="bg-white rounded-2xl shadow-2xl max-w-2xl w-full max-h-[88vh] flex flex-col overflow-hidden border border-slate-200 text-slate-800">
        {/* Capçalera */}
        <div className="px-6 py-4 border-b border-slate-100 flex items-start justify-between bg-amber-50">
          <div className="flex items-start space-x-3">
            <div className="p-2 bg-amber-100 text-amber-700 rounded-xl shrink-0">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900">Canvis sobreescrits per la sincronització</h3>
              <p className="text-[11px] text-slate-600 mt-0.5 leading-relaxed max-w-md">
                Aquestes dades s'havien editat als dos llocs alhora. S'ha conservat l'edició
                més recent, però aquí tens la versió descartada per si la vols recuperar.
              </p>
            </div>
          </div>
          <button aria-label="Tancar" onClick={onClose} className="text-slate-500 hover:text-slate-600 cursor-pointer shrink-0">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Llista */}
        <div className="flex-1 overflow-y-auto p-4 space-y-2.5 text-xs">
          {errorText && (
            <div className="p-2.5 bg-rose-50 border border-rose-200 rounded-xl text-rose-800 font-medium">
              {errorText}
            </div>
          )}

          {pending.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12 text-center text-slate-500">
              <CheckCircle className="w-8 h-8 text-emerald-500 mb-2" />
              <p className="font-bold text-slate-700 text-sm">Cap conflicte pendent</p>
              <p className="text-[11px] mt-1">Totes les versions estan revisades.</p>
            </div>
          ) : (
            pending.map(entry => (
              <div key={entry.id} className="p-3 bg-white border border-slate-200 rounded-xl shadow-2xs space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-slate-800 truncate">{entry.entityName}</span>
                  <span className="text-[11px] text-slate-500 shrink-0">{formatMoment(entry.detectedAt)}</span>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div className="p-2 bg-emerald-50 border border-emerald-200 rounded-lg">
                    <div className="text-[11px] font-bold text-emerald-700 uppercase tracking-wide mb-0.5">
                      S'ha conservat
                    </div>
                    <div className="font-mono font-bold text-emerald-900 text-sm truncate">{entry.keptSummary}</div>
                    <div className="text-[11px] text-emerald-700/80 mt-0.5 truncate">
                      {formatMoment(entry.keptUpdatedAt)}
                      {entry.keptBy ? ` · ${entry.keptBy}` : ''}
                    </div>
                  </div>

                  <div className="p-2 bg-slate-50 border border-slate-200 rounded-lg">
                    <div className="text-[11px] font-bold text-slate-500 uppercase tracking-wide mb-0.5">
                      {entry.discardedWasLocal ? 'La teva versió (descartada)' : 'Versió descartada'}
                    </div>
                    <div className="font-mono font-bold text-slate-700 text-sm truncate line-through decoration-slate-400">
                      {entry.discardedSummary}
                    </div>
                    <div className="text-[11px] text-slate-500 mt-0.5 truncate">
                      {formatMoment(entry.discardedUpdatedAt)}
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-end gap-2 pt-0.5">
                  <button
                    type="button"
                    onClick={() => markConflictResolved(entry.id)}
                    className="px-3 py-1.5 text-[11px] font-semibold text-slate-600 hover:bg-slate-100 rounded-lg transition cursor-pointer"
                  >
                    Mantenir la versió conservada
                  </button>
                  <button
                    type="button"
                    disabled={busyId === entry.id}
                    onClick={() => handleRestore(entry)}
                    className="px-3 py-1.5 text-[11px] font-bold text-white bg-sky-600 hover:bg-sky-700 disabled:opacity-60 rounded-lg shadow-sm transition flex items-center gap-1.5 cursor-pointer"
                  >
                    {busyId === entry.id
                      ? <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                      : <RefreshCw className="w-3.5 h-3.5" />}
                    <span>Restaurar aquesta versió</span>
                  </button>
                </div>
              </div>
            ))
          )}
        </div>

        {/* Peu */}
        <div className="px-5 py-3 border-t border-slate-100 bg-slate-50 flex items-center justify-between">
          <span className="text-[11px] text-slate-500 font-medium">
            {pending.length} pendent{pending.length === 1 ? '' : 's'} de revisar
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={clearResolvedConflicts}
              className="px-3 py-1.5 text-[11px] font-medium text-slate-500 hover:bg-slate-200 rounded-lg transition cursor-pointer"
            >
              Netejar els ja revisats
            </button>
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-1.5 text-[11px] font-bold text-white bg-slate-800 hover:bg-slate-900 rounded-lg transition cursor-pointer"
            >
              Tancar
            </button>
          </div>
        </div>
      </div>
    </ModalOverlay>
  );
};
