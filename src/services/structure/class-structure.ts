/**
 * src/services/structure/class-structure.ts
 *
 * «Estructura» d'una classe per compartir-la amb un altre docent: activitats
 * (amb rúbriques, fórmules, pesos, colors, títols abreujats) i els ajustos de
 * la classe (matèries pròpies, barem qualitatiu, categories amb percentatge, color
 * de la mitjana, format dels noms). SENSE cap dada d'alumnat: ni alumnes, ni notes, ni observacions,
 * ni assistència, ni plànol, ni equips.
 *
 * Es comparteix com a fitxer JSON: per Google Drive (com les rúbriques) o
 * descarregat i enviat per correu. Aquí hi ha la part pura (sense Drive ni
 * IndexedDB), que es pot provar.
 */

import { z } from 'zod';
import { Activity, Group } from '../../types/models';
import { activitySchema, groupSchema } from '../backup/backup-schema';
import { copyableActivities, isLikelyDuplicate, planActivityCopy } from '../activities/copy-activities';
import { hasManualOrder, sortActivityColumns } from '../activities/column-order';

export const STRUCTURE_FILE_PREFIX = 'Estructura_';
const STRUCTURE_GROUP_ID = 'estructura-compartida';
/** Camp temporal per conservar l'ordre de les columnes a través de planActivityCopy. */
const RANK = '__structureRank';

/** Còpia de les activitats amb el seu lloc a la graella (planActivityCopy esborra `position`). */
function withRank(activities: Activity[]): Activity[] {
  const sorted = sortActivityColumns(activities.filter(a => !a.isDeleted));
  const rank = new Map(sorted.map((a, i) => [a.id, i]));
  return activities.map(a => ({ ...a, [RANK]: rank.get(a.id) }) as Activity);
}

/** Posa `position` a partir del lloc conservat (o cap) i treu el camp temporal. */
function applyRank(activities: Activity[], keepOrder: boolean): Activity[] {
  const ordered = [...activities].sort((a, b) => ((a as any)[RANK] ?? 0) - ((b as any)[RANK] ?? 0));
  const position = new Map(ordered.map((a, i) => [a, i]));
  return activities.map(a => {
    const { [RANK]: _drop, ...rest } = a as any;
    return { ...rest, position: keepOrder ? position.get(a) : undefined } as Activity;
  });
}

/** Ajustos de la classe que viatgen amb l'estructura. */
const SETTINGS_KEYS = [
  'stage',
  'gradingMode',
  'customSubjects',
  'hiddenSubjects',
  'customQualitativeLevels',
  'averageColumnColor',
  'showGlobalAverageInReport',
  'studentNameFormat',
  'studentSortBy',
  // (sense les categories, les activitats arribaven sense i la nota de l'àrea sortia diferent)
  'gradeCategories',
] as const;

export type StructureSettings = Partial<Pick<Group, typeof SETTINGS_KEYS[number]>>;

export interface ClassStructureFile {
  app: 'Mestral';
  kind: 'CLASS_STRUCTURE';
  version: 1;
  sharedBy: string;
  sharedAt: string;
  /** Nom de la classe d'origen (proposta per a la classe nova). */
  sourceName: string;
  settings: StructureSettings;
  /** Activitats ja preparades: codis A1, A2… i fórmules amb aquests codis. */
  activities: Activity[];
}

export function structureFileName(groupName: string): string {
  const safe = groupName.replace(/[^a-zA-Z0-9àèéíòóúÀÈÉÍÒÓÚçÇ·_-]+/g, '_').slice(0, 80);
  return `${STRUCTURE_FILE_PREFIX}${safe}.json`;
}

/**
 * Prepara el fitxer d'estructura. Si una nota combinada triada fa servir
 * activitats no triades, s'hi afegeixen (si no, la fórmula quedaria trencada).
 */
