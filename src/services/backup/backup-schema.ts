/**
 * src/services/backup/backup-schema.ts
 *
 * Zod schema validation for Mestral backup files.
 * Validates the structure of imported backup payloads before touching IndexedDB,
 * preventing data corruption or XSS injection from malicious backup files.
 */

import { z } from 'zod';
import { RUBRIC_LIMITS, normalizeRubricCriteria } from '../rubrics/rubric-normalize';

// ==========================================
// PRIMITIVE FIELD SCHEMAS
// ==========================================

// Zod v4: datetime() and string regex union
const isoDateString = z.string().regex(/^\d{4}-\d{2}-\d{2}/, 'Invalid ISO date');
const uuidLike      = z.string().min(1).max(128);
const termSchema    = z.enum(['T1', 'T2', 'T3']);

// ⚠️ TOLERÀNCIA (auditoria de novembre de 2026)
//
// Aquest esquema valida el fitxer de Drive de cada classe. Si una dada que el
// docent pot escriure a Mestral no hi passa, el fitxer queda il·legible PER A
// TOTHOM («format que Mestral no reconeix») i la classe deixa de sincronitzar-se
// a tots els dispositius. Per això:
//  - els límits de text són molt amples (la interfície no en posa cap): només
//    protegeixen d'un fitxer monstruós, no jutgen el que escriu el docent;
//  - no hi ha longituds mínimes (un títol o un curs buit no és cap perill);
//  - un nombre no finit (NaN, Infinity) arriba al JSON com a `null`: es llegeix
//    com a 0 (o com a absent si el camp és opcional) en lloc de rebutjar-ho tot;
//  - TOTS els objectes són «loose», també els niats: un camp que aquesta versió
//    no coneix es conserva (abans s'esborrava en llegir el fitxer).
const TEXT_S = 1_024;      // noms, títols, codis
const TEXT_M = 20_000;     // descripcions, comentaris
const TEXT_L = 1_000_000;  // diari d'aula, textos llargs

const finite = (v: unknown): number | undefined => {
  if (typeof v === 'number') return Number.isFinite(v) ? v : undefined;
  if (typeof v === 'string' && v.trim() !== '' && Number.isFinite(Number(v))) return Number(v);
  return undefined;
};
/** Nombre obligatori: un valor no finit (o `null`, que és com arriba un NaN) es llegeix com a 0. */
const num = (min = -1e9, max = 1e9) => z.preprocess(v => finite(v) ?? (v === null || typeof v === 'number' ? 0 : v), z.number().min(min).max(max));
/** Nombre opcional: un valor no finit o `null` es llegeix com a absent. */
const optNum = (min = -1e9, max = 1e9) => z.preprocess(v => (v === null || typeof v === 'number' ? finite(v) : v), z.number().min(min).max(max).optional());

// ⚠️ IMPORTANT: aquest fitxer ha de reflectir src/types/models.ts.
//
// Les entitats són «loose»: els camps que no estiguin declarats aquí es CONSERVEN
// tal qual en lloc d'eliminar-se. Raó: un docent amb una versió antiga de l'app
// (PWA encara no actualitzada) que sincronitza una classe compartida no ha de
// esborrar els camps que la versió nova del co-tutor ja fa servir. Els camps
// declarats sí que es validen (tipus, mida) per protegir IndexedDB.
const evalTypeSchema = z.enum(['NUMERIC', 'QUALITATIVE', 'RUBRIC', 'CALCULATED', 'ATTENDANCE']);


const subjectSchema = z.string().max(TEXT_S).optional();

// ==========================================
// ENTITY SCHEMAS
// ==========================================

const baseEntitySchema = z.looseObject({
  id:        uuidLike,
  createdAt: isoDateString.optional(),
  updatedAt: isoDateString,
  updatedBy: z.string().max(TEXT_S).optional(),
  isDeleted: z.boolean().optional(),
});

