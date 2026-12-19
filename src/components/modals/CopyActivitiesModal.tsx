/**
 * src/components/modals/CopyActivitiesModal.tsx
 *
 * Copiar activitats de la classe actual a una o més classes alhora (5è A → 5è B,
 * o l'especialista que fa la mateixa prova a sis grups). Tota la lògica (codis
 * nous, fórmules, dependències, matèries, què ja hi és) és a
 * `planMultiClassCopy`; aquí només es tria què copiar i on, i es desa.
 */

import React, { useEffect, useMemo, useState } from 'react';
import { ModalOverlay } from '../common/ModalOverlay';
import { ModalHeader } from '../common/ModalHeader';
import { Clipboard, AlertTriangle } from '../icons/Icons';
import { Activity, Group } from '../../types/models';
import { nativeDb } from '../../db/native-db';
import { generateUUID } from '../../db/operations';
import { sortActivityColumns } from '../../services/activities/column-order';
import { copyableActivities, isLikelyDuplicate, planMultiClassCopy } from '../../services/activities/copy-activities';

interface CopyActivitiesModalProps {
  isOpen: boolean;
  onClose: () => void;
  sourceGroup: Group;
  groups: Group[];
  /** Activitats marcades en obrir (des del menú d'una columna); si no, totes. */
  initialActivityIds?: string[];
  onCopied: (results: { group: Group; count: number }[]) => void;
}

const TERMS: { key: Activity['term']; label: string }[] = [
  { key: 'T1', label: '1r trimestre' },
  { key: 'T2', label: '2n trimestre' },
  { key: 'T3', label: '3r trimestre' },
];

