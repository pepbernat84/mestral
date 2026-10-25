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

// ⚠️ IMPORTANT: aquest fitxer ha de reflectir src/types/models.ts.
//
// Les entitats són «loose»: els camps que no estiguin declarats aquí es CONSERVEN
// tal qual en lloc d'eliminar-se. Raó: un docent amb una versió antiga de l'app
// (PWA encara no actualitzada) que sincronitza una classe compartida no ha de
// esborrar els camps que la versió nova del co-tutor ja fa servir. Els camps
// declarats sí que es validen (tipus, mida) per protegir IndexedDB.
const evalTypeSchema = z.enum(['NUMERIC', 'QUALITATIVE', 'RUBRIC', 'CALCULATED', 'ATTENDANCE']);


const subjectSchema = z.string().max(64).optional();

// ==========================================
// ENTITY SCHEMAS
// ==========================================

const baseEntitySchema = z.looseObject({
  id:        uuidLike,
  createdAt: isoDateString.optional(),
  updatedAt: isoDateString,
  updatedBy: z.string().max(256).optional(),
  isDeleted: z.boolean().optional(),
});

// Plànol de l'aula (Group.seatingChart)
const seatingChartSchema = z.looseObject({
  rows:         z.number().int().min(0).max(50),
  cols:         z.number().int().min(0).max(50),
  activeDesks:  z.array(z.string().max(32)).max(2500),
  assignments:  z.record(z.string().max(32), z.string().max(128)),
  templateId:   z.string().max(128).optional(),
  templateName: z.string().max(256).optional(),
  // Porta, finestres, pissarra i taula del docent (Group.seatingChart.decorations)
  decorations: z.looseObject({
    doorPosition:        z.string().max(16).optional(),
    windowPosition:      z.string().max(16).optional(),
    boardPosition:       z.string().max(16).optional(),
    teacherDeskPosition: z.string().max(16).optional(),
  }).optional(),
});

// Equips cooperatius (Group.cooperativeSets)
const cooperativeTeamMemberSchema = z.looseObject({
  studentId: uuidLike,
  role:      z.string().max(64).optional(),
});

const cooperativeTeamSchema = z.looseObject({
  id:      uuidLike,
  name:    z.string().max(128),
  color:   z.string().max(64),
  members: z.array(cooperativeTeamMemberSchema).max(60),
});

const cooperativeGroupSetSchema = z.looseObject({
  id:        uuidLike,
  groupId:   uuidLike,
  title:     z.string().max(256),
  createdAt: isoDateString,
  updatedAt: isoDateString,
  teams:     z.array(cooperativeTeamSchema).max(30),
  unassignedStudentIds: z.array(uuidLike).max(500).optional(),
});

export const groupSchema = baseEntitySchema.extend({
  name:         z.string().min(1).max(128),
  academicYear: z.string().min(4).max(16),
  description:  z.string().max(512).optional(),
  driveFileId:  z.string().max(256).optional(),
  syncEnabled:  z.boolean().optional(),
  stage:        z.enum(['EP', 'ESO', 'BATX', 'ALTRE']).optional(),
  gradingMode:  z.enum(['QUALITATIVE', 'NUMERIC']).optional(),
  schoolName:   z.string().max(256).optional(),
  reportHeader: z.string().max(1024).optional(),
  customSubjects: z.array(z.any()).optional(),
  hiddenSubjects: z.array(z.string().max(64)).max(100).optional(),
  customQualitativeLevels: z.array(z.any()).optional(),
  lastSyncedAt: isoDateString.optional(),
  seatingChart: seatingChartSchema.optional(),
  cooperativeSets: z.array(cooperativeGroupSetSchema).max(100).optional(),
  // Format i ordre dels noms i color de la mitjana. Text lliure (no enum): un
  // valor nou d'una versió futura no ha de fer rebutjar la còpia sencera.
  studentNameFormat: z.string().max(32).optional(),
  studentSortBy:     z.string().max(32).optional(),
  averageColumnColor: z.string().max(32).optional(),
  showGlobalAverageInReport: z.boolean().optional(),
});


export const studentSchema = baseEntitySchema.extend({
  groupId:      uuidLike,
  gestibId:     z.string().max(64).optional(),
  name:         z.string().max(128),
  firstSurname: z.string().max(128),
  secondSurname: z.string().max(128).optional(),
  fullName:     z.string().min(1).max(256),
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
  email:        z.string().max(256).optional(),
  // Límits generosos: un text llarg no ha de fer rebutjar el fitxer de Drive sencer
  notes:        z.string().max(50_000).optional(),
  reportComment: z.string().max(10_000).optional(),
  reportComments: z.looseObject({
    T1:  z.string().max(10_000).optional(),
    T2:  z.string().max(10_000).optional(),
    T3:  z.string().max(10_000).optional(),
    ALL: z.string().max(10_000).optional(),
  }).optional(),
  familyMeetings: z.array(z.looseObject({
    id:         uuidLike,
    date:       isoDateString,
    attendees:  z.string().max(256).optional(),
    summary:    z.string().max(20_000),
    agreements: z.string().max(20_000).optional(),
  })).max(200).optional(),
});

