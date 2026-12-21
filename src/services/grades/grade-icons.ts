/**
 * src/services/grades/grade-icons.ts
 *
 * Icones d'una cel·la («Deures no fets», «Sense material», «Participa bé»…):
 * seguiment ràpid que NO compta per a la nota. Lògica pura.
 *
 * Es desen a Grade.icons com { CODI: true }, i no com una llista, perquè si dos
 * docents posen icones diferents a la mateixa cel·la la fusió les conservi totes
 * dues (merge-entities.ts). Una cel·la pot tenir icones sense tenir nota.
 *
 * Cada classe parteix de set icones i en pot afegir de pròpies, canviar el nom o
 * el dibuix de qualsevol i amagar les que no fa servir (Group.gradeIcons). No se
 * n'elimina mai cap: una d'amagada no s'ofereix, però on ja és posada es veu.
 */

import type { Activity, Grade, GradeIconDef, Group } from '../../types/models';

/** Codi d'una icona: el d'una de les set, o l'identificador d'una de pròpia. */
export type GradeIconCode = string;

export interface GradeIconInfo {
  code: GradeIconCode;
  label: string;
  /** Un dibuix de ICON_GLYPHS, o «text:» i una lletra o un emoji. */
  glyph: string;
  /** Clau de ICON_COLORS. */
  color: string;
  /** No s'ofereix (però es veu on ja és posada). */
  hidden: boolean;
  builtin: boolean;
}

/** Dibuixos (traços en una quadrícula de 24×24). */
export const ICON_GLYPHS: Record<string, { label: string; path: string }> = {
  sheetX: { label: 'Full amb una creu', path: 'M5 3h14v18H5zM9.5 9.5l5 5M14.5 9.5l-5 5' },
  pencilOff: { label: 'Llapis ratllat', path: 'M5 19l1-4L16 5l3 3L9 18zM4 4l16 16' },
  clock: { label: 'Rellotge', path: 'M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18M12 7.5V12l3 2' },
  exclamation: { label: 'Exclamació', path: 'M12 4v10M12 19v.5' },
  question: { label: 'Interrogant', path: 'M8.5 8.5a3.5 3.5 0 1 1 5.2 3c-1.2.8-1.7 1.4-1.7 3M12 19v.5' },
  star: { label: 'Estrella', path: 'M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1 5.9L12 16.9l-5.2 2.8 1-5.9L3.5 9.7l5.9-.8z' },
  check: { label: 'Marca', path: 'M4.5 12.5l5 5L19.5 7' },
  cross: { label: 'Creu', path: 'M6 6l12 12M18 6L6 18' },
  heart: { label: 'Cor', path: 'M12 20l-7.5-7.5a4.7 4.7 0 0 1 6.7-6.6l.8.8.8-.8a4.7 4.7 0 0 1 6.7 6.6z' },
  smile: { label: 'Cara contenta', path: 'M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18M8 14c1.8 2.6 6.2 2.6 8 0M9 9v.5M15 9v.5' },
  sad: { label: 'Cara trista', path: 'M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18M8 16c1.8-2.6 6.2-2.6 8 0M9 9v.5M15 9v.5' },
  book: { label: 'Llibre', path: 'M12 6c-2.5-2-5.5-2-9-1.5v14c3.5-.5 6.5-.5 9 1.5c2.5-2 5.5-2 9-1.5v-14C17.5 4 14.5 4 12 6zM12 6v14' },
  speech: { label: 'Bafarada', path: 'M4 4h16v12H11l-5 4v-4H4z' },
  bolt: { label: 'Llamp', path: 'M13 3L5 14h6l-1 7 8-11h-6z' },
  flag: { label: 'Bandera', path: 'M6 21V4h12l-3 4 3 4H6' },
  coin: { label: 'Doblers', path: 'M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18M15.5 9a4 4 0 1 0 0 6M7.5 11h5M7.5 13.5h4' },
  people: { label: 'Dues persones', path: 'M8 5a3 3 0 1 0 0 6a3 3 0 1 0 0-6M16.5 6a2.5 2.5 0 1 0 0 5M2.5 20c0-4 2-6 5.5-6s5.5 2 5.5 6M16.5 14c3 0 5 2 5 6' },
  plus: { label: 'Més', path: 'M12 5v14M5 12h14' },
  minus: { label: 'Menys', path: 'M5 12h14' },
  up: { label: 'Fletxa amunt', path: 'M12 20V5M5.5 11L12 4.5 18.5 11' },
  down: { label: 'Fletxa avall', path: 'M12 4v15M5.5 13L12 19.5 18.5 13' },
};

