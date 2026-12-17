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
 *
 * v1.23: més intensos (abans les cel·les eren gairebé blanques i no es veien)
 * i més varietat; ordenats per to. Les claus antigues es mantenen.
 */

export interface ColumnColor {
  key: string;
  label: string;
  /** Mostra del selector. */
  swatch: string;
  /** Capçalera de la columna. */
  header: string;
  headerHover: string;
  /** Cel·les de la columna (to clar però visible: les notes s'han de llegir bé). */
  cell: string;
  /** Columna de mitjana: fons opac (queda fixada a la dreta i passa per sobre). */
  solidCell: string;
  solidCellHover: string;
  border: string;
  /**
   * No s'ofereix al selector (v1.35): vermells, verds i grocs es confonen amb
   * els colors de les notes (suspès, assolit…); v1.40: tampoc turquesa, rosa,
   * fúcsia, blau i morat (massa semblants als nivells o entre ells). Queden 6.
   * Les columnes que ja el tenen el conserven.
   */
  legacy?: boolean;
}

export const COLUMN_COLORS: ColumnColor[] = [
  { key: 'red', label: 'Vermell', swatch: 'bg-red-500', header: 'bg-red-300 text-red-950', headerHover: 'hover:bg-red-400/80', cell: 'bg-red-100', solidCell: 'bg-red-100', solidCellHover: 'bg-red-200', border: 'border-red-500' , legacy: true },
  { key: 'orange', label: 'Taronja', swatch: 'bg-orange-500', header: 'bg-orange-300 text-orange-950', headerHover: 'hover:bg-orange-400/80', cell: 'bg-orange-100', solidCell: 'bg-orange-100', solidCellHover: 'bg-orange-200', border: 'border-orange-500' , legacy: true },
  { key: 'amber', label: 'Mel', swatch: 'bg-amber-500', header: 'bg-amber-300 text-amber-950', headerHover: 'hover:bg-amber-400/80', cell: 'bg-amber-100', solidCell: 'bg-amber-100', solidCellHover: 'bg-amber-200', border: 'border-amber-500' , legacy: true },
  { key: 'yellow', label: 'Groc', swatch: 'bg-yellow-500', header: 'bg-yellow-300 text-yellow-950', headerHover: 'hover:bg-yellow-400/80', cell: 'bg-yellow-100', solidCell: 'bg-yellow-100', solidCellHover: 'bg-yellow-200', border: 'border-yellow-500' , legacy: true },
  { key: 'lime', label: 'Llima', swatch: 'bg-lime-500', header: 'bg-lime-300 text-lime-950', headerHover: 'hover:bg-lime-400/80', cell: 'bg-lime-100', solidCell: 'bg-lime-100', solidCellHover: 'bg-lime-200', border: 'border-lime-500' , legacy: true },
  { key: 'green', label: 'Verd', swatch: 'bg-green-500', header: 'bg-green-300 text-green-950', headerHover: 'hover:bg-green-400/80', cell: 'bg-green-100', solidCell: 'bg-green-100', solidCellHover: 'bg-green-200', border: 'border-green-500' , legacy: true },
  { key: 'emerald', label: 'Maragda', swatch: 'bg-emerald-500', header: 'bg-emerald-300 text-emerald-950', headerHover: 'hover:bg-emerald-400/80', cell: 'bg-emerald-100', solidCell: 'bg-emerald-100', solidCellHover: 'bg-emerald-200', border: 'border-emerald-500' , legacy: true },
  { key: 'teal', label: 'Turquesa', swatch: 'bg-teal-500', header: 'bg-teal-300 text-teal-950', headerHover: 'hover:bg-teal-400/80', cell: 'bg-teal-100', solidCell: 'bg-teal-100', solidCellHover: 'bg-teal-200', border: 'border-teal-500' , legacy: true },
  { key: 'cyan', label: 'Cian', swatch: 'bg-cyan-500', header: 'bg-cyan-300 text-cyan-950', headerHover: 'hover:bg-cyan-400/80', cell: 'bg-cyan-100', solidCell: 'bg-cyan-100', solidCellHover: 'bg-cyan-200', border: 'border-cyan-500' },
  { key: 'sky', label: 'Blau cel', swatch: 'bg-sky-500', header: 'bg-sky-300 text-sky-950', headerHover: 'hover:bg-sky-400/80', cell: 'bg-sky-100', solidCell: 'bg-sky-100', solidCellHover: 'bg-sky-200', border: 'border-sky-500' },
  { key: 'blue', label: 'Blau', swatch: 'bg-blue-500', header: 'bg-blue-300 text-blue-950', headerHover: 'hover:bg-blue-400/80', cell: 'bg-blue-100', solidCell: 'bg-blue-100', solidCellHover: 'bg-blue-200', border: 'border-blue-500' , legacy: true },
  { key: 'indigo', label: 'Indi', swatch: 'bg-indigo-500', header: 'bg-indigo-300 text-indigo-950', headerHover: 'hover:bg-indigo-400/80', cell: 'bg-indigo-100', solidCell: 'bg-indigo-100', solidCellHover: 'bg-indigo-200', border: 'border-indigo-500' },
  { key: 'violet', label: 'Lila', swatch: 'bg-violet-500', header: 'bg-violet-300 text-violet-950', headerHover: 'hover:bg-violet-400/80', cell: 'bg-violet-100', solidCell: 'bg-violet-100', solidCellHover: 'bg-violet-200', border: 'border-violet-500' },
  { key: 'purple', label: 'Morat', swatch: 'bg-purple-500', header: 'bg-purple-300 text-purple-950', headerHover: 'hover:bg-purple-400/80', cell: 'bg-purple-100', solidCell: 'bg-purple-100', solidCellHover: 'bg-purple-200', border: 'border-purple-500' , legacy: true },
  { key: 'fuchsia', label: 'Fúcsia', swatch: 'bg-fuchsia-500', header: 'bg-fuchsia-300 text-fuchsia-950', headerHover: 'hover:bg-fuchsia-400/80', cell: 'bg-fuchsia-100', solidCell: 'bg-fuchsia-100', solidCellHover: 'bg-fuchsia-200', border: 'border-fuchsia-500' , legacy: true },
  { key: 'pink', label: 'Rosa', swatch: 'bg-pink-500', header: 'bg-pink-300 text-pink-950', headerHover: 'hover:bg-pink-400/80', cell: 'bg-pink-100', solidCell: 'bg-pink-100', solidCellHover: 'bg-pink-200', border: 'border-pink-500' , legacy: true },
  { key: 'rose', label: 'Gerd', swatch: 'bg-rose-500', header: 'bg-rose-300 text-rose-950', headerHover: 'hover:bg-rose-400/80', cell: 'bg-rose-100', solidCell: 'bg-rose-100', solidCellHover: 'bg-rose-200', border: 'border-rose-500' , legacy: true },
  { key: 'stone', label: 'Pedra', swatch: 'bg-stone-500', header: 'bg-stone-300 text-stone-950', headerHover: 'hover:bg-stone-400/80', cell: 'bg-stone-200', solidCell: 'bg-stone-200', solidCellHover: 'bg-stone-300', border: 'border-stone-500' },
  { key: 'slate', label: 'Gris', swatch: 'bg-slate-500', header: 'bg-slate-300 text-slate-950', headerHover: 'hover:bg-slate-400/80', cell: 'bg-slate-200', solidCell: 'bg-slate-200', solidCellHover: 'bg-slate-300', border: 'border-slate-500' },
];

/** Els colors que es poden triar (més el que ja tingui la columna, si és antic). */
export function pickableColumnColors(current?: string | null): ColumnColor[] {
  return COLUMN_COLORS.filter(c => !c.legacy || c.key === current);
}

/** El color d'una clau, o undefined (cap color, o una clau que no coneixem). */
export function columnColor(key?: string | null): ColumnColor | undefined {
  return key ? COLUMN_COLORS.find(c => c.key === key) : undefined;
}

/** Color per defecte de la columna de mitjana (el de sempre). */
export const DEFAULT_AVERAGE_COLOR = 'sky';