const rubricLevelSchema = z.looseObject({
  title:       z.string().max(RUBRIC_LIMITS.levelTitle),
  points:      z.number().min(0).max(1000),
  description: z.string().max(RUBRIC_LIMITS.levelDescription),
});

// Els criteris es normalitzen abans de validar-los (rubric-normalize.ts): un
// títol que falta, buit o massa llarg no ha de fer rebutjar el fitxer sencer
// de la classe (abans, «El fitxer de Drive té un format que no reconeixem»).
const rubricCriterionConfigSchema = z.looseObject({
  id:          uuidLike,
  title:       z.string().max(RUBRIC_LIMITS.criterionTitle),
  description: z.string().max(RUBRIC_LIMITS.criterionDescription).optional(),
  weight:      z.number().min(0).max(100),
  levels:      z.array(rubricLevelSchema).min(1).max(10),
});
const rubricCriteriaSchema = (max: number) => z.preprocess(normalizeRubricCriteria, z.array(rubricCriterionConfigSchema).max(max));

const activityConfigSchema = z.looseObject({
  numericConfig: z.object({
    minScore: z.number(),
    maxScore: z.number().max(10000),
    step:     z.number(),
  }).optional(),
  qualitativeConfig: z.object({
    allowedLevels: z.array(z.any()).optional(),
  }).optional(),
  rubricConfig: z.object({
    criteria: rubricCriteriaSchema(20),
  }).optional(),
  calculatedConfig: z.object({
    formula:       z.string().max(1024),
    decimalPlaces: z.number().int().min(0).max(6).optional(),
  }).optional(),
}).optional();

export const activitySchema = baseEntitySchema.extend({
  groupId:        uuidLike,
  title:          z.string().min(1).max(256),
  subject:        subjectSchema,
  subjects:       z.array(z.string().max(64)).max(20).optional(),
  subjectWeights: z.record(z.string().max(64), z.number().min(0).max(100)).optional(),
  description:    z.string().max(1024).optional(),
  // Normalment YYYY-MM-DD, però les còpies antigues poden dur un ISO complet:
  // no anclam el final per no rebutjar el fitxer sencer per aquest detall.
  date:           z.string().regex(/^\d{4}-\d{2}-\d{2}/),
  term:           termSchema,
  weight:         z.number().min(0).max(100),
  evaluationType: evalTypeSchema,
  config:         activityConfigSchema,
  // Codi estable de fórmula ('A1', 'A2'...). Si no es declara aquí, restaurar una
  // còpia el buidaria i totes les fórmules del grup passarien a apuntar a una altra banda.
  code:           z.string().max(16).optional(),
  // Ordre de la columna triat pel docent (arrossegant). Opcional: sense, va per data.
  position:       z.number().optional(),
  shortTitle:     z.string().max(64).optional(),
  color:          z.string().max(32).optional(),
});

// Grade value: polymorphic union
const numericGradeValueSchema = z.object({
  type:     z.literal('NUMERIC'),
  score:    z.number().min(0).max(10000),
  maxScore: z.number().min(1).max(10000).optional(),
});

const qualitativeGradeValueSchema = z.object({
  type:  z.literal('QUALITATIVE'),
  level: z.string().min(1).max(8),
  label: z.string().max(64).optional(),
});

const rubricCriterionScoreSchema = z.object({
  criterionId:         uuidLike,
  criterionTitle:      z.string().max(256),
  selectedLevelIndex:  z.number().int().min(0).max(10),
  points:              z.number().min(0).max(1000),
  maxPoints:           z.number().min(0).max(1000),
});

const rubricGradeValueSchema = z.object({
  type:         z.literal('RUBRIC'),
  criteria:     z.record(z.string(), rubricCriterionScoreSchema),
  totalScore:   z.number().min(0),
  maxTotalScore:z.number().min(0),
  percentage:   z.number().min(0).max(100),
});

const calculatedGradeValueSchema = z.object({
  type:      z.literal('CALCULATED'),
  score:     z.number(),
  formula:   z.string().max(1024),
  breakdown: z.string().max(2048).optional(),
});

const attendanceGradeValueSchema = z.object({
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
  feedback:   z.string().max(1024).optional(),
});

export const commentPhraseSchema = baseEntitySchema.extend({
  text:     z.string().min(1).max(4000),
  area:     z.string().max(64).optional(),
  level:    z.string().max(16).optional(),
  category: z.string().max(128).optional(),
});

export const rubricTemplateSchema = baseEntitySchema.extend({
  title:       z.string().min(1).max(256),
  category:    z.string().max(32),
  description: z.string().max(512).optional(),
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
  groupName:    z.string().max(128),
  academicYear: z.string().max(16),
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
