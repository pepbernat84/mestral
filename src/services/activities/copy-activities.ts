/**
 * src/services/activities/copy-activities.ts
 *
 * Copiar activitats d'una classe a una altra (5è A → 5è B fan el mateix).
 *
 * Es copien títol, àrees i pesos, trimestre, data, tipus i configuració (escala,
 * rúbrica, fórmula). NO es copien notes ni l'assistència (és de cada classe).
 *
 * Detalls que fan que no sigui un simple duplicat:
 *  - Cada activitat rep un codi nou a la classe destí (A1, A2… segons el que
 *    ja hi hagi) i les fórmules de les notes combinades es reescriuen amb els
 *    codis nous. Si una nota combinada fa servir activitats no triades,
 *    s'afegeixen soles (si no, la fórmula quedaria trencada).
 *  - Les matèries personalitzades que facin servir les activitats s'afegeixen
 *    a la classe destí si no hi són.
 *  - La categoria de cada activitat (exàmens, treballs…) es passa a la que es digui igual
 *    a la mateixa àrea del destí; si no n'hi ha cap, queda sense. Abans hi arribava la
 *    referència de l'altra classe, que allà no vol dir res.
 */

import { Activity, Group, SubjectOption, getGroupSubjects } from '../../types/models';
import { extractVariables } from '../calculations/formula-evaluator';
import { nextActivityCode, resolveActivityCodes } from '../calculations/activity-codes';
import { activityAreas } from '../calculations/activity-areas';
import { activeCategories, categoryOf } from '../calculations/grade-categories';

export interface ActivityCopyPlan {
  /** Activitats noves, ja amb id, codi i fórmula de la classe destí. */
  toCreate: Activity[];
  /** Títols de les activitats afegides perquè les necessita una nota combinada. */
  addedDependencies: string[];
  /**
   * Activitats que necessita una nota combinada però que ja existeixen al destí:
   * no es copien i la fórmula apunta a les que ja hi ha.
   */
  linkedToExisting: { title: string; code: string }[];
  /** Matèries personalitzades que cal afegir a la classe destí. */
  subjectsToAdd: SubjectOption[];
}

/** L'activitat del destí que sembla la mateixa (mateix títol i trimestre), si n'hi ha. */
export function findLikelyDuplicate(activity: Activity, target: Activity[]): Activity | undefined {
  const norm = (s: string) => s.trim().toLocaleLowerCase('ca');
  return target.find(t => !t.isDeleted && t.term === activity.term && norm(t.title) === norm(activity.title));
}

/** Una activitat de l'origen que ja sembla existir al destí (mateix títol i trimestre). */
export function isLikelyDuplicate(activity: Activity, target: Activity[]): boolean {
  return findLikelyDuplicate(activity, target) !== undefined;
}

/** Activitats que es poden copiar (sense esborrades ni llistes d'assistència). */
export function copyableActivities(activities: Activity[]): Activity[] {
  return activities.filter(a => !a.isDeleted && a.evaluationType !== 'ATTENDANCE');
}

/** Reescriu els codis d'una fórmula (A3 → A7), respectant [A3] i minúscules. */
export function remapFormula(formula: string, codeMap: Map<string, string>): string {
  return formula.replace(/(\[?)\b([A-Za-z][A-Za-z0-9_]*)\b(\]?)/g, (match, open, ident, close) => {
    const mapped = codeMap.get(String(ident).toUpperCase());
    return mapped ? `${open}${mapped}${close}` : match;
  });
}

/** La classe amb aquestes matèries afegides (només les que encara no hi siguin). */
export function withSubjects(group: Group, toAdd: SubjectOption[]): Group {
  const have = new Set((group.customSubjects ?? []).map(s => s.code));
  const missing = toAdd.filter(s => !have.has(s.code));
  return missing.length > 0 ? { ...group, customSubjects: [...(group.customSubjects ?? []), ...missing] } : group;
}

/** Les categories d'una activitat, amb les de la classe on es copia (mateixa àrea i nom). */
function mapCategories(activity: Activity, sourceGroup: Group, targetGroup: Group): Record<string, string> | undefined {
  const from = activeCategories(sourceGroup);
  const to = activeCategories(targetGroup);
  const norm = (s: string) => s.trim().toLocaleLowerCase('ca');
  const out: Record<string, string> = {};
  for (const area of Object.keys(activity.categoryByArea ?? {})) {
    const cat = categoryOf(activity, area, from);
    const same = cat && (to.find(c => c.area === area && c.id === cat.id) ?? to.find(c => c.area === area && norm(c.name) === norm(cat.name)));
    if (same) out[area] = same.id;
  }
  return Object.keys(out).length > 0 ? out : undefined;
}