// Plànol de l'aula (Group.seatingChart)
const seatingChartSchema = z.looseObject({
  rows:         num(0, 500),
  cols:         num(0, 500),
  activeDesks:  z.array(z.string().max(64)).max(250_000),
  assignments:  z.record(z.string().max(64), z.string().max(128)),
  templateId:   z.string().max(TEXT_S).optional(),
  templateName: z.string().max(TEXT_S).optional(),
  // Porta, finestres, pissarra i taula del docent (Group.seatingChart.decorations)
  decorations: z.looseObject({
    doorPosition:        z.string().max(64).optional(),
    windowPosition:      z.string().max(64).optional(),
    boardPosition:       z.string().max(64).optional(),
    teacherDeskPosition: z.string().max(64).optional(),
  }).optional(),
});

// Equips cooperatius (Group.cooperativeSets)
const cooperativeTeamMemberSchema = z.looseObject({
  studentId: uuidLike,
  role:      z.string().max(TEXT_S).optional(),
});

const cooperativeTeamSchema = z.looseObject({
  id:      uuidLike,
  name:    z.string().max(TEXT_S),
  color:   z.string().max(TEXT_S),
  members: z.array(cooperativeTeamMemberSchema).max(500),
});

const cooperativeGroupSetSchema = z.looseObject({
  id:        uuidLike,
  groupId:   uuidLike,
  title:     z.string().max(TEXT_S),
  createdAt: isoDateString.optional(),
  updatedAt: isoDateString.optional(),
  teams:     z.array(cooperativeTeamSchema).max(200),
  unassignedStudentIds: z.array(uuidLike).max(500).optional(),
});

export const groupSchema = baseEntitySchema.extend({
  name:         z.string().max(TEXT_S),
  academicYear: z.string().max(TEXT_S),
  description:  z.string().max(TEXT_M).optional(),
  driveFileId:  z.string().max(256).optional(),
  syncEnabled:  z.boolean().optional(),
  stage:        z.enum(['EP', 'ESO', 'BATX', 'ALTRE']).optional(),
  gradingMode:  z.enum(['QUALITATIVE', 'NUMERIC']).optional(),
  schoolName:   z.string().max(TEXT_S).optional(),
  reportHeader: z.string().max(TEXT_M).optional(),
  // Logotip del centre (imatge petita en text, ja reduïda en desar-la). Sense
  // comprovar-ne el format aquí: un logotip estrany no ha de fer rebutjar tota la
  // còpia; es comprova en mostrar-lo (isValidLogo, school-logo.ts).
  schoolLogo:   z.string().max(400_000).optional(),
  // Llindars dels avisos de risc (valors estranys es corregeixen en llegir-los: resolveRiskRules)
  riskRules:    z.looseObject({}).optional(),
  receivedAreaGrades: z.array(z.looseObject({
    id:     z.string().max(200),
    area:   z.string().max(TEXT_S),
    term:   z.string().max(10),
    grades: z.record(z.string().max(128), z.looseObject({ score: z.number().min(0).max(10) })),
  })).max(500).optional(),
  // (els valors estranys es corregeixen en llegir-les: groupIcons)
  gradeIcons: z.array(z.looseObject({ id: z.string().max(128) })).max(500).optional(),
  // (els valors estranys es corregeixen en llegir-los: planner.ts)
  timetable: z.array(z.looseObject({ id: z.string().max(128) })).max(1000).optional(),
  daysOff: z.array(z.looseObject({ id: z.string().max(128) })).max(1000).optional(),
  sessionPlans: z.record(z.string().max(200), z.looseObject({ text: z.string().max(TEXT_L).optional() })).optional(),
  customSubjects: z.array(z.any()).optional(),
  hiddenSubjects: z.array(z.string().max(TEXT_S)).max(1000).optional(),
  customQualitativeLevels: z.array(z.any()).optional(),
  lastSyncedAt: isoDateString.optional(),
  seatingChart: seatingChartSchema.optional(),
  cooperativeSets: z.array(cooperativeGroupSetSchema).max(1000).optional(),
  // Format i ordre dels noms i color de la mitjana. Text lliure (no enum): un
  // valor nou d'una versió futura no ha de fer rebutjar la còpia sencera.
  studentNameFormat: z.string().max(64).optional(),
  studentSortBy:     z.string().max(64).optional(),
  averageColumnColor: z.string().max(64).optional(),
  showGlobalAverageInReport: z.boolean().optional(),
});