export const ICON_COLORS: Record<string, { label: string; className: string }> = {
  rose: { label: 'Rosa', className: 'bg-rose-100 text-rose-800 border-rose-300' },
  red: { label: 'Vermell', className: 'bg-red-200 text-red-900 border-red-400' },
  orange: { label: 'Taronja', className: 'bg-orange-100 text-orange-900 border-orange-300' },
  amber: { label: 'Groc', className: 'bg-amber-100 text-amber-900 border-amber-300' },
  emerald: { label: 'Verd', className: 'bg-emerald-100 text-emerald-800 border-emerald-300' },
  sky: { label: 'Blau', className: 'bg-sky-100 text-sky-800 border-sky-300' },
  violet: { label: 'Lila', className: 'bg-violet-100 text-violet-800 border-violet-300' },
  slate: { label: 'Gris', className: 'bg-slate-200 text-slate-800 border-slate-400' },
};

const builtin = (code: string, label: string, glyph: string, color: string): GradeIconInfo => ({ code, label, glyph, color, hidden: false, builtin: true });

/** Les de sempre. */
export const GRADE_ICONS: GradeIconInfo[] = [
  builtin('HOMEWORK', 'Deures no fets', 'sheetX', 'rose'),
  builtin('MATERIAL', 'Sense material', 'pencilOff', 'orange'),
  builtin('LATE', 'Entregat tard', 'clock', 'amber'),
  builtin('DISRUPT', 'Ha destorbat', 'exclamation', 'red'),
  builtin('HELP', 'Ha necessitat ajuda', 'question', 'violet'),
  builtin('PARTICIPATE', 'Participa bé', 'star', 'sky'),
  builtin('DONE', 'Lliurat', 'check', 'emerald'),
];

export const ICON_LABEL_MAX = 30;
const TEXT_GLYPH = 'text:';

/** Lletres (una llista de caràcters tal com es veuen: un emoji en compta un). */
function graphemes(text: string): string[] {
  const Seg = (Intl as unknown as { Segmenter?: new (l: string, o: object) => { segment: (t: string) => Iterable<{ segment: string }> } }).Segmenter;
  return Seg ? Array.from(new Seg('ca', { granularity: 'grapheme' }).segment(text), x => x.segment) : Array.from(text);
}

/** Dibuix fet amb una o dues lletres, o un emoji (null si no hi ha res). */
export function textGlyph(raw: string): string | null {
  const t = graphemes(raw.trim()).slice(0, 2).join('');
  return t ? `${TEXT_GLYPH}${t}` : null;
}
export const glyphText = (glyph: string): string | null => (glyph.startsWith(TEXT_GLYPH) ? glyph.slice(TEXT_GLYPH.length) : null);

/** Les icones d'una classe: les set (amb els canvis que s'hi hagin fet) i les pròpies. */
export function groupIcons(group?: Pick<Group, 'gradeIcons'> | null): GradeIconInfo[] {
  const defs = new Map<string, GradeIconDef>();
  for (const d of Array.isArray(group?.gradeIcons) ? group!.gradeIcons! : []) if (d && typeof d.id === 'string') defs.set(d.id, d);
  const apply = (base: GradeIconInfo, d?: GradeIconDef): GradeIconInfo => !d ? base : {
    ...base,
    label: (typeof d.label === 'string' && d.label.trim()) || base.label,
    glyph: typeof d.glyph === 'string' && (ICON_GLYPHS[d.glyph] || glyphText(d.glyph)) ? d.glyph : base.glyph,
    color: typeof d.color === 'string' && ICON_COLORS[d.color] ? d.color : base.color,
    hidden: !!d.hidden,
  };
  const known = new Set(GRADE_ICONS.map(i => i.code));
  return [
    ...GRADE_ICONS.map(i => apply(i, defs.get(i.code))),
    ...[...defs.values()].filter(d => !known.has(d.id)).map(d => apply({ code: d.id, label: 'Icona', glyph: 'star', color: 'slate', hidden: false, builtin: false }, d)),
  ];
}

