/**
 * src/types/models.ts
 * Core domain data models with Subject / Area classification for activities
 */

import { currentAcademicYear } from '../services/academic-year';

// ==========================================
// 1. SUBJECTS & CURRICULAR AREAS
// ==========================================

export type SubjectType =
  | 'MATES'
  | 'CATALA'
  | 'CASTELLA'
  | 'ANGLES'
  | 'MEDI'
  | 'PLASTICA_MUSICA'
  | 'EF'
  | 'VALORS_RELIGIO'
  | 'PROJECTES'
  | 'ALTRES'
  | (string & {}); // Permet afegir IDs de matèries custom

export interface SubjectOption {
  code: SubjectType;
  label: string;
  shortLabel: string;
  /** Clau d'icona del set propi (vegeu ICON_BY_KEY a components/icons/Icons.tsx) */
  icon: string;
  color: string;
}

export const SUBJECT_OPTIONS: SubjectOption[] = [
  { code: 'MATES', label: 'Matemàtiques', shortLabel: 'Mates', icon: 'calculator', color: 'bg-blue-50 text-blue-900 border-blue-200' },
  { code: 'CATALA', label: 'Llengua Catalana i Literatura', shortLabel: 'Català', icon: 'book-open', color: 'bg-amber-50 text-amber-950 border-amber-200' },
  { code: 'CASTELLA', label: 'Llengua Castellana i Literatura', shortLabel: 'Castellà', icon: 'book-open', color: 'bg-orange-50 text-orange-950 border-orange-200' },
  { code: 'ANGLES', label: 'Llengua Estrangera (Anglès)', shortLabel: 'Anglès', icon: 'languages', color: 'bg-indigo-50 text-indigo-900 border-indigo-200' },
  { code: 'MEDI', label: 'Coneixement del Medi (Natural / Social)', shortLabel: 'Medi', icon: 'flask', color: 'bg-emerald-50 text-emerald-900 border-emerald-200' },
  { code: 'PLASTICA_MUSICA', label: 'Educació Artística (Música / Plàstica)', shortLabel: 'Artística', icon: 'palette', color: 'bg-purple-50 text-purple-900 border-purple-200' },
  { code: 'EF', label: 'Educació Física', shortLabel: 'Ed. Física', icon: 'activity', color: 'bg-teal-50 text-teal-900 border-teal-200' },
  { code: 'VALORS_RELIGIO', label: 'Valors Cívics i Ètics / Religió', shortLabel: 'Valors', icon: 'star', color: 'bg-sky-50 text-sky-900 border-sky-200' },
  { code: 'PROJECTES', label: 'Projectes Transversals & Situacions d\'Aprenentatge', shortLabel: 'Projectes', icon: 'lightbulb', color: 'bg-rose-50 text-rose-900 border-rose-200' },
  { code: 'ALTRES', label: 'Altres Àrees', shortLabel: 'Altres', icon: 'folder', color: 'bg-slate-50 text-slate-800 border-slate-200' },
];

/** Matèries de secundària (ESO). Les de primària són SUBJECT_OPTIONS. */
export const SUBJECT_OPTIONS_ESO: SubjectOption[] = [
  { code: 'MATES', label: 'Matemàtiques', shortLabel: 'Mates', icon: 'calculator', color: 'bg-blue-50 text-blue-900 border-blue-200' },
  { code: 'CATALA', label: 'Llengua Catalana i Literatura', shortLabel: 'Català', icon: 'book-open', color: 'bg-amber-50 text-amber-950 border-amber-200' },
  { code: 'CASTELLA', label: 'Llengua Castellana i Literatura', shortLabel: 'Castellà', icon: 'book-open', color: 'bg-orange-50 text-orange-950 border-orange-200' },
  { code: 'ANGLES', label: 'Llengua Estrangera (Anglès)', shortLabel: 'Anglès', icon: 'languages', color: 'bg-indigo-50 text-indigo-900 border-indigo-200' },
  { code: 'BIOGEO', label: 'Biologia i Geologia', shortLabel: 'Bio-Geo', icon: 'flask', color: 'bg-emerald-50 text-emerald-900 border-emerald-200' },
  { code: 'FISQUIM', label: 'Física i Química', shortLabel: 'Fís-Quím', icon: 'flask', color: 'bg-teal-50 text-teal-900 border-teal-200' },
  { code: 'GEOHIST', label: 'Geografia i Història', shortLabel: 'Geo-Hist', icon: 'globe', color: 'bg-yellow-50 text-yellow-900 border-yellow-200' },
  { code: 'TECNO', label: 'Tecnologia i Digitalització', shortLabel: 'Tecno', icon: 'puzzle', color: 'bg-slate-50 text-slate-800 border-slate-200' },
  { code: 'EF', label: 'Educació Física', shortLabel: 'Ed. Física', icon: 'activity', color: 'bg-teal-50 text-teal-900 border-teal-200' },
  { code: 'EPVA', label: 'Educació Plàstica, Visual i Audiovisual', shortLabel: 'Plàstica', icon: 'palette', color: 'bg-purple-50 text-purple-900 border-purple-200' },
  { code: 'MUSICA', label: 'Música', shortLabel: 'Música', icon: 'palette', color: 'bg-pink-50 text-pink-900 border-pink-200' },
  { code: 'VALORS_RELIGIO', label: 'Valors Cívics i Ètics / Religió', shortLabel: 'Valors', icon: 'star', color: 'bg-sky-50 text-sky-900 border-sky-200' },
  { code: 'OPTATIVA', label: 'Optativa', shortLabel: 'Optativa', icon: 'lightbulb', color: 'bg-rose-50 text-rose-900 border-rose-200' },
  { code: 'ALTRES', label: 'Altres matèries', shortLabel: 'Altres', icon: 'folder', color: 'bg-slate-50 text-slate-800 border-slate-200' },
];

