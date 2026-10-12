/**
 * src/components/structure/ImportStructureModal.tsx
 *
 * Importar l'estructura que ha compartit un altre docent (vegeu
 * ShareStructureModal): des de Google Drive o d'un fitxer, a una classe nova
 * o afegint-la a una classe existent. Les activitats que la classe ja té
 * (mateix títol i trimestre) no es dupliquen.
 */

import React, { useEffect, useRef, useState } from 'react';
import { ModalOverlay } from '../common/ModalOverlay';
import { X, Upload, Cloud, FolderPlus, AlertTriangle } from '../icons/Icons';
import { Activity, Group, getStoredAppSettings } from '../../types/models';
import { nativeDb } from '../../db/native-db';
import { generateUUID } from '../../db/operations';
import { currentAcademicYear } from '../../services/academic-year';
import { pickSharedFiles } from '../../services/gdrive/picker';
import { ClassStructureFile, planStructureImport, settingsForNewClass } from '../../services/structure/class-structure';
import { readSharedStructure, readStructureFromFile } from '../../services/structure/structure-share';

interface ImportStructureModalProps {
  isOpen: boolean;
  onClose: () => void;
  groups: Group[];
  /** Classe oberta: és la proposta per «Afegir a una classe existent». */
  currentGroupId?: string | null;
  /** Hi ha sessió de Google (per oferir el selector de Drive). */
  canUseDrive: boolean;
  onImported: (group: Group, count: number, isNewClass: boolean) => void;
}

const formatDate = (iso: string): string => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString('ca', { day: 'numeric', month: 'long', year: 'numeric' });
};