// (les entrades estranyes s'ignoren en llegir-les: attachmentsOf)
const attachmentsSchema = z.array(z.looseObject({ id: z.string().max(128) })).max(200).optional();

export const studentSchema = baseEntitySchema.extend({
  attachments:  attachmentsSchema,
  groupId:      uuidLike,
  erased:       z.boolean().optional(),
  gestibId:     z.string().max(TEXT_S).optional(),
  name:         z.string().max(TEXT_S),
  firstSurname: z.string().max(TEXT_S),
  secondSurname: z.string().max(TEXT_S).optional(),
  fullName:     z.string().max(TEXT_S),
  // avatarUrl: validate it is a data URI image or https URL, and cap size to ~200KB Base64
  avatarUrl:    z.string()
                  .max(300_000) // ~225KB image after Base64 encoding — reject unusually large payloads
                  .refine(
                    v => v.startsWith('data:image/') || v.startsWith('https://'),
                    { message: 'avatarUrl must be a data URI image or HTTPS URL' }
                  )
                  .optional(),
  // Sense `.email()`: el correu ve tal qual de la llista de GestIB ("-", un espai,
  // un domini mal escrit...) i és un camp purament informatiu. Rebutjar la còpia
  // sencera per això deixava el docent amb un fitxer xifrat que no podia obrir.
  email:        z.string().max(TEXT_S).optional(),
  // Límits generosos: un text llarg no ha de fer rebutjar el fitxer de Drive sencer
  notes:        z.string().max(TEXT_L).optional(),
  reportComment: z.string().max(TEXT_L).optional(),
  reportComments: z.looseObject({
    T1:  z.string().max(TEXT_L).optional(),
    T2:  z.string().max(TEXT_L).optional(),
    T3:  z.string().max(TEXT_L).optional(),
    ALL: z.string().max(TEXT_L).optional(),
  }).optional(),
  support: z.looseObject({
    profiles: z.array(z.string().max(TEXT_S)).max(50).optional(),
    acsAreas: z.array(z.string().max(TEXT_S)).max(100).optional(),
    piAreas:  z.array(z.string().max(TEXT_S)).max(100).optional(),
    note:     z.string().max(TEXT_M).optional(),
  }).optional(),
  observations: z.array(z.looseObject({
    id:        uuidLike,
    date:      isoDateString,
    tag:       z.string().max(TEXT_S).optional(),
    text:      z.string().max(TEXT_L),
    author:    z.string().max(TEXT_S).optional(),
  })).max(20_000).optional(),
  familyMeetings: z.array(z.looseObject({
    id:         uuidLike,
    date:       isoDateString,
    attendees:  z.string().max(TEXT_M).optional(),
    summary:    z.string().max(TEXT_L),
    agreements: z.string().max(TEXT_L).optional(),
  })).max(5000).optional(),
});

const rubricLevelSchema = z.looseObject({
  title:       z.string().max(RUBRIC_LIMITS.levelTitle),
  points:      num(0, 1000),
  description: z.string().max(RUBRIC_LIMITS.levelDescription),
});

// Els criteris es normalitzen abans de validar-los (rubric-normalize.ts): un
// títol que falta, buit o massa llarg no ha de fer rebutjar el fitxer sencer
// de la classe (abans, «El fitxer de Drive té un format que no reconeixem»).
const rubricCriterionConfigSchema = z.looseObject({
  id:          uuidLike,
  title:       z.string().max(RUBRIC_LIMITS.criterionTitle),
  description: z.string().max(RUBRIC_LIMITS.criterionDescription).optional(),
  weight:      num(0, 100),
  // (sense mínim: un criteri que s'ha quedat sense nivells no ha de fer rebutjar el fitxer)
  levels:      z.array(rubricLevelSchema).max(50),
});
const rubricCriteriaSchema = (max: number) => z.preprocess(normalizeRubricCriteria, z.array(rubricCriterionConfigSchema).max(Math.max(max, 200)));