/** Matèries per defecte segons l'etapa del grup. */
export function defaultSubjectsForStage(stage?: EducationStage): SubjectOption[] {
  return stage === 'ESO' || stage === 'BATX' ? SUBJECT_OPTIONS_ESO : SUBJECT_OPTIONS;
}

// ==========================================
// 2. EVALUATION TYPES & POLYMORPHIC VALUES
// ==========================================

export type EvaluationType = 'NUMERIC' | 'QUALITATIVE' | 'RUBRIC' | 'CALCULATED' | 'ATTENDANCE';

export type QualitativeScaleLevel = 'AE' | 'AN' | 'AS' | 'NA'; // Assolit Excel·lent, Notable, Satisfactori, No Assolit

export interface QualitativeLevelOption {
  code: QualitativeScaleLevel | string;
  label: string;
  shortLabel: string;
  color: string;
  numericalEquivalent?: number;
  /** Puntuació numèrica mínima (0-10) a partir de la qual s'assoleix aquest nivell */
  minScoreThreshold?: number;
}

export const DEFAULT_QUALITATIVE_LEVELS: QualitativeLevelOption[] = [
  { code: 'AE', label: 'Assoliment excel·lent', shortLabel: 'AE', color: 'bg-emerald-50 text-emerald-800 border-emerald-200 hover:bg-emerald-100', numericalEquivalent: 9.5, minScoreThreshold: 9.0 },
  { code: 'AN', label: 'Assoliment notable', shortLabel: 'AN', color: 'bg-sky-50 text-sky-800 border-sky-200 hover:bg-sky-100', numericalEquivalent: 7.5, minScoreThreshold: 7.0 },
  { code: 'AS', label: 'Assoliment satisfactori', shortLabel: 'AS', color: 'bg-amber-50 text-amber-900 border-amber-200 hover:bg-amber-100', numericalEquivalent: 5.5, minScoreThreshold: 5.0 },
  { code: 'NA', label: 'No assolit', shortLabel: 'NA', color: 'bg-rose-50 text-rose-900 border-rose-200 hover:bg-rose-100', numericalEquivalent: 3.5, minScoreThreshold: 0.0 },
];


/**
 * 2.1 Numeric Grade Value
 */
export interface NumericGradeValue {
  type: 'NUMERIC';
  score: number; // e.g., 8.5
  maxScore?: number; // default: 10
  /** «NP»: no presentat (compta com un 0). Vegeu services/grades/grade-marks.ts. */
  mark?: 'NP';
}

/**
 * 2.2 Qualitative Grade Value
 */
export interface QualitativeGradeValue {
  type: 'QUALITATIVE';
  level: QualitativeScaleLevel | string; // 'AE' | 'AN' | 'AS' | 'NA'
  label?: string; // e.g. "Assolit Excel·lent"
  /** «Exempt»: no compta a la mitjana. Vegeu services/grades/grade-marks.ts. */
  mark?: 'EXEMPT';
}

/**
 * 2.3 Rubric Grade Value
 */
