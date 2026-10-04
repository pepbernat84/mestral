/**
 * src/services/activities/column-colors.ts
 *
 * Colors de les columnes de la graella: cada activitat en pot tenir un
 * (Activity.color) i la columna de mitjana el seu (Group.averageColumnColor).
 *
 * Es desa la clau del color ('teal', 'rose'…), no el CSS: així es pot canviar
 * l'aspecte sense tocar les dades, i una clau desconeguda (d'una versió futura)
 * simplement es mostra sense color.
 *
 * Les classes són literals perquè Tailwind les trobi en compilar.
 */

export interface ColumnColor {
  key: string;
  label: string;
  /** Mostra del selector. */
  swatch: string;
  /** Capçalera de la columna. */
  header: string;
  headerHover: string;
  /** Cel·les de la columna (to molt suau, les notes s'han de llegir bé). */
  cell: string;
  /** Columna de mitjana: fons opac (queda fixada a la dreta i passa per sobre). */
  solidCell: string;
  solidCellHover: string;
  border: string;
}

export const COLUMN_COLORS: ColumnColor[] = [
  { key: 'sky', label: 'Blau', swatch: 'bg-sky-400', header: 'bg-sky-100 text-sky-950', headerHover: 'hover:bg-sky-200/70', cell: 'bg-sky-50/70', solidCell: 'bg-sky-50', solidCellHover: 'bg-sky-100', border: 'border-sky-300' },
  { key: 'teal', label: 'Turquesa', swatch: 'bg-teal-400', header: 'bg-teal-100 text-teal-950', headerHover: 'hover:bg-teal-200/70', cell: 'bg-teal-50/70', solidCell: 'bg-teal-50', solidCellHover: 'bg-teal-100', border: 'border-teal-300' },
  { key: 'emerald', label: 'Verd', swatch: 'bg-emerald-400', header: 'bg-emerald-100 text-emerald-950', headerHover: 'hover:bg-emerald-200/70', cell: 'bg-emerald-50/70', solidCell: 'bg-emerald-50', solidCellHover: 'bg-emerald-100', border: 'border-emerald-300' },
  { key: 'lime', label: 'Llima', swatch: 'bg-lime-400', header: 'bg-lime-100 text-lime-950', headerHover: 'hover:bg-lime-200/70', cell: 'bg-lime-50/70', solidCell: 'bg-lime-50', solidCellHover: 'bg-lime-100', border: 'border-lime-300' },
  { key: 'amber', label: 'Groc', swatch: 'bg-amber-400', header: 'bg-amber-100 text-amber-950', headerHover: 'hover:bg-amber-200/70', cell: 'bg-amber-50/70', solidCell: 'bg-amber-50', solidCellHover: 'bg-amber-100', border: 'border-amber-300' },
  { key: 'orange', label: 'Taronja', swatch: 'bg-orange-400', header: 'bg-orange-100 text-orange-950', headerHover: 'hover:bg-orange-200/70', cell: 'bg-orange-50/70', solidCell: 'bg-orange-50', solidCellHover: 'bg-orange-100', border: 'border-orange-300' },
  { key: 'rose', label: 'Vermell', swatch: 'bg-rose-400', header: 'bg-rose-100 text-rose-950', headerHover: 'hover:bg-rose-200/70', cell: 'bg-rose-50/70', solidCell: 'bg-rose-50', solidCellHover: 'bg-rose-100', border: 'border-rose-300' },
  { key: 'pink', label: 'Rosa', swatch: 'bg-pink-400', header: 'bg-pink-100 text-pink-950', headerHover: 'hover:bg-pink-200/70', cell: 'bg-pink-50/70', solidCell: 'bg-pink-50', solidCellHover: 'bg-pink-100', border: 'border-pink-300' },
  { key: 'violet', label: 'Lila', swatch: 'bg-violet-400', header: 'bg-violet-100 text-violet-950', headerHover: 'hover:bg-violet-200/70', cell: 'bg-violet-50/70', solidCell: 'bg-violet-50', solidCellHover: 'bg-violet-100', border: 'border-violet-300' },
  { key: 'slate', label: 'Gris', swatch: 'bg-slate-400', header: 'bg-slate-200 text-slate-900', headerHover: 'hover:bg-slate-300/70', cell: 'bg-slate-100/70', solidCell: 'bg-slate-100', solidCellHover: 'bg-slate-200', border: 'border-slate-400' },
];

/** El color d'una clau, o undefined (cap color, o una clau que no coneixem). */
export function columnColor(key?: string | null): ColumnColor | undefined {
  return key ? COLUMN_COLORS.find(c => c.key === key) : undefined;
}

/** Color per defecte de la columna de mitjana (el de sempre). */
export const DEFAULT_AVERAGE_COLOR = 'sky';
