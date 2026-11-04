/**
 * src/components/sync/DriveClassesModal.tsx
 *
 * «Classes al teu Google Drive»: mostra les classes de Mestral que hi ha al
 * Drive del docent (pròpies i compartides) i que no són en aquest dispositiu,
 * i les importa amb un clic. És la peça que faltava perquè un ordinador nou
 * recuperi les classes i perquè el co-tutor rebi la classe compartida.
 */

import React, { useEffect, useState } from 'react';
import { ModalOverlay } from '../common/ModalOverlay';
import { Cloud, RefreshCw, X, Users, Check } from '../icons/Icons';
import { DriveClassCandidate, findImportableDriveClasses, importDriveClass, readDriveClassFromFile } from '../../services/gdrive/drive-discovery';
import { pickSharedFiles } from '../../services/gdrive/picker';
import { explainSyncError } from '../../services/gdrive/sync-errors';
import { autoSync } from '../../services/gdrive/auto-sync-instance';
import { useToast } from '../common/Toast';

interface DriveClassesModalProps {
  isOpen: boolean;
  onClose: () => void;
  /** S'han importat classes; l'app selecciona la primera. */
  onImported: (groupIds: string[]) => void;
}

export const DriveClassesModal: React.FC<DriveClassesModalProps> = ({ isOpen, onClose, onImported }) => {
  const [isLoading, setIsLoading] = useState(false);
  const [candidates, setCandidates] = useState<DriveClassCandidate[]>([]);
  const [skipped, setSkipped] = useState<{ name: string; reason: string }[]>([]);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [error, setError] = useState<string | null>(null);
  const [isImporting, setIsImporting] = useState(false);
  const { success } = useToast();

  const load = async () => {
    setIsLoading(true);
    setError(null);
    try {
      const result = await findImportableDriveClasses();
      setCandidates(result.candidates);
      setSkipped(result.skipped);
      setSelected(new Set(result.candidates.map(c => c.file.id)));
    } catch (err) {
      const ex = explainSyncError(err, navigator.onLine);
      setError(`${ex.title}. ${ex.hint}`);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen) void load();
  }, [isOpen]);

  if (!isOpen) return null;

  const toggle = (id: string) =>
    setSelected(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });

  /**
   * Classes que un company t'ha compartit: Google no deixa que l'app les vegi
   * fins que el docent les tria al selector de Drive (vegeu picker.ts).
   */
  const handlePickShared = async () => {
    setError(null);
    try {
      const picked = await pickSharedFiles('Tria el fitxer de la classe (compartit amb tu o teu)', { includeMine: true });
      if (picked.length === 0) return;
      setIsLoading(true);
      const found: DriveClassCandidate[] = [];
      const linked: string[] = [];
      for (const f of picked) {
        const c = await readDriveClassFromFile(f.id, f.name);
        if (c && 'linked' in c) linked.push(c.linked.name);
        else if (c) found.push(c);
      }
      if (linked.length > 0) {
        // Ja eren aquí: queden enllaçades al fitxer compartit i es sincronitzen ara
        success(
          linked.length === 1 ? `«${linked[0]}» ja va amb el fitxer triat` : `${linked.length} classes ja van amb el fitxer triat`,
          'La feina d\'aquest dispositiu s\'hi afegeix ara mateix i veureu tots els mateixos canvis.'
        );
        void autoSync.syncNow();
      }
      if (found.length === 0) {
        if (linked.length === 0) setError('Els fitxers triats no són classes de Mestral.');
        else onClose();
        return;
      }
      setCandidates(prev => [...found, ...prev.filter(p => !found.some(f => f.groupId === p.groupId))]);
      setSelected(prev => new Set([...prev, ...found.map(c => c.file.id)]));
    } catch (err) {
      setError((err as Error)?.message ?? 'No s\'ha pogut obrir el selector de Drive.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleImport = async () => {
    const chosen = candidates.filter(c => selected.has(c.file.id));
    if (chosen.length === 0) return;
    setIsImporting(true);
    setError(null);
    try {
      for (const c of chosen) await importDriveClass(c);
      onImported(chosen.map(c => c.groupId));
      onClose();
    } catch (err) {
      setError((err as Error)?.message ?? "No s'ha pogut importar.");
    } finally {
      setIsImporting(false);
    }
  };

  const formatDate = (iso: string) => {
    const d = new Date(iso);
    return isNaN(d.getTime()) ? '' : d.toLocaleDateString('ca-ES', { day: 'numeric', month: 'short', year: 'numeric' });
  };

  return (
    <ModalOverlay onClose={onClose} className="fixed inset-0 z-[120] flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4">
      <div className="bg-white rounded-3xl shadow-2xl max-w-lg w-full border border-slate-200 overflow-hidden text-slate-800">
        <div className="px-6 py-5 border-b border-slate-100 flex items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="p-2.5 rounded-xl bg-sky-100 text-sky-700 shrink-0">
              <Cloud className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900">Classes al teu Google Drive</h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Classes desades al Drive (teves o compartides) que encara no són en aquest dispositiu.
              </p>
            </div>
          </div>
          <button type="button" onClick={onClose} aria-label="Tancar" className="p-2 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-xl transition">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="px-6 py-4 max-h-[55vh] overflow-y-auto">
          {isLoading ? (
            <div className="flex items-center justify-center gap-2 py-10 text-sm text-slate-500">
              <RefreshCw className="w-4 h-4 animate-spin" /> Consultant el teu Drive...
            </div>
          ) : error ? (
            <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-xs text-rose-800 leading-relaxed">{error}</div>
          ) : candidates.length === 0 ? (
            <div className="py-8 text-center space-y-1">
              <p className="text-sm font-semibold text-slate-700">Res per importar</p>
              <p className="text-xs text-slate-500">Totes les classes del teu Drive ja són en aquest dispositiu.</p>
            </div>
          ) : (
            <ul className="space-y-2">
              {candidates.map(c => {
                const isOn = selected.has(c.file.id);
                return (
                  <li key={c.file.id}>
                    <label className={`flex items-start gap-3 p-3 rounded-2xl border cursor-pointer transition ${isOn ? 'border-sky-300 bg-sky-50/60' : 'border-slate-200 hover:bg-slate-50'}`}>
                      <input type="checkbox" checked={isOn} onChange={() => toggle(c.file.id)} className="mt-1 accent-sky-600" />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-sm text-slate-900 truncate">{c.groupName}</span>
                          <span className="text-[11px] text-slate-500 shrink-0">{c.academicYear}</span>
                        </div>
                        <div className="text-[11px] text-slate-500 mt-0.5">
                          {c.studentCount} alumnes · {c.activityCount} activitats · actualitzada el {formatDate(c.file.modifiedTime)}
                        </div>
                        {c.sharedBy && (
                          <div className="inline-flex items-center gap-1 mt-1.5 px-2 py-0.5 rounded-full bg-sky-100 text-sky-800 text-[11px] font-semibold">
                            <Users className="w-3 h-3" /> Compartida per {c.sharedBy}
                          </div>
                        )}
                      </div>
                    </label>
                  </li>
                );
              })}
            </ul>
          )}

          {!isLoading && (
            <div className="mt-4 p-3 rounded-2xl bg-slate-50 border border-slate-200 text-[11px] text-slate-600 leading-relaxed">
              <strong className="text-slate-800">T'han compartit una classe i no surt aquí?</strong> Per privadesa, Google només
              deixa que Mestral vegi un fitxer compartit després que tu el triïs.{' '}
              <button type="button" onClick={handlePickShared} className="font-bold text-sky-700 hover:text-sky-900 underline">
                Triar la classe al Drive (compartida amb mi o meva)
              </button>
            </div>
          )}

          {!isLoading && skipped.length > 0 && (
            <p className="mt-3 text-[11px] text-slate-400">
              {skipped.length} fitxer(s) del Drive no s'han pogut llegir com a classe de Mestral.
            </p>
          )}
        </div>

        <div className="px-6 py-4 border-t border-slate-100 flex items-center justify-between gap-3 bg-slate-50/60">
          <button type="button" onClick={load} disabled={isLoading} className="text-xs font-semibold text-slate-600 hover:text-slate-900 flex items-center gap-1.5 disabled:opacity-50">
            <RefreshCw className="w-3.5 h-3.5" /> Tornar a consultar
          </button>
          <div className="flex items-center gap-2">
            <button type="button" onClick={onClose} className="px-4 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100 rounded-lg transition">
              Tancar
            </button>
            <button
              type="button"
              onClick={handleImport}
              disabled={isImporting || isLoading || selected.size === 0}
              className="px-4 py-2 text-xs font-bold text-white bg-sky-700 hover:bg-sky-800 rounded-lg shadow-sm transition disabled:opacity-50 flex items-center gap-1.5"
            >
              {isImporting ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
              Importar {selected.size > 0 ? `${selected.size} ${selected.size === 1 ? 'classe' : 'classes'}` : ''}
            </button>
          </div>
        </div>
      </div>
    </ModalOverlay>
  );
};