export interface RubricCriterionScore {
  criterionId: string;
  criterionTitle: string;
  selectedLevelIndex: number;
  points: number;
  maxPoints: number;
}

export interface RubricGradeValue {
  type: 'RUBRIC';
  criteria: Record<string, RubricCriterionScore>;
  totalScore: number;
  maxTotalScore: number;
  percentage: number; // 0..100
}

/**
 * 2.4 Calculated Grade Value (Computed from formula)
 */
export interface CalculatedGradeValue {
  type: 'CALCULATED';
  score: number; // Normalized 0-10 score
  formula: string; // The formula evaluated e.g. "(A1 * 0.4) + (A2 * 0.6)"
  breakdown?: string; // Evaluation text e.g. "(8.5 * 0.4) + (7.0 * 0.6) = 7.60"
}

/**
 * 2.5 Attendance (control d'assistència diari; no és una qualificació)
 */
export interface AttendanceGradeValue {
  type: 'ATTENDANCE';
  status: 'PRESENT' | 'ABSENT' | 'LATE' | 'EXCUSED';
}

export type GradeValue =
  | NumericGradeValue
  | QualitativeGradeValue
  | RubricGradeValue
  | CalculatedGradeValue
  | AttendanceGradeValue;

// ==========================================
// 3. ACTIVITY & RUBRIC CONFIGURATION SCHEMAS
// ==========================================

export interface RubricLevelConfig {
  title: string;
  points: number;
  description: string;
}

export interface RubricCriterionConfig {
  id: string;
  title: string;
  description?: string;
  weight: number; // relative weight e.g. 1.0
  levels: RubricLevelConfig[];
}

export interface CalculatedConfig {
  formula: string; // e.g. "(A1 * 0.4) + (A2 * 0.6)" or "MITJANA(A1, A2)"
  decimalPlaces?: number; // default 2
}

export interface ActivityConfig {
  numericConfig?: {
    minScore: number;
    maxScore: number;
    step: number;
  };
  qualitativeConfig?: {
    allowedLevels: QualitativeLevelOption[];
  };
  rubricConfig?: {
    criteria: RubricCriterionConfig[];
  };
  calculatedConfig?: CalculatedConfig;
}

// ==========================================
// 4. RUBRIC REPOSITORY TEMPLATES
// ==========================================

export type RubricCategory =
  | 'COMPETENCIAL'
  | 'ORAL'
  | 'COOP'
  | 'PROJECTES'
  | 'LLENGUA'
  | 'MATES'
  | 'ARTS'
  | 'PERSONAL';

export interface RubricTemplate extends BaseEntity {
  title: string;
  category: RubricCategory;
  description?: string;
  isDefault?: boolean; // true for built-in official templates
  criteria: RubricCriterionConfig[];
  /** Fitxer de Drive on es va compartir aquesta rúbrica (qui la comparteix). */
  driveFileId?: string;
  /** Fitxer de Drive d'on es va importar (qui la rep): evita duplicar-la en reimportar. */
  importedFromFileId?: string;
}

/**
 * Frase del banc de comentaris del butlletí (services/reports/comment-phrases.ts).
 * No és de cap classe: és del docent, com el banc de rúbriques.
 */
export interface CommentPhrase extends BaseEntity {
  /** Text; `{nom}` es canvia pel nom de l'alumne en inserir-la. */
  text: string;
  /** Àrea (codi de matèria) per a la qual se suggereix; sense = qualsevol. */
  area?: string;
  /** Nivell (AE, AN, AS, NA) per al qual se suggereix; sense = qualsevol. */
  level?: string;
  /** Agrupació lliure per trobar-la (Actitud, Esforç, Lectura…). */
  category?: string;
}

// ==========================================
// 5. CORE RELATIONAL ENTITIES (with Sync Metadata)
// ==========================================

export interface BaseEntity {
  id: string; // UUID v4
  createdAt: string; // ISO 8601
  updatedAt: string; // ISO 8601 for LWW/CRDT
  updatedBy?: string; // Teacher Email / Client ID
  isDeleted?: boolean; // Soft delete flag for replication sync
}

/**
 * Group / Class (e.g. "6è A", "5è B")
 */

/**
 * 2.5 Classroom Seating Chart & Custom Templates
 */
export interface ClassroomTemplate {
  id: string;
  name: string; // e.g. "Aula 6è A - Illes de 4", "Laboratori"
  rows: number;
  cols: number;
  activeDesks: string[]; // Array of "row_col" coordinates that have a desk
  createdAt: string;
}

