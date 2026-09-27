/**
 * src/components/modals/CopyActivitiesModal.tsx
 *
 * Copiar activitats de la classe actual a una altra (5è A → 5è B fan el mateix).
 * Tota la lògica (codis nous, fórmules, dependències, matèries) és a
 * `planActivityCopy`; aquí només es tria què copiar i on, i es desa.
 */

import React, { useEffect, useMemo, useState } from 'react';
import { ModalOverlay } from '../common/ModalOverlay';
import { X, Clipboard, AlertTriangle } from '../icons/Icons';
import { Activity, Group } from '../../types/models';
import { nativeDb } from '../../db/native-db';
import { sortActivityColumns } from '../../services/activities/column-order';
import { copyableActivities, isLikelyDuplicate, planActivityCopy } from '../../services/activities/copy-activities';

interface CopyActivitiesModalProps {
  isOpen: boolean;
  onClose: () => void;
  sourceGroup: Group;
  groups: Group[];
  onCopied: (targetGroup: Group, count: number) => void;
}

const TERMS: { key: Activity['term']; label: string }[] = [
  { key: 'T1', label: '1r trimestre' },
  { key: 'T2', label: '2n trimestre' },
  { key: 'T3', label: '3r trimestre' },
];

const newId = (): string =>
  typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : `act_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;

export const CopyActivitiesModal: React.FC<CopyActivitiesModalProps> = ({
  isOpen,
  onClose,
  sourceGroup,
  groups,
  onCopied,
}) => {
  const targets = useMemo(() => groups.filter(g => g.id !== sourceGroup.id && !g.isDeleted), [groups, sourceGroup.id]);
  const [targetId, setTargetId] = useState<string>('');
  const [sourceActivities, setSourceActivities] = useState<Activity[] | null>(null);
  const [targetActivities, setTargetActivities] = useState<Activity[] | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Només els ids: la llista de classes canvia d'identitat amb qualsevol escriptura
  // (p. ex. una sincronització) i no volem perdre la selecció per això.
  const targetKey = targets.map(t => t.id).join(',');
  useEffect(() => {
    if (!isOpen) return;
    const ids = targetKey ? targetKey.split(',') : [];
    setTargetId(prev => (ids.includes(prev) ? prev : ids[0] ?? ''));
  }, [isOpen, targetKey]);

  // En obrir: activitats de l'origen (totes, també les esborrades, perquè els codis es resolguin igual que a la graella)
  useEffect(() => {
    if (!isOpen) return;
    setError(null);
    setSourceActivities(null);
    let cancelled = false;
    nativeDb.queryByIndex<Activity>('activities', 'groupId', sourceGroup.id).then(list => {
      if (!cancelled) setSourceActivities(list);
    });
    return () => { cancelled = true; };
  }, [isOpen, sourceGroup.id]);

  // Activitats de la classe destí (per als codis nous i per detectar duplicats)
  useEffect(() => {
    if (!isOpen || !targetId) { setTargetActivities(null); return; }
    let cancelled = false;
    setTargetActivities(null);
    nativeDb.queryByIndex<Activity>('activities', 'groupId', targetId).then(list => {
      if (!cancelled) setTargetActivities(list);
    });
    return () => { cancelled = true; };
  }, [isOpen, targetId]);

  const copyable = useMemo(
    () => sortActivityColumns(copyableActivities(sourceActivities ?? [])),
    [sourceActivities]
  );

  const duplicates = useMemo(() => {
    const set = new Set<string>();
    if (!targetActivities) return set;
    for (const a of copyable) if (isLikelyDuplicate(a, targetActivities)) set.add(a.id);
    return set;
  }, [copyable, targetActivities]);

  // Selecció per defecte: tot menys el que ja sembla existir al destí
  useEffect(() => {
    if (!targetActivities) return;
    setSelected(new Set(copyable.filter(a => !duplicates.has(a.id)).map(a => a.id)));
  }, [copyable, duplicates, targetActivities]);

  const targetGroup = targets.find(t => t.id === targetId);

  const plan = useMemo(() => {
    if (!targetGroup || !sourceActivities || !targetActivities || selected.size === 0) return null;
    return planActivityCopy({
      sourceGroup,
      sourceActivities,
      selectedIds: [...selected],
      targetGroup,
      targetActivities,
      now: new Date().toISOString(),
      newId,
    });
  }, [sourceGroup, sourceActivities, selected, targetGroup, targetActivities]);

  if (!isOpen) return null;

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

  const handleConfirm = async () => {
    if (!plan || !targetGroup || plan.toCreate.length === 0) return;
    setIsSaving(true);
    setError(null);
    try {
      // Les ids i codis es generen de nou en desar, per si el destí ha canviat mentre el modal era obert
      const fresh = await nativeDb.queryByIndex<Activity>('activities', 'groupId', targetGroup.id);
      const latestTarget = (await nativeDb.get<Group>('groups', targetGroup.id)) ?? targetGroup;
      const finalPlan = planActivityCopy({
        sourceGroup,
        sourceActivities: sourceActivities ?? [],
        selectedIds: [...selected],
        targetGroup: latestTarget,
        targetActivities: fresh,
        now: new Date().toISOString(),
        newId,
      });
      await nativeDb.bulkPut('activities', finalPlan.toCreate);
      if (finalPlan.subjectsToAdd.length > 0) {
        await nativeDb.put('groups', {
          ...latestTarget,
          customSubjects: [...(latestTarget.customSubjects ?? []), ...finalPlan.subjectsToAdd],
          updatedAt: new Date().toISOString(),
        });
      }
      onCopied(latestTarget, finalPlan.toCreate.length);
      onClose();
    } catch (err: any) {
      console.error('[CopyActivities] Error en copiar:', err);
      setError(err?.message ?? 'Error desconegut en desar les activitats.');
    } finally {
      setIsSaving(false);
    }
  };

  const count = plan?.toCreate.length ?? 0;
  const isLoading = !sourceActivities || (!!targetId && !targetActivities);

  return (
    <ModalOverlay onClose={isSaving ? undefined : onClose}>
      <div className="bg-white rounded-2xl shadow-2xl max-w-lg w-full border border-slate-200 flex flex-col max-h-[90vh]">
        <div className="flex items-center justify-between border-b border-slate-100 p-5 pb-3">
          <div className="flex items-center space-x-2.5 min-w-0">
            <div className="p-2 bg-sky-100 text-sky-700 rounded-xl shrink-0">
              <Clipboard className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 className="text-base font-bold text-slate-800">Copiar activitats a una altra classe</h3>
              <p className="text-xs text-slate-500 truncate">Des de {sourceGroup.name}. Les notes i l'assistència no es copien.</p>
            </div>
          </div>
          <button type="button" onClick={onClose} disabled={isSaving} className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 cursor-pointer" aria-label="Tancar">
            <X size={18} />
          </button>
        </div>

        <div className="p-5 space-y-4 overflow-y-auto">
          <label className="block">
            <span className="block text-xs font-semibold text-slate-700 mb-1">Classe destí</span>
            <select
              value={targetId}
              onChange={e => setTargetId(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-sky-400"
            >
              {targets.map(t => (
                <option key={t.id} value={t.id}>{t.name}{t.academicYear ? ` (${t.academicYear})` : ''}</option>
              ))}
            </select>
          </label>

          {isLoading ? (
            <p className="text-sm text-slate-500">Carregant activitats…</p>
          ) : copyable.length === 0 ? (
            <p className="text-sm text-slate-500">Aquesta classe no té activitats per copiar.</p>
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
                            <span className="min-w-0 flex-1">
                              <span className="block text-sm text-slate-800 truncate">{a.title}</span>
                              {duplicates.has(a.id) && (
                                <span className="block text-[11px] text-amber-700">Sembla que ja hi és a la classe destí</span>
                              )}
                            </span>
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

          {plan && plan.addedDependencies.length > 0 && (
            <div className="flex gap-2 p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-800">
              <AlertTriangle size={16} className="shrink-0 mt-0.5" />
              <span>
                També es copiaran perquè les fa servir una nota combinada: <strong>{plan.addedDependencies.join(', ')}</strong>.
              </span>
            </div>
          )}
          {plan && plan.linkedToExisting.length > 0 && (
            <p className="p-3 rounded-xl bg-sky-50 border border-sky-200 text-xs text-sky-900">
              La nota combinada farà servir les que ja hi ha a la classe destí (no es dupliquen):{' '}
              <strong>{plan.linkedToExisting.map(l => `${l.title.trim()} (${l.code})`).join(', ')}</strong>.
            </p>
          )}
          {plan && plan.subjectsToAdd.length > 0 && (
            <p className="text-xs text-slate-600">
              S'afegiran a la classe destí les matèries: {plan.subjectsToAdd.map(s => s.label).join(', ')}.
            </p>
          )}
          {error && <p className="text-xs text-red-600" role="alert">No s'han pogut copiar: {error}</p>}
        </div>

        <div className="flex justify-end gap-2 border-t border-slate-100 p-4">
          <button type="button" onClick={onClose} disabled={isSaving} className="px-4 py-2 rounded-xl text-sm font-semibold text-slate-600 hover:bg-slate-100 cursor-pointer">
            Cancel·lar
          </button>
          <button
            type="button"
            onClick={handleConfirm}
            disabled={count === 0 || isSaving}
            className="px-4 py-2 rounded-xl text-sm font-bold text-white bg-sky-600 hover:bg-sky-700 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
          >
            {isSaving ? 'Copiant…' : count === 1 ? 'Copiar 1 activitat' : `Copiar ${count} activitats`}
          </button>
        </div>
      </div>
    </ModalOverlay>
  );
};
