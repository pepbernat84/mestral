/**
 * src/services/reports/comment-phrases.ts
 *
 * Banc de frases per als comentaris del butlletí.
 *
 * PER QUÈ: escriure l'observació de cada alumne és la feina que més hores pren a
 * final de trimestre, i moltes frases es repeteixen. El docent hi desa les seves
 * (amb `{nom}`, que es canvia pel nom de l'alumne) i, en escriure l'observació,
 * Mestral li suggereix primer les que encaixen amb les notes d'aquell alumne:
 * una frase pot anar lligada a una àrea, a un nivell (AE, AN, AS, NA) o a tots dos.
 *
 * Lògica pura (sense IndexedDB): es pot provar sola.
 */

import type { CommentPhrase } from '../../types/models';

export const PHRASE_LEVELS = ['AE', 'AN', 'AS', 'NA'] as const;

/** `{nom}` → nom de l'alumne (accepta també `{Nom}` i `{NOM}`). */
export function fillPhrase(text: string, firstName: string): string {
  return text.replace(/\{nom\}/gi, firstName.trim() || 'l\'alumne/a');
}

/** Afegeix una frase al final d'un text (amb un espai o un salt de línia si cal). */
export function appendPhrase(current: string, phrase: string): string {
  const base = current.replace(/\s+$/, '');
  if (!base) return phrase;
  const sep = /[.!?…:]$/.test(base) ? ' ' : '. ';
  return base + sep + phrase;
}

export interface PhraseContext {
  /** Nivell de l'alumne a cada àrea en aquest trimestre (codi d'àrea → AE/AN/AS/NA). */
  levelByArea: Record<string, string | undefined>;
  /** Nivell global de l'alumne (si n'hi ha), per a les frases sense àrea. */
  overallLevel?: string;
}

/**
 * Com d'adequada és una frase per a aquest alumne (més alt = més específica).
 * -1: no encaixa (p. ex. és per a NA a Mates i l'alumne hi té AE).
 *  0: frase general (sense àrea ni nivell).
 */
export function phraseScore(p: Pick<CommentPhrase, 'area' | 'level'>, ctx: PhraseContext): number {
  if (p.area && p.level) return ctx.levelByArea[p.area] === p.level ? 3 : -1;
  if (p.area) return ctx.levelByArea[p.area] !== undefined ? 2 : -1;
  if (p.level) return ctx.overallLevel === p.level ? 1 : -1;
  return 0;
}

/** Les frases que encaixen amb l'alumne, de més a menys específiques (sense les generals). */
export function suggestPhrases<T extends CommentPhrase>(phrases: T[], ctx: PhraseContext): T[] {
  return phrases
    .filter(p => !p.isDeleted)
    .map(p => ({ p, s: phraseScore(p, ctx) }))
    .filter(x => x.s > 0)
    .sort((a, b) => b.s - a.s || a.p.text.localeCompare(b.p.text, 'ca'))
    .map(x => x.p);
}

/** Totes les frases agrupades per categoria (les sense categoria, a «Altres»). */
export function groupPhrasesByCategory<T extends CommentPhrase>(phrases: T[]): [string, T[]][] {
  const map = new Map<string, T[]>();
  for (const p of phrases.filter(x => !x.isDeleted)) {
    const key = p.category?.trim() || 'Altres';
    map.set(key, [...(map.get(key) ?? []), p]);
  }
  return [...map.entries()]
    .sort(([a], [b]) => (a === 'Altres' ? 1 : b === 'Altres' ? -1 : a.localeCompare(b, 'ca')))
    .map(([k, list]) => [k, list.sort((a, b) => a.text.localeCompare(b.text, 'ca'))]);
}

/**
 * Frases d'exemple per començar (el docent les pot editar o esborrar). Redactades
 * sense marcar el gènere, perquè Mestral no sap si l'alumne és nen o nena.
 */
export const EXAMPLE_PHRASES: Omit<CommentPhrase, 'id' | 'createdAt' | 'updatedAt'>[] = [
  // Generals segons el nivell global
  { category: 'Valoració general', level: 'AE', text: '{nom} ha fet un trimestre excel·lent: treballa amb constància i molta autonomia.' },
  { category: 'Valoració general', level: 'AN', text: '{nom} ha fet un bon trimestre i assoleix amb solidesa els aprenentatges treballats.' },
  { category: 'Valoració general', level: 'AS', text: '{nom} assoleix els aprenentatges bàsics; amb més constància pot millorar els resultats.' },
  { category: 'Valoració general', level: 'NA', text: '{nom} encara no ha assolit alguns aprenentatges del trimestre; cal reforçar-los a casa i a l\'escola.' },
  // Actitud i esforç (generals)
  { category: 'Actitud i esforç', text: 'Mostra interès per aprendre i participa activament a classe.' },
  { category: 'Actitud i esforç', text: 'Ha d\'esforçar-se més a acabar les tasques a temps.' },
  { category: 'Actitud i esforç', text: 'Treballa bé en equip i respecta els companys.' },
  { category: 'Actitud i esforç', text: 'Cal que posi més atenció a les explicacions i que demani ajuda quan ho necessiti.' },
  { category: 'Actitud i esforç', text: 'Presenta les feines amb ordre i cura.' },
  // Per àrees
  { category: 'Llengües', area: 'CATALA', level: 'AE', text: 'Llegeix amb fluïdesa i s\'expressa per escrit amb molta correcció.' },
  { category: 'Llengües', area: 'CATALA', level: 'AS', text: 'Ha de llegir més sovint per millorar la comprensió lectora i l\'ortografia.' },
  { category: 'Llengües', area: 'CATALA', level: 'NA', text: 'Necessita reforçar la lectura i l\'escriptura: es recomana llegir una estona cada dia.' },
  { category: 'Llengües', area: 'ANGLES', level: 'AE', text: 'Comprèn i s\'expressa en anglès amb molta seguretat.' },
  { category: 'Matemàtiques', area: 'MATES', level: 'AE', text: 'Resol els problemes amb raonament i molta seguretat en el càlcul.' },
  { category: 'Matemàtiques', area: 'MATES', level: 'AS', text: 'Ha de repassar el càlcul i llegir amb atenció els enunciats dels problemes.' },
  { category: 'Matemàtiques', area: 'MATES', level: 'NA', text: 'Necessita reforçar el càlcul bàsic i la comprensió dels problemes.' },
  // Tancament
  { category: 'Tancament', text: 'Continuem treballant junts. Bon descans!' },
  { category: 'Tancament', text: 'Gràcies per la col·laboració de la família.' },
];