export interface SeatingChartDecorations {
  doorPosition?: 'none' | 'left-top' | 'left-bottom' | 'right-top' | 'right-bottom' | 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right';
  windowPosition?: 'none' | 'left' | 'right' | 'top' | 'bottom';
  boardPosition?: 'none' | 'top' | 'bottom' | 'left' | 'right';
  teacherDeskPosition?: 'none' | 'top' | 'bottom' | 'left' | 'right';
}

export interface SeatingChartConfig {
  rows: number;
  cols: number;
  activeDesks: string[]; // Active "row_col" coordinates
  assignments: Record<string, string>; // "row_col" -> studentId
  templateId?: string;
  templateName?: string;
  decorations?: SeatingChartDecorations;
}

// ==========================================
// 2.6 Cooperative Work Groups & Teams
// ==========================================

export type CooperativeRole = 'COORDINATOR' | 'SPOKESPERSON' | 'SECRETARY' | 'MATERIALS' | string;

export interface CooperativeRoleOption {
  code: CooperativeRole;
  label: string;
  shortLabel: string;
  icon: string;
  description: string;
}

export const DEFAULT_COOPERATIVE_ROLES: CooperativeRoleOption[] = [
  {
    code: 'COORDINATOR',
    label: 'Coordinador/a',
    shortLabel: 'Coord.',
    icon: 'compass',
    description: 'Guia el grup, reparteix els torns de paraula i assegura que tothom participi i respecti el temps.',
  },
  {
    code: 'SPOKESPERSON',
    label: 'Portaveu',
    shortLabel: 'Portaveu',
    icon: 'megaphone',
    description: 'Comunica els dubtes al docent i exposa la feina o conclusions de l\'equip a la classe.',
  },
  {
    code: 'SECRETARY',
    label: 'Secretari/a',
    shortLabel: 'Secret.',
    icon: 'pen',
    description: 'Pren notes dels acords, anota les tasques i revisa que el document o lliurament estigui complet.',
  },
  {
    code: 'MATERIALS',
    label: 'Responsable de Material i Temps',
    shortLabel: 'Material',
    icon: 'timer',
    description: 'Recull i endreça el material necessari per a l\'activitat i controla el temps disponible.',
  },
];

export interface CooperativeTeamMember {
  studentId: string;
  role?: CooperativeRole;
}

export interface CooperativeTeam {
  id: string;
  name: string; // e.g. "Equip 1: Els Investigadors"
  color: string; // Tailwind color theme identifier (e.g. 'indigo', 'emerald', 'amber', etc.)
  members: CooperativeTeamMember[];
}

export interface CooperativeGroupSet {
  id: string;
  groupId: string; // Reference to Group.id
  title: string; // e.g. "Projecte Medi: Els Ecosistemes", "Treball en Equip Català"
  createdAt: string;
  updatedAt: string;
  teams: CooperativeTeam[];
  unassignedStudentIds?: string[];
}

/** Etapa educativa del grup: determina les matèries per defecte i el mode de qualificació. */
export type EducationStage = 'EP' | 'ESO' | 'BATX' | 'ALTRE';

export const STAGE_OPTIONS: Array<{ code: EducationStage; label: string }> = [
  { code: 'EP', label: 'Educació Primària' },
  { code: 'ESO', label: 'ESO' },
  { code: 'BATX', label: 'Batxillerat' },
  { code: 'ALTRE', label: 'Altres (FP, adults...)' },
];

/**
 * Com es mostren les notes del grup.
 *  - QUALITATIVE: cada nota numèrica va acompanyada del nivell AE/AN/AS/NA (primària).
 *  - NUMERIC: només nombres; els nivells no apareixen enlloc (secundària).
 */
export type GradingMode = 'QUALITATIVE' | 'NUMERIC';

export function defaultGradingModeForStage(stage?: EducationStage): GradingMode {
  return stage === 'EP' || stage === undefined ? 'QUALITATIVE' : 'NUMERIC';
}

/** true si el grup mostra els nivells d'assoliment al costat de les notes. */
export function showsQualitativeLevels(group?: Group): boolean {
  return (group?.gradingMode ?? defaultGradingModeForStage(group?.stage)) === 'QUALITATIVE';
}