export function planActivityCopy(options: {
  sourceGroup: Group;
  sourceActivities: Activity[];
  selectedIds: string[];
  targetGroup: Group;
  targetActivities: Activity[];
  now: string;
  newId: () => string;
}): ActivityCopyPlan {
  const { sourceGroup, sourceActivities, selectedIds, targetGroup, targetActivities, now, newId } = options;
  const source = copyableActivities(sourceActivities);
  const codeOf = resolveActivityCodes(sourceActivities);
  const byCode = new Map<string, Activity>();
  for (const a of source) {
    const c = codeOf.get(a.id);
    if (c) byCode.set(c.toUpperCase(), a);
  }

  // Selecció + dependències de les notes combinades (transitives).
  // Una dependència que el docent no ha triat i que ja existeix al destí
  // (mateix títol i trimestre) no es copia: la fórmula apuntarà a la que ja hi ha.
  const targetCodeOf = resolveActivityCodes(targetActivities);
  const chosen = new Set(selectedIds.filter(id => source.some(a => a.id === id)));
  const addedDependencies: string[] = [];
  const linkedToExisting: { title: string; code: string }[] = [];
  const codeMap = new Map<string, string>();
  const linked = new Set<string>();
  const queue = [...chosen];
  while (queue.length > 0) {
    const nextId = queue.shift();
    const act = source.find(a => a.id === nextId);
    if (!act || act.evaluationType !== 'CALCULATED') continue;
    for (const v of extractVariables(act.config?.calculatedConfig?.formula ?? '')) {
      const dep = byCode.get(v);
      if (!dep || chosen.has(dep.id) || linked.has(dep.id)) continue;
      const existing = findLikelyDuplicate(dep, targetActivities);
      const existingCode = existing ? targetCodeOf.get(existing.id) : undefined;
      if (existing && existingCode) {
        linked.add(dep.id);
        codeMap.set(v.toUpperCase(), existingCode);
        linkedToExisting.push({ title: existing.title, code: existingCode });
        continue;
      }
      chosen.add(dep.id);
      addedDependencies.push(dep.title);
      queue.push(dep.id);
    }
  }

  // Ordre de l'origen (per codi), perquè els codis nous segueixin el mateix ordre
  const codeNum = (a: Activity) => parseInt((codeOf.get(a.id) ?? 'A0').slice(1), 10) || 0;
  const ordered = source.filter(a => chosen.has(a.id)).sort((a, b) => codeNum(a) - codeNum(b));

  // Codis nous
  const occupied: Activity[] = [...targetActivities];
  const drafts: Activity[] = [];
  for (const a of ordered) {
    const code = nextActivityCode(occupied);
    const oldCode = codeOf.get(a.id);
    if (oldCode) codeMap.set(oldCode.toUpperCase(), code);
    const draft: Activity = {
      ...(JSON.parse(JSON.stringify(a)) as Activity),
      id: newId(),
      groupId: targetGroup.id,
      code,
      createdAt: now,
      updatedAt: now,
      updatedBy: undefined,
      isDeleted: false,
      // L'ordre manual de l'origen no té sentit a la classe destí: hi van al final
      position: undefined,
      // Els alumnes són els de l'origen: a l'altra classe la fan tots
      studentIds: undefined,
      // Una còpia nova és per posar-hi notes
      locked: undefined,
      categoryByArea: mapCategories(a, sourceGroup, targetGroup),
    };
    occupied.push(draft);
    drafts.push(draft);
  }

  // Fórmules amb els codis nous
  for (const d of drafts) {
    const f = d.config?.calculatedConfig?.formula;
    if (d.evaluationType === 'CALCULATED' && f) {
      d.config = { ...d.config, calculatedConfig: { ...d.config!.calculatedConfig!, formula: remapFormula(f, codeMap) } };
    }
  }

  // Matèries personalitzades que falten al destí
  const targetCodes = new Set(getGroupSubjects(targetGroup).map(s => s.code));
  const sourceSubjects = getGroupSubjects(sourceGroup);
  const subjectsToAdd: SubjectOption[] = [];
  for (const d of drafts) {
    for (const code of activityAreas(d)) {
      if (targetCodes.has(code)) continue;
      const sub = sourceSubjects.find(s => s.code === code);
      if (sub) {
        subjectsToAdd.push(sub);
        targetCodes.add(code);
      }
    }
  }

  return { toCreate: drafts, addedDependencies, linkedToExisting, subjectsToAdd };
}

export interface MultiCopyTarget {
  group: Group;
  activities: Activity[];
}

export interface MultiCopyPlan {
  group: Group;
  plan: ActivityCopyPlan;
  /** Títols triats que no s'hi copien perquè ja hi són (mateix títol i trimestre). */
  skipped: string[];
}

/**
 * Copiar a diverses classes alhora (p. ex. l'especialista d'anglès que fa la
 * mateixa prova a 5è A, 5è B i 6è A). Un pla per classe destí; amb
 * `skipDuplicates`, a cada classe se salten les activitats que ja hi són,
 * de manera que repetir la còpia no les duplica.
 */
export function planMultiClassCopy(options: {
  sourceGroup: Group;
  sourceActivities: Activity[];
  selectedIds: string[];
  targets: MultiCopyTarget[];
  skipDuplicates: boolean;
  now: string;
  newId: () => string;
}): MultiCopyPlan[] {
  const { sourceGroup, sourceActivities, selectedIds, targets, skipDuplicates, now, newId } = options;
  const source = copyableActivities(sourceActivities);
  return targets.map(({ group, activities }) => {
    const skipped: string[] = [];
    const ids = selectedIds.filter(id => {
      const a = source.find(x => x.id === id);
      if (!a) return false;
      if (skipDuplicates && isLikelyDuplicate(a, activities)) {
        skipped.push(a.title);
        return false;
      }
      return true;
    });
    const plan = ids.length > 0
      ? planActivityCopy({ sourceGroup, sourceActivities, selectedIds: ids, targetGroup: group, targetActivities: activities, now, newId })
      : { toCreate: [], addedDependencies: [], linkedToExisting: [], subjectsToAdd: [] };
    return { group, plan, skipped };
  });
}