export function buildClassStructure(options: {
  group: Group;
  activities: Activity[];
  selectedIds?: string[];
  sharedBy: string;
  now: string;
}): ClassStructureFile {
  const { group, activities, sharedBy, now } = options;
  const selectedIds = options.selectedIds ?? copyableActivities(activities).map(a => a.id);
  let n = 0;
  const plan = planActivityCopy({
    sourceGroup: group,
    sourceActivities: withRank(activities),
    selectedIds,
    targetGroup: { ...group, id: STRUCTURE_GROUP_ID } as Group,
    targetActivities: [],
    now,
    newId: () => `estructura-${++n}`,
  });

  const settings: StructureSettings = {};
  for (const key of SETTINGS_KEYS) {
    const value = group[key];
    if (value !== undefined) (settings as any)[key] = JSON.parse(JSON.stringify(value));
  }

  return {
    app: 'Mestral',
    kind: 'CLASS_STRUCTURE',
    version: 1,
    sharedBy,
    sharedAt: now,
    sourceName: group.name,
    settings,
    // Cap rastre de qui va editar cada activitat a l'origen
    // Si el docent havia ordenat les columnes a mà, l'ordre viatja com a `position`.
    activities: applyRank(plan.toCreate, hasManualOrder(activities)).map(a => ({
      ...a,
      groupId: STRUCTURE_GROUP_ID,
      updatedBy: undefined,
      isDeleted: false,
    })),
  };
}

const settingsSchema = groupSchema
  .pick({
    stage: true,
    gradingMode: true,
    customSubjects: true,
    hiddenSubjects: true,
    customQualitativeLevels: true,
    averageColumnColor: true,
    showGlobalAverageInReport: true,
    studentNameFormat: true,
    studentSortBy: true,
    gradeCategories: true,
  })
  .partial();

const structureFileSchema = z.object({
  app: z.literal('Mestral'),
  kind: z.literal('CLASS_STRUCTURE'),
  version: z.number(),
  sharedBy: z.string().max(256).optional().default(''),
  sharedAt: z.string().max(64).optional().default(''),
  sourceName: z.string().max(128).optional().default(''),
  settings: settingsSchema.optional().default({}),
  activities: z.array(activitySchema).max(2000),
});

/** Valida un fitxer d'estructura (de Drive o d'un fitxer descarregat). Null si no ho és. */
export function parseClassStructure(raw: unknown): ClassStructureFile | null {
  const parsed = structureFileSchema.safeParse(raw);
  if (!parsed.success) return null;
  const data = parsed.data as unknown as ClassStructureFile;
  // Només el que es pot copiar (mai assistència ni esborrades)
  return { ...data, activities: copyableActivities(data.activities) };
}

/** Grup «d'origen» fictici perquè planActivityCopy trobi les matèries pròpies. */
function structureSourceGroup(file: ClassStructureFile): Group {
  return { id: STRUCTURE_GROUP_ID, name: file.sourceName || 'Estructura', academicYear: '', createdAt: '', updatedAt: '', ...file.settings } as Group;
}

/** Ajustos per a una classe NOVA creada a partir de l'estructura. */
export function settingsForNewClass(file: ClassStructureFile): StructureSettings {
  return JSON.parse(JSON.stringify(file.settings ?? {}));
}

/**
 * Pla per aplicar l'estructura a una classe (nova o existent): activitats noves
 * amb codis a continuació dels de la classe, i matèries pròpies que falten.
 * Les activitats que la classe ja té (mateix títol i trimestre) no es dupliquen.
 */
export function planStructureImport(options: {
  file: ClassStructureFile;
  targetGroup: Group;
  targetActivities: Activity[];
  now: string;
  newId: () => string;
}) {
  const { file, targetGroup, targetActivities, now, newId } = options;
  const skipped = file.activities.filter(a => isLikelyDuplicate(a, targetActivities));
  const selectedIds = file.activities.filter(a => !skipped.includes(a)).map(a => a.id);
  const plan = planActivityCopy({
    sourceGroup: structureSourceGroup(file),
    sourceActivities: withRank(file.activities),
    selectedIds,
    targetGroup,
    targetActivities,
    now,
    newId,
  });
  // A una classe buida es conserva l'ordre manual de l'estructura; a una classe
  // amb activitats, les noves van al final (com quan se'n crea una).
  const keepOrder = !targetActivities.some(a => !a.isDeleted) && hasManualOrder(file.activities);
  return { ...plan, toCreate: applyRank(plan.toCreate, keepOrder), skippedDuplicates: skipped.map(a => a.title) };
}