/** Notes d'una àrea rebudes d'un especialista (vegeu services/area-grades). */
export interface ReceivedAreaGrades {
  /** «àrea|període»: una sola entrada per àrea i període (la nova substitueix la vella). */
  id: string;
  area: string;
  areaLabel: string;
  term: 'ALL' | 'T1' | 'T2' | 'T3';
  teacherName: string;
  sharedBy?: string;
  sourceGroupName: string;
  receivedAt: string;
  /** Alumne (de la classe del tutor) → nota de l'àrea. */
  grades: Record<string, { score: number; level?: string }>;
}

/** Icona pròpia de la classe, o canvis a una de les de sempre (vegeu services/grades/grade-icons.ts). */
export interface GradeIconDef {
  id: string;
  label: string;
  glyph: string;
  color: string;
  hidden?: boolean;
}

/** Una hora fixa de l'horari setmanal d'una classe (vegeu services/planner/planner.ts). */
export interface TimetableSlot {
  id: string;
  /** 1 = dilluns … 5 = divendres. */
  day: number;
  /** «HH:MM» */
  start: string;
  end: string;
  /** Codi de l'àrea (si en té). */
  subject?: string;
  /** Text lliure: tutoria, desdoblament, aula… */
  label?: string;
}

/** Un dia o un període sense classe (festiu, vacances, sortida). Totes dues dates hi compten. */
export interface DayOff {
  id: string;
  from: string;
  to: string;
  label?: string;
}

export type SessionStatus = 'DONE' | 'PARTIAL' | 'CANCELLED';

/** El que es fa (o s'ha fet) en una sessió d'un dia concret. */
export interface SessionPlan {
  text: string;
  status?: SessionStatus;
  /** Clau de la sessió on s'ha passat el que quedava. */
  carriedTo?: string;
  /** Hora i àrea en el moment d'escriure-ho: si després canvia l'horari, no es perd de quina sessió era. */
  start: string;
  end: string;
  subject?: string;
  label?: string;
}

export interface Group extends BaseEntity {
  /** Horari setmanal de la classe. */
  timetable?: TimetableSlot[];
  /** Dies no lectius. */
  daysOff?: DayOff[];
  /** Programació per sessió, amb clau «aaaa-mm-dd|id de l'hora». */
  sessionPlans?: Record<string, SessionPlan>;
  /** Icones de seguiment pròpies de la classe, i canvis a les de sempre. */
  gradeIcons?: GradeIconDef[];
  /** Notes d'àrea que han enviat els especialistes. */
  receivedAreaGrades?: ReceivedAreaGrades[];
  name: string; // e.g., "6è A"
  academicYear: string; // e.g., "2025-2026"
  description?: string;
  /** Etapa (EP per defecte, per compatibilitat amb els grups existents). */
  stage?: EducationStage;
  /** Mode de qualificació; si no es diu, depèn de l'etapa. */
  gradingMode?: GradingMode;
  driveFileId?: string;
  /**
   * Autorització explícita per pujar aquesta classe a Google Drive.
   * Si és undefined, els grups que ja tenen driveFileId compten com a activats
   * (les dades ja hi són) i els nous, com a desactivats fins que el docent ho autoritzi.
   */
  syncEnabled?: boolean;
  schoolName?: string;
  reportHeader?: string;
  /**
   * Logotip del centre per al butlletí: imatge petita (PNG/JPEG) en text, que
   * viatja amb la classe (Drive, co-tutor, còpies). Vegeu services/reports/school-logo.ts.
   */
  schoolLogo?: string;
  /**
   * Llindars dels avisos d'alumnes que necessiten atenció (student-risk.ts).
   * Si no hi són, els valors per defecte. `enabled: false` els amaga.
   */
  riskRules?: {
    enabled?: boolean;
    passScore?: number;
    unexcusedAbsences?: number;
    /** Percentatge (0-100) dels dies de llista. */
    absencePercent?: number;
    lates?: number;
  };
  customSubjects?: SubjectOption[];
  /**
   * Matèries amagades en aquesta classe (codis). No s'ofereixen en crear
   * activitats ni al filtre, però les activitats que ja les fan servir es
   * continuen veient i comptant.
   */
  hiddenSubjects?: string[];
  customQualitativeLevels?: QualitativeLevelOption[];
  lastSyncedAt?: string;
  seatingChart?: SeatingChartConfig;
  cooperativeSets?: CooperativeGroupSet[];
  /** Com es mostra el nom: «Llinatges, Nom» (per defecte) o «Nom Llinatges». Vegeu student-names.ts. */
  studentNameFormat?: 'SURNAME_FIRST' | 'NAME_FIRST';
  /** Ordre de l'alumnat: per llinatges (per defecte) o per nom. */
  studentSortBy?: 'SURNAME' | 'NAME';
  /** Color de la columna de mitjana de la graella (clau de column-colors.ts). */
  averageColumnColor?: string;
  /**
   * Mostrar la «Mitjana global» (totes les àrees) al butlletí. Si no es diu: no a
   * primària (no és una nota oficial i confon les famílies), sí a la resta.
   */
  showGlobalAverageInReport?: boolean;
  /**
   * Categories amb percentatge de cada àrea (exàmens 60 %, treballs 30 %…).
   * Una àrea sense categories (o la classe sense cap) calcula la mitjana ponderada de sempre.
   * Vegeu services/calculations/grade-categories.ts.
   */
  gradeCategories?: { id: string; name: string; percent: number; area: string }[];
}