const activityConfigSchema = z.looseObject({
  numericConfig: z.looseObject({
    minScore: num(),
    maxScore: num(),
    step:     num(),
  }).optional(),
  qualitativeConfig: z.looseObject({
    allowedLevels: z.array(z.any()).optional(),
  }).optional(),
  rubricConfig: z.looseObject({
    criteria: rubricCriteriaSchema(20),
  }).optional(),
  calculatedConfig: z.looseObject({
    formula:       z.string().max(TEXT_M),
    decimalPlaces: optNum(0, 20),
  }).optional(),
}).optional();

export const activitySchema = baseEntitySchema.extend({
  groupId:        uuidLike,
  title:          z.string().max(TEXT_S),
  subject:        subjectSchema,
  subjects:       z.array(z.string().max(TEXT_S)).max(200).optional(),
  subjectWeights: z.record(z.string().max(TEXT_S), num()).optional(),
  description:    z.string().max(TEXT_M).optional(),
  // Normalment YYYY-MM-DD, però les còpies antigues poden dur un ISO complet:
  // no anclam el final per no rebutjar el fitxer sencer per aquest detall.
  date:           z.string().regex(/^\d{4}-\d{2}-\d{2}/),
  term:           termSchema,
  isAreaGrade:    z.boolean().optional(),
  studentIds:     z.array(uuidLike).max(5000).optional(),
  locked:         z.boolean().optional(),
  weight:         num(),
  evaluationType: evalTypeSchema,
  config:         activityConfigSchema,
  // Codi estable de fórmula ('A1', 'A2'...). Si no es declara aquí, restaurar una
  // còpia el buidaria i totes les fórmules del grup passarien a apuntar a una altra banda.
  code:           z.string().max(64).optional(),
  // Ordre de la columna triat pel docent (arrossegant). Opcional: sense, va per data.
  position:       optNum(),
  shortTitle:     z.string().max(TEXT_S).optional(),
  color:          z.string().max(64).optional(),
});

// Grade value: polymorphic union
const numericGradeValueSchema = z.looseObject({
  type:     z.literal('NUMERIC'),
  score:    num(),
  maxScore: optNum(),
});

const qualitativeGradeValueSchema = z.looseObject({
  type:  z.literal('QUALITATIVE'),
  // El codi del nivell el tria el docent a la configuració del grup (text lliure)
  level: z.string().max(TEXT_S),
  label: z.string().max(TEXT_S).optional(),
});

const rubricCriterionScoreSchema = z.looseObject({
  criterionId:         uuidLike,
  criterionTitle:      z.string().max(TEXT_S),
  selectedLevelIndex:  num(-1, 1000),
  points:              num(),
  maxPoints:           num(),
});

const rubricGradeValueSchema = z.looseObject({
  type:         z.literal('RUBRIC'),
  criteria:     z.record(z.string(), rubricCriterionScoreSchema),
  totalScore:   num(),
  maxTotalScore:num(),
  percentage:   num(),
});

const calculatedGradeValueSchema = z.looseObject({
  type:      z.literal('CALCULATED'),
  score:     num(),
  formula:   z.string().max(TEXT_M),
  breakdown: z.string().max(TEXT_L).optional(),
});

const attendanceGradeValueSchema = z.looseObject({
  type:   z.literal('ATTENDANCE'),
  status: z.enum(['PRESENT', 'ABSENT', 'LATE', 'EXCUSED']),
});

const gradeValueSchema = z.discriminatedUnion('type', [
  numericGradeValueSchema,
  qualitativeGradeValueSchema,
  rubricGradeValueSchema,
  calculatedGradeValueSchema,
  attendanceGradeValueSchema,
]);

export const gradeSchema = baseEntitySchema.extend({
  studentId:  uuidLike,
  activityId: uuidLike,
  groupId:    uuidLike,
  value:      gradeValueSchema.nullable().optional(),
  feedback:   z.string().max(TEXT_M).optional(),
  attachments: attachmentsSchema,
  icons:      z.record(z.string().max(TEXT_S), z.boolean()).optional(),
});