export const ImportStructureModal: React.FC<ImportStructureModalProps> = ({
  isOpen,
  onClose,
  groups,
  currentGroupId,
  canUseDrive,
  onImported,
}) => {
  const fileInput = useRef<HTMLInputElement>(null);
  const activeGroups = groups.filter(g => !g.isDeleted);
  const [structure, setStructure] = useState<ClassStructureFile | null>(null);
  const [mode, setMode] = useState<'NEW' | 'EXISTING'>('NEW');
  const [name, setName] = useState('');
  const [academicYear, setAcademicYear] = useState('');
  const [targetId, setTargetId] = useState('');
  const [preview, setPreview] = useState<ReturnType<typeof planStructureImport> | null>(null);
  const [busy, setBusy] = useState<'read' | 'save' | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setStructure(null);
    setError(null);
    setPreview(null);
    setMode('NEW');
    setAcademicYear(getStoredAppSettings().defaultAcademicYear || currentAcademicYear());
    // Només en obrir: la llista de classes canvia d'identitat amb cada sincronització
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const ids = activeGroups.map(g => g.id);
    setTargetId(prev => (ids.includes(prev) ? prev : currentGroupId && ids.includes(currentGroupId) ? currentGroupId : ids[0] ?? ''));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, currentGroupId, activeGroups.map(g => g.id).join(',')]);

  // Previsualització per a una classe existent: què s'hi afegirà i què ja hi és
  useEffect(() => {
    if (!structure || mode !== 'EXISTING' || !targetId) { setPreview(null); return; }
    const target = activeGroups.find(g => g.id === targetId);
    // La classe ha desaparegut (esborrada o sincronitzada mentre el modal era obert)
    if (!target) { setPreview(null); return; }
    let cancelled = false;
    setPreview(null);
    nativeDb.queryByIndex<Activity>('activities', 'groupId', targetId)
      .then(list => {
        if (cancelled) return;
        setPreview(planStructureImport({ file: structure, targetGroup: target, targetActivities: list, now: new Date().toISOString(), newId: generateUUID }));
      })
      .catch(err => {
        if (!cancelled) setError((err as Error)?.message ?? 'No s\'han pogut llegir les activitats de la classe.');
      });
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [structure, mode, targetId]);

  if (!isOpen) return null;

  const loaded = (file: ClassStructureFile) => {
    setStructure(file);
    setName(file.sourceName || '');
    setError(null);
  };

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setBusy('read');
    setError(null);
    try {
      loaded(await readStructureFromFile(file));
    } catch (err) {
      setError((err as Error)?.message ?? 'No s\'ha pogut llegir el fitxer.');
    } finally {
      setBusy(null);
    }
  };

  const handleDrive = async () => {
    setError(null);
    try {
      const picked = await pickSharedFiles('Tria l\'estructura de classe que t\'han compartit');
      if (picked.length === 0) return;
      setBusy('read');
      loaded(await readSharedStructure(picked[0].id));
    } catch (err) {
      setError((err as Error)?.message ?? 'No s\'ha pogut obrir el Drive.');
    } finally {
      setBusy(null);
    }
  };

  const handleConfirm = async () => {
    if (!structure) return;
    setBusy('save');
    setError(null);
    try {
      const now = new Date().toISOString();
      if (mode === 'NEW') {
        if (!name.trim()) { setError('Posa un nom a la classe nova.'); return; }
        const settings = settingsForNewClass(structure);
        const group: Group = {
          id: generateUUID(),
          name: name.trim(),
          academicYear: academicYear.trim() || currentAcademicYear(),
          ...settings,
          createdAt: now,
          updatedAt: now,
          isDeleted: false,
        };
        const plan = planStructureImport({ file: structure, targetGroup: group, targetActivities: [], now, newId: generateUUID });
        const finalGroup: Group = plan.subjectsToAdd.length > 0
          ? { ...group, customSubjects: [...(group.customSubjects ?? []), ...plan.subjectsToAdd] }
          : group;
        // Primer les activitats i després la classe: si alguna cosa falla, no queda
        // una classe buida (i les activitats, sense classe, no es veuen ni es sincronitzen)
        await nativeDb.bulkPut('activities', plan.toCreate);
        try {
          await nativeDb.put('groups', finalGroup);
        } catch (err) {
          await Promise.all(plan.toCreate.map(a => nativeDb.delete('activities', a.id).catch(() => undefined)));
          throw err;
        }
        onImported(finalGroup, plan.toCreate.length, true);
      } else {
        const target = (await nativeDb.get<Group>('groups', targetId)) ?? activeGroups.find(g => g.id === targetId);
        if (!target) { setError('Tria una classe.'); return; }
        const fresh = await nativeDb.queryByIndex<Activity>('activities', 'groupId', target.id);
        const plan = planStructureImport({ file: structure, targetGroup: target, targetActivities: fresh, now, newId: generateUUID });
        await nativeDb.bulkPut('activities', plan.toCreate);
        if (plan.subjectsToAdd.length > 0) {
          await nativeDb.put('groups', { ...target, customSubjects: [...(target.customSubjects ?? []), ...plan.subjectsToAdd], updatedAt: now });
        }
        onImported(target, plan.toCreate.length, false);
      }
      onClose();
    } catch (err) {
      console.error('[Estructura] Error en importar:', err);
      setError((err as Error)?.message ?? 'Error desconegut en desar.');
    } finally {
      setBusy(null);
    }
  };

  const subjects = structure
    ? [...new Set(structure.activities.map(a => a.subject).filter(Boolean))].length
    : 0;
  const canConfirm = !!structure && !busy && (mode === 'NEW' ? !!name.trim() : !!targetId && (preview?.toCreate.length ?? 0) > 0);

  return (
    <ModalOverlay onClose={busy ? undefined : onClose}>
      <div className="bg-white rounded-2xl shadow-2xl max-w-lg w-full border border-slate-200 flex flex-col max-h-[90vh]">
        <input ref={fileInput} type="file" accept=".json,application/json" onChange={handleFile} className="hidden" />
        <div className="flex items-center justify-between border-b border-slate-100 p-5 pb-3">
          <div className="flex items-center space-x-2.5 min-w-0">
            <div className="p-2 bg-sky-100 text-sky-700 rounded-xl shrink-0">
              <FolderPlus className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 className="text-base font-bold text-slate-800">Importar l'estructura d'una classe</h3>
              <p className="text-xs text-slate-500 truncate">Activitats i ajustos que t'ha compartit un company. Sense alumnes ni notes.</p>
            </div>
          </div>
          <button type="button" onClick={onClose} disabled={!!busy} className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 cursor-pointer" aria-label="Tancar">
            <X size={18} />
          </button>
        </div>

        <div className="p-5 space-y-4 overflow-y-auto">
          {!structure ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => fileInput.current?.click()}
                disabled={!!busy}
                className="flex flex-col items-center gap-1.5 p-4 rounded-xl border-2 border-dashed border-slate-300 hover:border-sky-400 hover:bg-sky-50 text-slate-700 cursor-pointer disabled:opacity-50"
              >
                <Upload size={22} className="text-sky-600" />
                <span className="text-sm font-bold">Des d'un fitxer</span>
                <span className="text-[11px] text-slate-500">Estructura_….json</span>
              </button>
              <button
                type="button"
                onClick={handleDrive}
                disabled={!canUseDrive || !!busy}
                title={canUseDrive ? undefined : 'Cal iniciar sessió amb Google'}
                className="flex flex-col items-center gap-1.5 p-4 rounded-xl border-2 border-dashed border-slate-300 hover:border-sky-400 hover:bg-sky-50 text-slate-700 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <Cloud size={22} className="text-sky-600" />
                <span className="text-sm font-bold">Des de Google Drive</span>
                <span className="text-[11px] text-slate-500">{canUseDrive ? 'Te l\'han compartit per correu' : 'Cal iniciar sessió'}</span>
              </button>
              {busy === 'read' && <p className="sm:col-span-2 text-xs text-slate-500">Llegint…</p>}
            </div>
          ) : (
            <>
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-sm">
                <p className="font-bold text-slate-800">{structure.sourceName || 'Estructura sense nom'}</p>
                <p className="text-xs text-slate-600">
                  {structure.activities.length === 1 ? '1 activitat' : `${structure.activities.length} activitats`}
                  {subjects > 0 && ` · ${subjects === 1 ? '1 àrea' : `${subjects} àrees`}`}
                  {structure.sharedBy && ` · de ${structure.sharedBy}`}
                  {structure.sharedAt && formatDate(structure.sharedAt) && ` · ${formatDate(structure.sharedAt)}`}
                </p>
                <button type="button" onClick={() => setStructure(null)} disabled={!!busy} className="mt-1 text-xs font-semibold text-sky-700 hover:underline cursor-pointer">
                  Triar un altre fitxer
                </button>
              </div>

              <fieldset className="space-y-2">
                <legend className="text-xs font-semibold text-slate-700 mb-1">On la vols?</legend>
                <label className="flex items-start gap-2.5 p-3 rounded-xl border border-slate-200 cursor-pointer has-[:checked]:border-sky-400 has-[:checked]:bg-sky-50/60">
                  <input type="radio" name="structure-target" checked={mode === 'NEW'} onChange={() => setMode('NEW')} className="mt-1 accent-sky-600" />
                  <span className="flex-1 min-w-0 space-y-2">
                    <span className="block text-sm font-semibold text-slate-800">A una classe nova</span>
                    {mode === 'NEW' && (
                      <span className="grid grid-cols-1 sm:grid-cols-[1fr_8rem] gap-2">
                        <input
                          type="text"
                          aria-label="Nom de la classe nova"
                          placeholder="Ex: 6è B"
                          value={name}
                          onChange={e => setName(e.target.value)}
                          className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-sky-400"
                        />
                        <input
                          type="text"
                          aria-label="Curs acadèmic"
                          value={academicYear}
                          onChange={e => setAcademicYear(e.target.value)}
                          className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-sky-400"
                        />
                      </span>
                    )}
                  </span>
                </label>
                <label className={`flex items-start gap-2.5 p-3 rounded-xl border border-slate-200 has-[:checked]:border-sky-400 has-[:checked]:bg-sky-50/60 ${activeGroups.length === 0 ? 'opacity-50' : 'cursor-pointer'}`}>
                  <input
                    type="radio"
                    name="structure-target"
                    checked={mode === 'EXISTING'}
                    onChange={() => setMode('EXISTING')}
                    disabled={activeGroups.length === 0}
                    className="mt-1 accent-sky-600"
                  />
                  <span className="flex-1 min-w-0 space-y-2">
                    <span className="block text-sm font-semibold text-slate-800">Afegir-la a una classe que ja tinc</span>
                    {mode === 'EXISTING' && (
                      <select
                        aria-label="Classe"
                        value={targetId}
                        onChange={e => setTargetId(e.target.value)}
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-sky-400"
                      >
                        {activeGroups.map(g => (
                          <option key={g.id} value={g.id}>{g.name}{g.academicYear ? ` (${g.academicYear})` : ''}</option>
                        ))}
                      </select>
                    )}
                  </span>
                </label>
              </fieldset>

              {mode === 'NEW' && (
                <p className="text-xs text-slate-600">
                  La classe nova tindrà les mateixes matèries, barem i format dels noms. Després hi podràs importar l'alumnat del GestIB.
                </p>
              )}
              {mode === 'EXISTING' && preview && (
                <div className="space-y-2 text-xs">
                  <p className="text-slate-700">
                    {preview.toCreate.length === 0
                      ? 'Aquesta classe ja té totes aquestes activitats.'
                      : `S'hi afegiran ${preview.toCreate.length === 1 ? '1 activitat' : `${preview.toCreate.length} activitats`} al final de la graella. Les notes que ja hi ha no es toquen.`}
                  </p>
                  {preview.skippedDuplicates.length > 0 && (
                    <div className="flex gap-2 p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-800">
                      <AlertTriangle size={16} className="shrink-0 mt-0.5" />
                      <span>Ja hi són i no es dupliquen: <strong>{preview.skippedDuplicates.join(', ')}</strong>.</span>
                    </div>
                  )}
                  {preview.subjectsToAdd.length > 0 && (
                    <p className="text-slate-600">S'afegiran a la classe les matèries: {preview.subjectsToAdd.map(s => s.label).join(', ')}.</p>
                  )}
                </div>
              )}
            </>
          )}

          {error && <p className="text-xs text-red-600" role="alert">{error}</p>}
        </div>

        <div className="flex justify-end gap-2 border-t border-slate-100 p-4">
          <button type="button" onClick={onClose} disabled={!!busy} className="px-4 py-2 rounded-xl text-sm font-semibold text-slate-600 hover:bg-slate-100 cursor-pointer">
            Cancel·lar
          </button>
          {structure && (
            <button
              type="button"
              onClick={handleConfirm}
              disabled={!canConfirm}
              className="px-4 py-2 rounded-xl text-sm font-bold text-white bg-sky-600 hover:bg-sky-700 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
            >
              {busy === 'save' ? 'Important…' : mode === 'NEW' ? 'Crear la classe' : 'Afegir les activitats'}
            </button>
          )}
        </div>
      </div>
    </ModalOverlay>
  );
};