export function showsGlobalAverageInReport(group: Pick<Group, 'showGlobalAverageInReport' | 'stage'>): boolean {
  return group.showGlobalAverageInReport ?? !(group.stage === 'EP' || group.stage === undefined);
}


/** Un fitxer adjunt a una nota o a un alumne. El contingut va a part. */
export interface AttachmentMeta {
  id: string;
  name: string;
  mime: string;
  size: number;
  addedAt: string;
  /** Correu de qui l'ha afegit: és al seu Drive. */
  addedBy?: string;
}

/** Suport educatiu d'un alumne (dada sensible: no surt al butlletí). */
export interface StudentSupport {
  /** NEE, DEA, TDAH, AC, IT, CP… */
  profiles?: string[];
  /** Àrees amb adaptació curricular significativa. */
  acsAreas?: string[];
  /** Àrees amb pla individualitzat. */
  piAreas?: string[];
  note?: string;
}

export type ObservationTag = 'POSITIVE' | 'WORK' | 'LEARNING' | 'BEHAVIOUR' | 'WELLBEING' | 'OTHER';

/** Una observació del diari d'aula (ús intern del docent). */
export interface StudentObservation {
  id: string;
  date: string; // YYYY-MM-DD
  tag: ObservationTag;
  text: string;
  /** Correu de qui l'ha escrita (co-tutories). */
  author?: string;
  createdAt: string;
  updatedAt?: string;
  isDeleted?: boolean;
}

/** Entrevista o contacte amb la família d'un alumne (registre del tutor/a). */
export interface FamilyMeeting {
  id: string;
  date: string; // YYYY-MM-DD
  /** Qui hi ha assistit (pare, mare, tutor legal, orientador...) */
  attendees?: string;
  /** De què s'ha parlat */
  summary: string;
  /** Acords presos i seguiment */
  agreements?: string;
}

/** El que hi ha al GestIB d'una àrea i un trimestre d'un alumne. */
export interface GestibMark {
  /** El nivell o la nota tal com s'hi va escriure ('' = sense nota). */
  mark: string;
  /** La nota ha canviat després i s'hi ha deixat `mark` expressament: el que hi tocaria aleshores. */
  keptFor?: string;
}

/** Nota final d'una àrea decidida pel docent (vegeu services/grades/adjusted-grades.ts). */
export interface AdjustedGrade {
  /** De 0 a 10, com qualsevol nota final: el nivell en surt amb els llindars de la classe. */
  score: number;
  /** La que donava el càlcul quan es va ajustar (null: no en tenia cap). */
  calculated: number | null;
  /** Per què. Només el veuen els docents de la classe: no surt al butlletí. */
  reason?: string;
  at: string;
  /** Correu de qui la va ajustar. */
  by?: string;
}

/**
 * Student with Photo / Avatar support
 */