export const commentPhraseSchema = baseEntitySchema.extend({
  text:     z.string().max(TEXT_M),
  area:     z.string().max(TEXT_S).optional(),
  level:    z.string().max(TEXT_S).optional(),
  category: z.string().max(TEXT_S).optional(),
});

export const rubricTemplateSchema = baseEntitySchema.extend({
  title:       z.string().max(TEXT_S),
  category:    z.string().max(TEXT_S),
  description: z.string().max(TEXT_M).optional(),
  isDefault:   z.boolean().optional(),
  criteria:    rubricCriteriaSchema(20),
});

// ==========================================
// TOP-LEVEL BACKUP PAYLOAD SCHEMA
// ==========================================

export const backupPayloadSchema = z.object({
  version:    z.string().max(16),
  exportedAt: isoDateString.optional(),
  app:        z.union([z.literal('Mestral'), z.literal('Notes Catilena')]),
  data: z.object({
    groups:           z.array(groupSchema).max(500),
    students:         z.array(studentSchema).max(10_000),
    activities:       z.array(activitySchema).max(50_000),
    grades:           z.array(gradeSchema).max(500_000),
    rubric_templates: z.array(rubricTemplateSchema).max(1000).optional(),
    comment_phrases: z.array(commentPhraseSchema).max(5000).optional(),
  }),
});

export type BackupPayload = z.infer<typeof backupPayloadSchema>;

/**
 * Validates a parsed JSON object against the full backup schema.
 * Returns { success: true, data } or { success: false, errors: string[] }
 */
export function validateBackupPayload(raw: unknown): { success: true; data: BackupPayload } | { success: false; errors: string[] } {
  const result = backupPayloadSchema.safeParse(raw);

  if (result.success) {
    return { success: true, data: result.data };
  }

  const errors = result.error.issues.map(issue => {
    const path = issue.path.join(' → ');
    return path ? `[${path}] ${issue.message}` : issue.message;
  });

  return { success: false, errors };
}

// ==========================================
// FITXER DE SINCRONITZACIÓ DE GOOGLE DRIVE
// ==========================================
// El fitxer d'una classe pot venir compartit per un altre docent (o haver estat
// alterat a Drive). Fins ara s'escrivia a IndexedDB tal qual. Reutilitzam els
// mateixos esquemes que les còpies de seguretat: la forma de les entitats és la
// mateixa i així només hi ha una definició a mantenir.

export const syncPayloadSchema = z.object({
  version:      z.number().int().min(1).max(100),
  groupId:      uuidLike,
  groupName:    z.string().max(TEXT_S),
  academicYear: z.string().max(TEXT_S),
  lastSyncedAt: isoDateString,
  syncedBy:     z.string().max(256),
  deviceOrigin: z.string().max(64),
  /** Qui hi desa i des de quin dispositiu (device-presence.ts). Opcional: els fitxers antics no en tenen. */
  devices: z.record(z.string().max(64), z.object({
    email:        z.string().max(256),
    name:         z.string().max(128).optional(),
    label:        z.string().max(128),
    lastSyncedAt: isoDateString,
    appVersion:   z.string().max(32).optional(),
  })).optional(),
  devicesSince: isoDateString.optional(),
  entities: z.object({
    group:      groupSchema,
    students:   z.array(studentSchema).max(10_000),
    activities: z.array(activitySchema).max(50_000),
    grades:     z.array(gradeSchema).max(500_000),
  }),
});

export type ValidatedSyncPayload = z.infer<typeof syncPayloadSchema>;

export function validateSyncPayload(
  raw: unknown
): { success: true; data: ValidatedSyncPayload } | { success: false; errors: string[] } {
  const result = syncPayloadSchema.safeParse(raw);
  if (result.success) {
    return { success: true, data: result.data };
  }
  const errors = result.error.issues.map(issue => {
    const path = issue.path.join(' → ');
    return path ? `[${path}] ${issue.message}` : issue.message;
  });
  return { success: false, errors };
}
