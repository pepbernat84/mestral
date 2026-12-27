/**
 * src/services/gdrive/conflict-restore.ts
 *
 * Com es descriu i com es recupera una versió descartada per la sincronització
 * (lògica pura; la pantalla és ConflictReviewModal.tsx).
 *
 * Auditoria de novembre de 2026. Recuperar una versió descartada escrivia l'element
 * sencer tal com era al registre, i això:
 *  - en un alumne, li treia la foto (les fotos no viatgen amb la sincronització);
 *  - en la configuració de la classe, li treia l'enllaç amb el fitxer de Drive i la
 *    deixava «només en aquest ordinador» sense avisar;
 *  - amb la fusió camp per camp, desfeia també els canvis de l'altre docent en
 *    camps que no tenien res a veure amb el conflicte.
 * Ara només es tornen a posar els camps on s'havia perdut alguna cosa, damunt de
 * l'element tal com és ara.
 */

import { describeIcons, iconsOf } from '../grades/grade-icons';
import { restoredPlans } from '../planner/planner';
import type { ConflictEntityType } from './conflict-log';
import { stableStringify } from './stable-json';
import { TERM_LABEL, splitTermArea } from '../calculations/term-area';
import { formatNota } from '../calculations/format';

const META = new Set(['id', 'createdAt', 'updatedAt', 'updatedBy']);
/**
 * Dades que mai es recuperen d'un registre de conflictes: les que són de cada dispositiu i
 * el que s'ha posat al GestIB (allà no canvia res perquè aquí es recuperi una versió).
 */
const NEVER_RESTORED: Record<string, ReadonlySet<string>> = {
  group: new Set(['driveFileId', 'syncEnabled', 'lastSyncedAt', 'isDeleted']),
  student: new Set(['avatarUrl', 'gestibMarks']),
};

type Item = Record<string, unknown>;

/** Camps (sense les marques de temps) que són diferents entre dues versions. */
export function differingFields(a: Item, b: Item): string[] {
  const out: string[] = [];
  for (const key of new Set([...Object.keys(a), ...Object.keys(b)])) {
    if (META.has(key)) continue;
    if (stableStringify(a[key]) !== stableStringify(b[key])) out.push(key);
  }
  return out;
}

/**
 * El que es guarda al registre de la versió descartada d'una classe: només els camps
 * que s'han perdut. La configuració sencera (logotip, programació, equips…) pot fer
 * centenars de KB i uns quants conflictes omplien l'espai del navegador.
 */
export function discardedPart(entityType: ConflictEntityType, kept: Item, discarded: Item, fields: string[] | undefined): { item: Item; fields?: string[] } {
  if (entityType !== 'group') return { item: discarded, fields };
  const lost = fields && fields.length > 0 ? fields : differingFields(kept, discarded);
  const item: Item = {};
  for (const key of [...META, ...lost]) if (discarded[key] !== undefined) item[key] = discarded[key];
  return { item, fields: lost };
}

/**
 * L'element que cal escriure per recuperar la versió descartada.
 *
 * @param current   l'element tal com és ara en aquest ordinador (si encara hi és)
 * @param discarded la versió del registre
 * @param fields    camps on s'havia perdut alguna cosa (si se sap); si no, tots
 */
export function restoredEntity(entityType: ConflictEntityType, current: Item | undefined, discarded: Item, fields: string[] | undefined, now: string): Item {
  const keep = NEVER_RESTORED[entityType] ?? new Set<string>();
  // (d'una classe només se'n guarden els camps perduts: no se'n pot fer una de sencera)
  if (!current && entityType === 'group') throw new Error('Aquesta classe ja no és en aquest ordinador.');
  if (!current) {
    const { ...copy } = discarded;
    keep.forEach(k => delete copy[k]);
    return { ...copy, updatedAt: now };
  }
  const out: Item = { ...current };
  const which = (fields && fields.length > 0 ? fields : Object.keys({ ...current, ...discarded })).filter(k => !META.has(k) && !keep.has(k));
  for (const key of which) {
    if (key === 'sessionPlans') out[key] = restoredPlans(current[key], discarded[key]);
    else if (discarded[key] === undefined) delete out[key];
    else out[key] = discarded[key];
  }
  if (discarded.updatedBy !== undefined) out.updatedBy = discarded.updatedBy;
  out.updatedAt = now;
  return out;
}