export interface Student extends BaseEntity {
  /** Fotos i PDF de l'alumne: només la llista (vegeu services/attachments/attachments.ts). */
  attachments?: AttachmentMeta[];
  groupId: string; // Foreign Key -> Group.id
  gestibId?: string; // Unique regional identifier e.g. "GESTIB-992384"
  name: string; // e.g. "Marc"
  firstSurname: string; // e.g. "García"
  secondSurname?: string; // e.g. "Pons"
  fullName: string; // "García Pons, Marc"
  avatarUrl?: string; // Data URI / Base64 compressed image
  email?: string;
  /** Diari d'aula antic: un sol quadre de text (ús intern). Les versions anteriors només coneixen aquest. */
  notes?: string;
  /** Registre d'observacions amb data i etiqueta (vegeu services/students/observations.ts). */
  observations?: StudentObservation[];
  /** Observació personal que surt al butlletí (versió antiga, un sol camp; ara compta com la del 1r trimestre) */
  reportComment?: string;
  /** Observació del butlletí per trimestre (vegeu services/reports/report-comments.ts) */
  reportComments?: Partial<Record<'T1' | 'T2' | 'T3' | 'ALL', string>>;
  /** Registre d'entrevistes amb la família (ús intern del tutor/a) */
  familyMeetings?: FamilyMeeting[];
  /** Alumnat NESE: perfil i àrees amb ACS o PI (vegeu services/students/student-support.ts). */
  support?: StudentSupport;
  /** El que ja s'ha posat al GestIB, per «trimestre|àrea» («T1|MATES»). Vegeu services/gestib/gestib-transfer.ts. */
  gestibMarks?: Record<string, GestibMark>;
  /** Notes finals ajustades pel docent, per «trimestre|àrea» («T1|MATES»). */
  adjustedGrades?: Record<string, AdjustedGrade>;
  /** Esborrat definitivament: només en queda l'identificador (vegeu services/safety/erase-student.ts). */
  erased?: boolean;
}

/**
 * Assessment Activity / Task (with Subject, Term and Competencial Weighting)
 */
export interface Activity extends BaseEntity {
  groupId: string; // Foreign Key -> Group.id
  title: string; // e.g. "Projecte Medi: Els Ecosistemes"
  subject?: SubjectType; // Matèria / Àrea curricular (la principal)
  /**
   * Àrees on compta l'activitat quan n'és més d'una (p. ex. un projecte de
   * Català i Matemàtiques). Si hi és, mana sobre `subject`; `subject` es manté
   * igual al primer element perquè les versions antigues de l'app continuïn
   * veient l'activitat a l'àrea principal. Vegeu activity-areas.ts.
   */
  subjects?: SubjectType[];
  /** Pes a cada àrea (codi → pes). Si una àrea no hi és, fa servir `weight`. */
  subjectWeights?: Record<string, number>;
  description?: string;
  date: string; // YYYY-MM-DD
  term: 'T1' | 'T2' | 'T3'; // Trimestre
  /**
   * Només columnes calculades: aquesta fórmula ÉS la nota de la seva àrea (p. ex.
   * MAX(examen; recuperació)) i substitueix la mitjana a «Per àrea», al butlletí
   * i a la nota final (GroupScorer.areaGradeFor). Al primer nivell de l'activitat
   * i no a calculatedConfig: les versions anteriors conserven els camps
   * desconeguts d'aquí però esborraven els de la configuració de la fórmula.
   */
  isAreaGrade?: boolean;
  /**
   * Alumnes que fan l'activitat (una recuperació, una prova adaptada). Sense
   * llista, tota la classe. Vegeu services/activities/activity-students.ts.
   */
  studentIds?: string[];
  /** Columna bloquejada: no s'hi poden canviar notes ni esborrar-la (fins que es desbloqueja). */
  locked?: boolean;
  weight: number; // Pes ponderat o percentatge (default: 1 o 20, 30, etc.)
  evaluationType: EvaluationType;
  config?: ActivityConfig;
  /**
   * Codi estable ("A1", "A2"...) amb què les fórmules de les columnes calculades
   * referencien aquesta activitat. S'assigna una sola vegada i no canvia mai:
   * vegeu src/services/calculations/activity-codes.ts.
   */
  code?: string;
  /**
   * Posició de la columna a la graella quan el docent les ha reordenades
   * arrossegant. Sense aquest camp, les columnes van per data i codi.
   * Vegeu src/services/activities/column-order.ts.
   */
  position?: number;
  /**
   * Títol curt per a la capçalera de la columna (el complet surt en passar-hi
   * el ratolí). Si no n'hi ha, la capçalera mostra el títol complet.
   */
  shortTitle?: string;
  /** Color de la columna a la graella (clau de column-colors.ts). */
  color?: string;
  /** Categoria de l'activitat a cada àrea (àrea → id d'una de Group.gradeCategories). */
  categoryByArea?: Record<string, string>;
}

/**
 * Grade Record
 */
export interface Grade extends BaseEntity {
  studentId: string;
  activityId: string;
  groupId: string;
  value: GradeValue | null;
  feedback?: string;
  /** Icones de seguiment, { CODI: true }: no compten per a la nota (vegeu services/grades/grade-icons.ts). */
  icons?: Record<string, boolean>;
  /** Fotos i PDF: només la llista (vegeu services/attachments/attachments.ts). */
  attachments?: AttachmentMeta[];
}