/** `gradeIcons` amb una icona afegida o canviada. */
export function withIconDef(current: GradeIconDef[] | undefined, def: GradeIconDef): GradeIconDef[] {
  const list = current ?? [];
  return list.some(d => d.id === def.id) ? list.map(d => (d.id === def.id ? def : d)) : [...list, def];
}

/** Per què no es pot fer servir aquest nom (null: es pot). */
export function iconLabelProblem(label: string, code: string | null, icons: GradeIconInfo[]): string | null {
  const t = label.trim();
  if (!t) return 'Posa-li un nom.';
  const same = icons.find(i => i.code !== code && i.label.toLowerCase() === t.toLowerCase());
  if (same) return same.hidden ? `Ja n'hi ha una d'amagada que es diu «${same.label}»: la pots tornar a mostrar.` : `Ja n'hi ha una que es diu «${same.label}».`;
  return null;
}

/** Les icones d'una cel·la, en ordre (les que no es coneixen no surten, però es conserven). */
export function iconsOf(grade: Pick<Grade, 'icons'> | null | undefined, icons: GradeIconInfo[] = GRADE_ICONS): GradeIconCode[] {
  const on = grade?.icons;
  return on ? icons.filter(i => on[i.code]).map(i => i.code) : [];
}

const UNKNOWN: GradeIconInfo = { code: '', label: 'Icona', glyph: 'question', color: 'slate', hidden: true, builtin: false };
export const iconInfo = (code: GradeIconCode, icons: GradeIconInfo[] = GRADE_ICONS): GradeIconInfo => icons.find(i => i.code === code) ?? UNKNOWN;

export const describeIcons = (codes: GradeIconCode[], icons: GradeIconInfo[] = GRADE_ICONS): string => codes.map(c => iconInfo(c, icons).label).join(', ');

/** Camp `icons` amb els canvis aplicats; `undefined` si no en queda cap. */
export function withIcons(current: Record<string, boolean> | undefined, changes: Record<GradeIconCode, boolean>): Record<string, boolean> | undefined {
  const out: Record<string, boolean> = { ...(current ?? {}) };
  for (const [code, on] of Object.entries(changes)) {
    if (on) out[code] = true;
    else delete out[code];
  }
  return Object.keys(out).length > 0 ? out : undefined;
}

export interface IconCount {
  code: GradeIconCode;
  count: number;
}

const toCounts = (byCode: Map<GradeIconCode, number>, icons: GradeIconInfo[]): IconCount[] =>
  icons.filter(i => byCode.has(i.code)).map(i => ({ code: i.code, count: byCode.get(i.code)! }));

/** Quantes n'hi ha de cada a cada activitat (només les que en tenen). */
export function iconCountsByActivity(grades: Grade[], studentIds: ReadonlySet<string>, icons: GradeIconInfo[] = GRADE_ICONS): Map<string, IconCount[]> {
  const acc = new Map<string, Map<GradeIconCode, number>>();
  for (const g of grades) {
    if (g.isDeleted || !g.icons || !studentIds.has(g.studentId)) continue;
    for (const code of iconsOf(g, icons)) {
      const m = acc.get(g.activityId) ?? new Map<GradeIconCode, number>();
      m.set(code, (m.get(code) ?? 0) + 1);
      acc.set(g.activityId, m);
    }
  }
  return new Map([...acc].map(([id, m]) => [id, toCounts(m, icons)]));
}

export interface StudentIcons {
  code: GradeIconCode;
  /** Activitats on la té, de la més nova a la més antiga. */
  activities: Activity[];
}

/** Totes les icones d'un alumne, amb les activitats on les té. */
export function studentIcons(studentId: string, grades: Grade[], activities: Activity[], icons: GradeIconInfo[] = GRADE_ICONS): StudentIcons[] {
  const byId = new Map(activities.filter(a => !a.isDeleted).map(a => [a.id, a]));
  const acc = new Map<GradeIconCode, Activity[]>();
  for (const g of grades) {
    if (g.isDeleted || !g.icons || g.studentId !== studentId) continue;
    const activity = byId.get(g.activityId);
    if (!activity) continue;
    for (const code of iconsOf(g, icons)) acc.set(code, [...(acc.get(code) ?? []), activity]);
  }
  return icons.filter(i => acc.has(i.code)).map(i => ({
    code: i.code,
    activities: acc.get(i.code)!.sort((a, b) => (b.date || '').localeCompare(a.date || '')),
  }));
}