const LABELS: Record<string, string> = {
  name: 'Nom', firstSurname: 'Primer llinatge', secondSurname: 'Segon llinatge', fullName: 'Nom complet',
  notes: 'Diari', reportComment: 'Observació del butlletí', reportComments: 'Observacions del butlletí',
  familyMeetings: 'Reunions amb la família', observations: 'Observacions del diari d\'aula', support: 'Suport educatiu (NESE)', gestibMarks: 'Notes passades al GestIB', adjustedGrades: 'Notes finals ajustades', email: 'Correu', gestibId: 'Codi GestIB',
  title: 'Títol', shortTitle: 'Títol curt', description: 'Descripció', date: 'Data', term: 'Trimestre', weight: 'Pes',
  subject: 'Matèria', subjects: 'Matèries', subjectWeights: 'Pes per matèria', evaluationType: 'Tipus d\'avaluació',
  config: 'Configuració de l\'avaluació', color: 'Color', position: 'Ordre', code: 'Codi',
  value: 'Nota', feedback: 'Comentari', icons: 'Icones', attachments: 'Adjunts', gradeIcons: 'Icones pròpies', timetable: 'Horari', daysOff: 'Dies no lectius', sessionPlans: 'Programació de les sessions', isDeleted: 'Esborrat',
  academicYear: 'Curs', schoolName: 'Centre', reportHeader: 'Capçalera del butlletí', schoolLogo: 'Logotip del centre', riskRules: 'Avisos d\'alumnes', receivedAreaGrades: 'Notes rebudes dels especialistes', seatingChart: 'Plànol de l\'aula',
  cooperativeSets: 'Equips cooperatius', customSubjects: 'Matèries pròpies', hiddenSubjects: 'Matèries amagades',
  customQualitativeLevels: 'Nivells qualitatius', stage: 'Etapa', gradingMode: 'Tipus de qualificació',
  studentNameFormat: 'Format dels noms', studentSortBy: 'Ordre de l\'alumnat',
};

function shortValue(v: unknown): string {
  if (v === undefined || v === null || v === '') return '(buit)';
  if (typeof v === 'boolean') return v ? 'sí' : 'no';
  if (typeof v === 'string' || typeof v === 'number') {
    const text = String(v).replace(/\s+/g, ' ').trim();
    return text.length > 70 ? `«${text.slice(0, 70)}…»` : `«${text}»`;
  }
  if (Array.isArray(v)) return v.length === 1 ? '1 element' : `${v.length} elements`;
  return '(dades)';
}

/** Resum d'una versió, dient què hi ha als camps que són diferents. */
export function summariseFields(item: Item, fields: string[]): string {
  if (fields.length === 0) return '';
  // (les icones pròpies de la classe no se'n sap el nom aquí: es compten)
  const icons = () => {
    const known = iconsOf(item);
    const others = Object.keys((item.icons as object | undefined) ?? {}).length - known.length;
    return [describeIcons(known), others > 0 && (others === 1 ? '1 de pròpia' : `${others} de pròpies`)].filter(Boolean).join(', ') || '(cap)';
  };
  // (la nota de cadascuna: és el que cal per triar quina versió es vol)
  const adjusted = () => Object.entries((item.adjustedGrades ?? {}) as Record<string, { score?: number } | null>).map(([key, a]) => {
    const { term, area } = splitTermArea(key);
    return `${area} (${TERM_LABEL[term] ?? term}) ${formatNota(a?.score, 2)}`;
  }).join(', ') || '(cap)';
  const valueOf = (f: string) => (f === 'icons' ? icons() : f === 'adjustedGrades' ? adjusted() : shortValue(item[f]));
  const shown = fields.slice(0, 3).map(f => `${LABELS[f] ?? f}: ${valueOf(f)}`);
  return shown.join(' · ') + (fields.length > 3 ? ` · i ${fields.length - 3} més` : '');
}