/**
 * Helper to get the resolved list of subjects for a given group, 
 * merging defaults with any custom subjects configured.
 */
export function getGroupSubjects(group?: Group): SubjectOption[] {
  const defaults = defaultSubjectsForStage(group?.stage);
  if (!group || !group.customSubjects) return defaults;

  const custom = group.customSubjects;
  const merged = defaults.map(def => {
    const override = custom.find(c => c.code === def.code);
    return override || def;
  });

  // Add custom ones that don't match any default code
  const added = custom.filter(c => !defaults.some(def => def.code === c.code));
  return [...merged, ...added];
}

/**
 * Matèries que es poden triar en aquesta classe (sense les amagades).
 * `keep` s'hi afegeix encara que estigui amagada (l'àrea actual d'una activitat).
 */
export function getSelectableSubjects(group?: Group, keep: string[] = []): SubjectOption[] {
  const hidden = new Set(group?.hiddenSubjects ?? []);
  return getGroupSubjects(group).filter(s => !hidden.has(s.code) || keep.includes(s.code));
}

/**
 * Helper to get the resolved qualitative levels/scale for a given group.
 * If the group has customized levels, returns those; otherwise returns DEFAULT_QUALITATIVE_LEVELS.
 */
export function getGroupQualitativeLevels(group?: Group): QualitativeLevelOption[] {
  if (!group || !group.customQualitativeLevels || group.customQualitativeLevels.length === 0) {
    return DEFAULT_QUALITATIVE_LEVELS;
  }
  return group.customQualitativeLevels;
}

/** Nivells d'una activitat qualitativa: els seus propis o, si no en té, els de la classe. */
export function getActivityLevels(activity: Pick<Activity, 'config'> | undefined, group?: Group): QualitativeLevelOption[] {
  const own = activity?.config?.qualitativeConfig?.allowedLevels;
  return own && own.length > 0 ? own : getGroupQualitativeLevels(group);
}

// ==========================================
// 6. GLOBAL APPLICATION SETTINGS
// ==========================================

export interface AppSettings {
  /** Surt a la signatura dels butlletins i en enviar notes d'àrea. */
  teacherName: string;
  /** Centre de les classes noves, i dels butlletins de les que no en tenen. */
  defaultSchoolName: string;
  defaultAcademicYear: string;
  defaultEvaluationType: EvaluationType;
  defaultTerm: 'ALL' | 'T1' | 'T2' | 'T3';
  gridDensity: 'comfortable' | 'compact';
}

export const DEFAULT_APP_SETTINGS: AppSettings = {
  teacherName: '', // El docent el posa a Configuració; no hi ha cap nom per defecte
  defaultSchoolName: '',
  defaultAcademicYear: currentAcademicYear(),
  defaultEvaluationType: 'NUMERIC',
  defaultTerm: 'ALL',
  gridDensity: 'comfortable',
};

/** La configuració desada, amb el que ha canviat de significat des que es va desar. */
export function readAppSettings(stored: Partial<AppSettings> & { teacherEmail?: string }, now: Date = new Date()): AppSettings {
  const { teacherEmail: _unused, ...settings } = { ...DEFAULT_APP_SETTINGS, ...stored };
  // «Centre Escolar» era el text d'exemple, no el nom de cap centre
  if (settings.defaultSchoolName === 'Centre Escolar') settings.defaultSchoolName = '';
  // El curs es desa amb la resta encara que només es canviï una altra cosa: al setembre
  // següent, les classes noves es continuaven creant amb el curs que ja s'havia acabat
  const current = currentAcademicYear(now);
  if (!settings.defaultAcademicYear || (/^\d{4}-\d{4}$/.test(settings.defaultAcademicYear) && settings.defaultAcademicYear < current)) {
    settings.defaultAcademicYear = current;
  }
  return settings;
}

export function getStoredAppSettings(): AppSettings {
  if (typeof window === 'undefined') return DEFAULT_APP_SETTINGS;
  try {
    const raw = localStorage.getItem('mestral_app_settings') || localStorage.getItem('notes_catilena_app_settings');
    if (raw) return readAppSettings(JSON.parse(raw));
  } catch {
    // fallback
  }
  return DEFAULT_APP_SETTINGS;
}

export function saveStoredAppSettings(settings: AppSettings): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem('mestral_app_settings', JSON.stringify(settings));
    window.dispatchEvent(new CustomEvent('mestral-settings-change', { detail: settings }));
  } catch {
    // fallback
  }
}

