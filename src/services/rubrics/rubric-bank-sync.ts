/**
 * src/services/rubrics/rubric-bank-sync.ts
 *
 * Sincronització del banc de rúbriques («Les meves rúbriques») amb Google
 * Drive, perquè el docent el tingui igual a tots els ordinadors.
 *
 * Fins ara el banc vivia només al navegador on es desava: les rúbriques de les
 * activitats viatjaven amb la classe, però les del banc no.
 *
 * Com:
 *  - un sol fitxer, `Mestral_Banc_Rubriques.json`, a la carpeta de Mestral;
 *  - fusió rúbrica per rúbrica: guanya la modificació més recent (`updatedAt`);
 *    esborrar una rúbrica la marca com a esborrada perquè també s'esborri als
 *    altres ordinadors;
 *  - només si el docent ja fa servir Drive per a alguna classe (no es crea res
 *    al Drive de qui treballa en local);
 *  - en un ordinador compartit, el banc no es puja al Drive d'un altre compte
 *    (mateix criteri que les classes: pending-sync.ts, syncAccountOf).
 * La fa córrer la sincronització automàtica (auto-sync.ts) en cada passada.
 *
 * El banc no té dades de l'alumnat.
 */

import { stableStringify } from '../gdrive/stable-json';
import type { CommentPhrase, RubricTemplate } from '../../types/models';
import type { KeyValueStorage } from '../gdrive/pending-sync';
import { commentPhraseSchema, rubricTemplateSchema } from '../backup/backup-schema';

export const BANK_FILE_NAME = 'Mestral_Banc_Rubriques.json';
/** Clau del compte del banc al registre de comptes (pending-sync.ts). */
export const BANK_ACCOUNT_KEY = '__rubric_bank__';

export interface RubricBankFile {
  app: 'Mestral';
  kind: 'RUBRIC_BANK';
  version: 1;
  updatedAt: string;
  templates: RubricTemplate[];
  /** Banc de frases per als comentaris del butlletí (des de la v1.25.0). */
  phrases?: CommentPhrase[];
}

// ---------------------------------------------------------------- fusió (lògica pura)

const time = (t: { updatedAt?: string }) => {
  const n = t.updatedAt ? new Date(t.updatedAt).getTime() : 0;
  return Number.isFinite(n) ? n : 0;
};

type BankItem = { id: string; updatedAt?: string; isDefault?: boolean };

export interface BankMergeResult<T extends BankItem = RubricTemplate> {
  /** El banc sencer després de fusionar (el que es puja). */
  merged: T[];
  /** Elements que s'han d'escriure en aquest ordinador (nous o més recents a Drive). */
  toWriteLocally: T[];
  /** Cal pujar el fitxer (hi ha canvis d'aquest ordinador que Drive no té). */
  needsUpload: boolean;
}

/** Fusió element per element (rúbriques o frases): guanya el canvi més recent. */
export function mergeRubricBank<T extends BankItem>(local: T[], remote: T[], remoteFileExists: boolean): BankMergeResult<T> {
  const localMap = new Map(local.filter(t => !t.isDefault).map(t => [t.id, t]));
  const remoteMap = new Map(remote.filter(t => !t.isDefault).map(t => [t.id, t]));
  const merged: T[] = [];
  const toWriteLocally: T[] = [];
  let needsUpload = !remoteFileExists && localMap.size > 0;
  for (const id of new Set([...localMap.keys(), ...remoteMap.keys()])) {
    const l = localMap.get(id);
    const r = remoteMap.get(id);
    if (l && !r) {
      merged.push(l);
      needsUpload = true;
    } else if (!l && r) {
      merged.push(r);
      toWriteLocally.push(r);
    } else if (l && r) {
      if (time(l) > time(r)) {
        merged.push(l);
        needsUpload = true;
      } else if (time(r) > time(l) || stableStringify(l) !== stableStringify(r)) {
        // Més recent a Drive, o la mateixa data amb contingut diferent. En l'empat,
        // abans cada ordinador es quedava la seva versió i ja no coincidien mai: ara
        // val la de Drive, que és la mateixa per a tots els ordinadors del docent.
        merged.push(r);
        toWriteLocally.push(r);
      } else {
        merged.push(l);
      }
    }
  }
  merged.sort((a, b) => a.id.localeCompare(b.id));
  return { merged, toWriteLocally, needsUpload };
}

/**
 * Llegeix el fitxer del banc de Drive. Una rúbrica malmesa no fa rebutjar les
 * altres (s'ignora aquella); un fitxer que no és del banc retorna null.
 */
export function parseRubricBankFile(raw: unknown): RubricTemplate[] | null {
  const f = raw as Partial<RubricBankFile> | null;
  if (!f || f.app !== 'Mestral' || f.kind !== 'RUBRIC_BANK' || !Array.isArray(f.templates)) return null;
  const out: RubricTemplate[] = [];
  for (const t of f.templates) {
    const parsed = rubricTemplateSchema.safeParse(t);
    if (parsed.success) out.push(parsed.data as unknown as RubricTemplate);
  }
  return out;
}

/** Les frases del fitxer del banc (un fitxer antic, sense frases, en dona cap). */
export function parseBankPhrases(raw: unknown): CommentPhrase[] {
  const f = raw as Partial<RubricBankFile> | null;
  if (!f || !Array.isArray(f.phrases)) return [];
  const out: CommentPhrase[] = [];
  for (const p of f.phrases) {
    const parsed = commentPhraseSchema.safeParse(p);
    if (parsed.success) out.push(parsed.data as unknown as CommentPhrase);
  }
  return out;
}

export function buildRubricBankFile(templates: RubricTemplate[], now: Date = new Date(), phrases: CommentPhrase[] = []): RubricBankFile {
  return { app: 'Mestral', kind: 'RUBRIC_BANK', version: 1, updatedAt: now.toISOString(), templates, phrases };
}

// ---------------------------------------------------------------- canvis pendents

const PENDING_KEY = 'mestral_bank_pending_v1';

function defaultStorage(): KeyValueStorage | null {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch {
    return null;
  }
}

/** Comptador de canvis del banc encara no pujats (0 = cap). */
export function bankPendingSeq(storage: KeyValueStorage | null | undefined = defaultStorage()): number {
  try {
    return parseInt(storage?.getItem(PENDING_KEY) || '0', 10) || 0;
  } catch {
    return 0;
  }
}

export function markBankPending(storage: KeyValueStorage | null | undefined = defaultStorage()): void {
  try {
    storage?.setItem(PENDING_KEY, String(bankPendingSeq(storage) + 1));
  } catch { /* sense emmagatzematge: es pujarà a la propera comprovació */ }
}

/** El banc s'ha desat a Drive: s'esborra la marca si no hi ha hagut canvis mentrestant. */
export function clearBankPendingIfUnchanged(seqAtStart: number, storage: KeyValueStorage | null | undefined = defaultStorage()): void {
  try {
    if (bankPendingSeq(storage) === seqAtStart) storage?.setItem(PENDING_KEY, '0');
  } catch { /* sense emmagatzematge */ }
}