export const CopyActivitiesModal: React.FC<CopyActivitiesModalProps> = ({
  isOpen,
  onClose,
  sourceGroup,
  groups,
  initialActivityIds,
  onCopied,
}) => {
  // Les classes del mateix curs primer
  const targets = useMemo(
    () => groups
      .filter(g => g.id !== sourceGroup.id && !g.isDeleted)
      .sort((a, b) =>
        Number(b.academicYear === sourceGroup.academicYear) - Number(a.academicYear === sourceGroup.academicYear)
        || a.name.localeCompare(b.name, 'ca', { numeric: true })),
    [groups, sourceGroup.id, sourceGroup.academicYear]
  );
  const [targetIds, setTargetIds] = useState<Set<string>>(new Set());
  const [sourceActivities, setSourceActivities] = useState<Activity[] | null>(null);
  /** Activitats de cada classe destí (per als codis nous i per veure què ja hi és). */
  const [targetActivities, setTargetActivities] = useState<Map<string, Activity[]>>(new Map());
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [skipDuplicates, setSkipDuplicates] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Només els ids: la llista de classes canvia d'identitat amb qualsevol escriptura
  // (p. ex. una sincronització) i no volem perdre la selecció per això.
  const targetKey = targets.map(t => t.id).join(',');
  useEffect(() => {
    if (!isOpen) return;
    const ids = targetKey ? targetKey.split(',') : [];
    // Si només n'hi ha una, ja ve marcada
    setTargetIds(prev => {
      const kept = new Set([...prev].filter(id => ids.includes(id)));
      if (kept.size === 0 && ids.length === 1) kept.add(ids[0]);
      return kept;
    });
  }, [isOpen, targetKey]);

  // En obrir: activitats de l'origen (totes, també les esborrades, perquè els codis es resolguin igual que a la graella)
  const initialKey = (initialActivityIds ?? []).join(',');
  useEffect(() => {
    if (!isOpen) return;
    setError(null);
    setSourceActivities(null);
    let cancelled = false;
    nativeDb.queryByIndex<Activity>('activities', 'groupId', sourceGroup.id).then(list => {
      if (cancelled) return;
      setSourceActivities(list);
      const copyable = copyableActivities(list);
      const initial = initialKey ? initialKey.split(',') : null;
      setSelected(new Set(copyable.filter(a => !initial || initial.includes(a.id)).map(a => a.id)));
    });
    return () => { cancelled = true; };
  }, [isOpen, sourceGroup.id, initialKey]);

  // Activitats de les classes destí que encara no s'han llegit
  const targetIdsKey = [...targetIds].sort().join(',');
  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;
    const missing = [...targetIds].filter(id => !targetActivities.has(id));
    if (missing.length === 0) return;
    Promise.all(missing.map(id => nativeDb.queryByIndex<Activity>('activities', 'groupId', id).then(list => [id, list] as const)))
      .then(pairs => {
        if (cancelled) return;
        setTargetActivities(prev => {
          const next = new Map(prev);
          for (const [id, list] of pairs) next.set(id, list);
          return next;
        });
      });
    return () => { cancelled = true; };
  }, [isOpen, targetIdsKey]); // eslint-disable-line react-hooks/exhaustive-deps

  // En tancar, s'oblida el que s'havia llegit (al tornar-hi pot haver canviat)
  useEffect(() => { if (!isOpen) setTargetActivities(new Map()); }, [isOpen]);

  const copyable = useMemo(
    () => sortActivityColumns(copyableActivities(sourceActivities ?? [])),
    [sourceActivities]
  );

  const chosenTargets = targets.filter(t => targetIds.has(t.id));
  const loadedTargets = chosenTargets.filter(t => targetActivities.has(t.id));

  /** Per a cada activitat, les classes triades on ja sembla que hi és. */
  const alreadyIn = useMemo(() => {
    const map = new Map<string, string[]>();
    for (const a of copyable) {
      const where = loadedTargets.filter(t => isLikelyDuplicate(a, targetActivities.get(t.id)!)).map(t => t.name);
      if (where.length > 0) map.set(a.id, where);
    }
    return map;
  }, [copyable, loadedTargets, targetActivities]); // eslint-disable-line react-hooks/exhaustive-deps

  const plans = useMemo(() => {
    if (!sourceActivities || selected.size === 0 || loadedTargets.length === 0 || loadedTargets.length < chosenTargets.length) return null;
    return planMultiClassCopy({
      sourceGroup,
      sourceActivities,
      selectedIds: [...selected],
      targets: loadedTargets.map(t => ({ group: t, activities: targetActivities.get(t.id)! })),
      skipDuplicates,
      now: new Date().toISOString(),
      newId: generateUUID,
    });
  }, [sourceGroup, sourceActivities, selected, loadedTargets, chosenTargets.length, targetActivities, skipDuplicates]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!isOpen) return null;

  const toggleTarget = (id: string) =>
    setTargetIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });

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
    if (!plans || !sourceActivities) return;
    setIsSaving(true);
    setError(null);
    const results: { group: Group; count: number }[] = [];
    try {
      // Les ids i codis es tornen a calcular en desar, per si una classe ha canviat mentre la finestra era oberta
      for (const t of chosenTargets) {
        const fresh = await nativeDb.queryByIndex<Activity>('activities', 'groupId', t.id);
        const latest = (await nativeDb.get<Group>('groups', t.id)) ?? t;
        const [{ plan }] = planMultiClassCopy({
          sourceGroup,
          sourceActivities,
          selectedIds: [...selected],
          targets: [{ group: latest, activities: fresh }],
          skipDuplicates,
          now: new Date().toISOString(),
          newId: generateUUID,
        });
        if (plan.toCreate.length === 0) continue;
        await nativeDb.bulkPut('activities', plan.toCreate);
        if (plan.subjectsToAdd.length > 0) {
          await nativeDb.put('groups', {
            ...latest,
            customSubjects: [...(latest.customSubjects ?? []), ...plan.subjectsToAdd],
            updatedAt: new Date().toISOString(),
          });
        }
        results.push({ group: latest, count: plan.toCreate.length });
      }
      onCopied(results);
      onClose();
    } catch (err: any) {
      console.error('[CopyActivities] Error en copiar:', err);
      const done = results.length > 0 ? ` (ja s'han copiat a ${results.map(r => r.group.name).join(', ')})` : '';
      setError((err?.message ?? 'Error desconegut en desar les activitats.') + done);
      if (results.length > 0) onCopied(results);
    } finally {
      setIsSaving(false);
    }
  };

  const total = plans?.reduce((n, p) => n + p.plan.toCreate.length, 0) ?? 0;
  const classesWithCopies = plans?.filter(p => p.plan.toCreate.length > 0).length ?? 0;
  const isLoading = !sourceActivities || loadedTargets.length < chosenTargets.length;
  const deps = [...new Set(plans?.flatMap(p => p.plan.addedDependencies) ?? [])];
  const linked = plans?.filter(p => p.plan.linkedToExisting.length > 0) ?? [];
  const subjects = plans?.filter(p => p.plan.subjectsToAdd.length > 0) ?? [];

  const buttonLabel = isSaving ? 'Copiant…'
    : chosenTargets.length === 0 ? 'Tria una classe'
    : total === 0 ? 'Res a copiar'
    : classesWithCopies <= 1 ? (total === 1 ? 'Copiar 1 activitat' : `Copiar ${total} activitats`)
    : `Copiar a ${classesWithCopies} classes`;

  return (
    <ModalOverlay onClose={isSaving ? undefined : onClose}>
      <div className="bg-white rounded-2xl shadow-2xl max-w-lg w-full border border-slate-200 flex flex-col max-h-[90vh]" data-testid="copy-activities">
        <ModalHeader title="Copiar activitats a altres classes" subtitle={<>Des de {sourceGroup.name}. Les notes i l'assistència no es copien.</>} icon={Clipboard} onClose={onClose} closeDisabled={isSaving} />

        <div className="p-5 space-y-4 overflow-y-auto">
          <fieldset>
            <legend className="flex w-full items-center justify-between text-xs font-semibold text-slate-700 mb-1.5">
              <span>A quines classes</span>
              {targets.length > 1 && (
                <button
                  type="button"
                  onClick={() => setTargetIds(targetIds.size === targets.length ? new Set() : new Set(targets.map(t => t.id)))}
                  className="text-xs font-semibold text-sky-700 hover:underline"
                >
                  {targetIds.size === targets.length ? 'Desmarcar-les totes' : 'Marcar-les totes'}
                </button>
              )}
            </legend>
            <div className="flex flex-wrap gap-1.5" role="group" aria-label="Classes destí">
              {targets.map(t => {
                const on = targetIds.has(t.id);
                return (
                  <button
                    key={t.id}
                    type="button"
                    aria-pressed={on}
                    onClick={() => toggleTarget(t.id)}
                    className={`h-9 px-3 rounded-full border text-sm font-semibold transition ${on ? 'bg-sky-600 text-white border-sky-600' : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'}`}
                  >
                    {t.name}
                    {t.academicYear && t.academicYear !== sourceGroup.academicYear && <span className="font-normal opacity-80"> · {t.academicYear}</span>}
                  </button>
                );
              })}
            </div>
          </fieldset>

          {!sourceActivities ? (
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
                      {items.map(a => {
                        const where = alreadyIn.get(a.id);
                        return (
                          <li key={a.id}>
                            <label className="flex items-start gap-2.5 px-3 py-2 cursor-pointer hover:bg-slate-50">
                              <input type="checkbox" checked={selected.has(a.id)} onChange={() => toggle(a.id)} className="mt-0.5 accent-sky-600" />
                              <span className="min-w-0 flex-1">
                                <span className="block text-sm text-slate-800 truncate">{a.title}</span>
                                {where && (
                                  <span className="block text-xs text-amber-700">
                                    Ja hi és a {where.join(', ')}{skipDuplicates && selected.has(a.id) ? ': allà no es tornarà a copiar' : ''}
                                  </span>
                                )}
                              </span>
                              {a.code && <span className="text-xs text-slate-500 shrink-0 tabular-nums">{a.code}</span>}
                            </label>
                          </li>
                        );
                      })}
                    </ul>
                  </fieldset>
                );
              })}
            </div>
          )}

          {alreadyIn.size > 0 && (
            <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
              <input type="checkbox" checked={skipDuplicates} onChange={e => setSkipDuplicates(e.target.checked)} className="accent-sky-600" />
              No copiar-les a les classes on ja hi són (mateix títol i trimestre)
            </label>
          )}

          {deps.length > 0 && (
            <div className="flex gap-2 p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-800">
              <AlertTriangle size={16} className="shrink-0 mt-0.5" />
              <span>
                També es copiaran perquè les fa servir una nota combinada: <strong>{deps.join(', ')}</strong>.
              </span>
            </div>
          )}
          {linked.map(p => (
            <p key={p.group.id} className="p-3 rounded-xl bg-sky-50 border border-sky-200 text-xs text-sky-900">
              A {p.group.name}, la nota combinada farà servir les que ja hi ha (no es dupliquen):{' '}
              <strong>{p.plan.linkedToExisting.map(l => `${l.title.trim()} (${l.code})`).join(', ')}</strong>.
            </p>
          ))}
          {subjects.map(p => (
            <p key={p.group.id} className="text-xs text-slate-600">
              S'afegiran a {p.group.name} les matèries: {p.plan.subjectsToAdd.map(s => s.label).join(', ')}.
            </p>
          ))}
          {plans && chosenTargets.length > 1 && total > 0 && (
            <p className="text-xs text-slate-700" data-testid="copy-summary">
              {plans.filter(p => p.plan.toCreate.length > 0).map(p => `${p.group.name}: ${p.plan.toCreate.length}`).join(' · ')}
            </p>
          )}
          {error && <p className="text-xs text-red-600" role="alert">No s'han pogut copiar: {error}</p>}
        </div>

        <div className="flex justify-end gap-2 border-t border-slate-100 p-4">
          <button type="button" onClick={onClose} disabled={isSaving} className="btn btn-secondary">
            Cancel·lar
          </button>
          <button
            type="button"
            onClick={handleConfirm}
            disabled={total === 0 || isSaving || isLoading}
            className="btn btn-primary"
          >
            {buttonLabel}
          </button>
        </div>
      </div>
    </ModalOverlay>
  );
};
