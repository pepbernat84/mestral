import { useVirtualizer } from "@tanstack/react-virtual";
import { ActivityRollView } from './mobile/ActivityRollView';
import { studentRisks, describeRisks, resolveRiskRules, RiskReason } from '../../services/students/student-risk';
import { RiskListModal } from './analytics/RiskListModal';
import { attendanceSummary, describeAttendance } from '../../services/attendance/attendance-summary';
import { formatNota, formatDateCa } from '../../services/calculations/format';
import { isPass } from '../../services/calculations/round';

/**
 * src/components/grading/GradingGrid.tsx
 * Master Spreadsheet with Subject Filtering, Term Filtering, Competencial Weighting, Printable Report Cards, and Custom Calculated Columns
 */

import React, { useState, useMemo, useEffect, useLayoutEffect, useRef, useCallback, useDeferredValue } from 'react';
import { Plus, Hash, Tag, Award, FileText, Users, User, Calculator, Search, X, FileSpreadsheet, ChevronDown, Upload, AlertTriangle } from '../icons/Icons';
import { Student, Activity, AdjustedGrade, Grade, GradeValue, EvaluationType, SubjectType, Group, getActivityLevels, getGroupSubjects, getGroupQualitativeLevels, getStoredAppSettings, AppSettings, showsQualitativeLevels, QualitativeLevelOption } from '../../types/models';
import { GradeCell, GradeCellActions, GridDirection } from './GradeCell';
import { RubricModal } from './cells/RubricModal';
import { GradeNoteDialog } from './GradeNoteDialog';
import { AttachmentsSection } from '../attachments/AttachmentsSection';
import { attachmentsOf } from '../../services/attachments/attachments';
import { ColumnIconsModal } from './ColumnIconsModal';
import { GradeIcon, GradeIconSet } from './GradeIcon';
import { GradeIconsEditor } from './GradeIconsEditor';
import { GradeIconCode, groupIcons, iconCountsByActivity, iconInfo, iconsOf } from '../../services/grades/grade-icons';
import { ActivityStudentsModal, FailingOption } from './ActivityStudentsModal';
import { ColumnStatsModal } from './analytics/ColumnStatsModal';
import { appliesTo, describePartial, normalizeStudentIds, studentsFor } from '../../services/activities/activity-students';
import { hasAcs, hasPi, isNese } from '../../services/students/student-support';
import { SupportBadge } from '../students/SupportBadge';
import { EditActivityModal } from '../modals/EditActivityModal';
import { StudentAvatar } from '../common/StudentAvatar';
import { StudentReportModal } from '../reports/StudentReportModal';
import { EmptyState } from '../common/EmptyState';
import { saveAdjustedGrade, saveGrade, saveGradeIcons } from '../../db/operations';
import { BulkGradeMode, countGraded, gradeLabel, planBulkGrade } from '../../services/grades/bulk-grade';
import { resolveActivityCodes } from '../../services/calculations/activity-codes';
import { normalizeGradeScore } from '../../services/calculations/grade-normalization';
import { Adjustment, scorersByTerm } from '../../services/calculations/group-scoring';
import { Term, termAreaKey } from '../../services/calculations/term-area';
import { AdjustedGrades, adjustedGradesOf } from '../../services/grades/adjusted-grades';
import { replaceEqualDeep } from '../../db/replace-equal-deep';
import { GestibTransfer } from '../../services/gestib/gestib-transfer';
import { GestibTransferModal } from '../gestib/GestibTransferModal';
import { TransferStart, useGestibChanges } from '../gestib/useGestibChanges';
import { useOutdatedAdjustments } from './final-grade/useOutdatedAdjustments';
import { AdjustedMark } from './final-grade/AdjustedMark';
import { buildGridCsv } from '../../services/export/grid-export';
import { gradeMark } from '../../services/grades/grade-marks';
import { activeCategories, categoriesForArea, categoryOf, describeBreakdown } from '../../services/calculations/grade-categories';
import { areaWeight } from '../../services/calculations/activity-areas';
import { saveTextFile } from '../../services/native/platform';
import { ActivityActionsModal } from '../modals/ActivityActionsModal';
import { ObservationsView } from '../observations/ObservationsView';
import { PlannerView } from '../planner/PlannerView';
import { AttendanceView } from '../attendance/AttendanceView';
import { SubjectSummaryView } from './summary/SubjectSummaryView';
import { ViewModeMenu } from './ViewModeMenu';
import { StudentCardView } from './mobile/StudentCardView';
import { FinalScoreExplanationModal } from './FinalScoreExplanationModal';
import { SeatingChart } from '../seating/SeatingChart';
import { SeatingChartConfig } from '../../types/models';
import { nativeDb } from '../../db/native-db';
import { DEFAULT_SEATING } from '../../services/seating/seating-templates';
import { todayISO } from '../../services/students/observations';
import { moveActivityColumn, clearActivityOrder, hasManualOrder } from '../../services/activities/column-order';
import { requestConfirm } from '../common/ConfirmDialog';
import { ClassKpiBar } from './analytics/ClassKpiBar';
import { ErrorBoundary } from '../common/ErrorBoundary';
import { StudentInspectorDrawer } from './inspector/StudentInspectorDrawer';
import { useToast } from '../common/Toast';
import { DISPLAY_EVENT, textScale } from '../../services/a11y/display';
import { announce } from '../../services/a11y/announce';
import { AreaFilter } from './AreaFilter';
import { activityAreas, isInAnyArea } from '../../services/calculations/activity-areas';

import { useStudentNaming } from '../common/StudentNaming';
import { columnColor, DEFAULT_AVERAGE_COLOR } from '../../services/activities/column-colors';

/** El que es conserva en canviar de classe (la resta de la graella neix de nou). */
export interface GridMemory {
  term: 'ALL' | 'T1' | 'T2' | 'T3';
  /** Àrees triades al filtre (buit = totes). Les que la classe no té no es fan servir. */
  areas: string[];
  /** Setmana i dia que es miren al planificador. */
  planner?: { monday: string; day: number };
}

interface GradingGridProps {
  memory: GridMemory;
  onMemoryChange: (patch: Partial<GridMemory>) => void;
  group: Group;
  students: Student[];
  activities: Activity[];
  grades: Grade[];
  onAddActivity: () => void;
  userEmail?: string;
  onOpenGestibImport?: () => void;
  /** Obre l'editor de matèries de la classe (Ajustos de la classe). */
  onManageSubjects?: () => void;
  /** La part de dalt (capçalera, indicadors i filtres) està plegada per deixar més espai a la graella. */
  topCollapsed?: boolean;
  onToggleTop?: () => void;
  /** Copiar una activitat a altres classes (App obre la finestra). */
  onCopyActivity?: (activityId: string) => void;
  externalViewMode?: 'GRID' | 'CARDS' | 'SEATING' | 'OBSERVATIONS' | 'ATTENDANCE' | 'SUBJECTS' | 'ACTIVITY' | 'PLANNER';
  onViewModeChange?: (mode: 'GRID' | 'CARDS' | 'SEATING' | 'OBSERVATIONS' | 'ATTENDANCE' | 'SUBJECTS' | 'ACTIVITY' | 'PLANNER') => void;
}

export const GradingGrid: React.FC<GradingGridProps> = ({
  memory,
  onMemoryChange,
  group,
  students,
  activities,
  grades,
  onAddActivity,
  userEmail,
  onOpenGestibImport,
  onManageSubjects,
  topCollapsed = false,
  onToggleTop,
  onCopyActivity,
  externalViewMode,
  onViewModeChange,
}) => {
  const { display: nameOf } = useStudentNaming();
  // Color de la columna de mitjana (ajustos de la classe); per defecte, el blau de sempre
  const avgColor = columnColor(group.averageColumnColor) ?? columnColor(DEFAULT_AVERAGE_COLOR)!;
  const { toast, error: toastError } = useToast();
  const selectedTerm = memory.term;
  const setSelectedTerm = (term: GridMemory['term']) => onMemoryChange({ term });
  /** Àrees triades al filtre (buit = totes), sense les que aquesta classe no té. */
  const selectedSubjects = useMemo(() => {
    const codes = new Set(getGroupSubjects(group).map(s => s.code as string));
    return memory.areas.filter(a => codes.has(a));
  }, [memory.areas, group]);
  const setSelectedSubjects = (areas: string[]) => onMemoryChange({ areas });
  const selectedSubject = selectedSubjects.length === 1 ? selectedSubjects[0] : 'ALL';
  /** Amb dues o més àrees, una columna de nota per àrea a més de la conjunta. */
  const areaColumns = selectedSubjects.length >= 2 ? selectedSubjects : [];
  const AREA_COL_WIDTH = 96;
  const [searchQuery, setSearchQuery] = useState<string>('');
  /** Filtre «Només NESE». */
  const [onlyNese, setOnlyNese] = useState(false);
  const [inspectedStudent, setInspectedStudent] = useState<Student | null>(null);
  /**
   * Ressaltat de la columna sota el ratolí: una regla CSS que es reescriu, i no
   * estat de React. Abans cada cel·la nova tornava a calcular tota la graella
   * (notes finals, fórmules…): 60 cel·les amb el ratolí, ~22 s en un portàtil
   * modest amb una classe de 28×80. La fila es ressalta amb :hover (index.css).
   */
  const hoverStyleRef = useRef<HTMLStyleElement>(null);
  /** Ressaltat de la fila i la columna que s'editen (també amb CSS: vegeu GradeCell.tsx). */
  const activeStyleRef = useRef<HTMLStyleElement>(null);
  const hoveredColRef = useRef<string | null>(null);
  const setHoveredCol = useCallback((activityId: string | null) => {
    if (hoveredColRef.current === activityId) return;
    hoveredColRef.current = activityId;
    const el = hoverStyleRef.current;
    if (!el) return;
    if (!activityId) { el.textContent = ''; return; }
    const sel = `[data-col="${typeof CSS !== 'undefined' && CSS.escape ? CSS.escape(activityId) : activityId}"]`;
    el.textContent =
      `.grade-grid ${sel}{background-image:linear-gradient(rgba(14,165,233,.09),rgba(14,165,233,.09))}` +
      `.grade-grid .grade-row:hover>${sel}{background-image:linear-gradient(rgba(14,165,233,.2),rgba(14,165,233,.2));box-shadow:inset 0 0 0 2px rgba(14,165,233,.5)}`;
  }, []);
  const [editingActivity, setEditingActivity] = useState<Activity | null>(null);
  const [actionActivity, setActionActivity] = useState<Activity | null>(null);
  const [reportModalStudentId, setReportModalStudentId] = useState<string | null | undefined>(undefined);
  const [viewMode, setViewMode] = useState<'GRID' | 'CARDS' | 'SEATING' | 'OBSERVATIONS' | 'ATTENDANCE' | 'SUBJECTS' | 'ACTIVITY' | 'PLANNER'>(externalViewMode || 'GRID');

  useEffect(() => {
    if (externalViewMode && externalViewMode !== viewMode) {
      setViewMode(externalViewMode);
    }
  }, [externalViewMode]);

  const handleSetViewMode = (mode: 'GRID' | 'CARDS' | 'SEATING' | 'OBSERVATIONS' | 'ATTENDANCE' | 'SUBJECTS' | 'ACTIVITY' | 'PLANNER') => {
    setViewMode(mode);
    onViewModeChange?.(mode);
  };

  // Map grades by composite key: `${studentId}_${activityId}`
  const gradeMap = new Map<string, Grade>();
  grades.forEach(g => {
    if (!g.isDeleted) {
      gradeMap.set(`${g.studentId}_${g.activityId}`, g);
    }
  });

  // Filter activities by selected term and subject
  const filteredActivities = activities.filter(a => {
    if (a.isDeleted) return false;
    if (a.evaluationType === 'ATTENDANCE') return false; // l'assistència té la seva vista, no va a la graella
    if (selectedTerm !== 'ALL' && a.term !== selectedTerm) return false;
    if (!isInAnyArea(a, selectedSubjects)) return false;
    return true;
  });

  // Mapa estable act.id -> 'A1', 'A2'... (mai posicional: vegeu activity-codes.ts)
  const activityCodeMap = useMemo(() => resolveActivityCodes(activities), [activities]);

  // Densitat («Còmoda» / «Compacta») des d'Ajustos. Abans l'opció es desava
  // però no s'aplicava enlloc. A secundària, amb 25 activitats per trimestre,
  // les columnes de 140 px feien que la nota final quedés a tres pantalles.
  const [density, setDensity] = useState<AppSettings['gridDensity']>(() => getStoredAppSettings().gridDensity);
  useEffect(() => {
    const onSettings = (e: Event) => setDensity((e as CustomEvent<AppSettings>).detail.gridDensity);
    window.addEventListener('mestral-settings-change', onSettings);
    return () => window.removeEventListener('mestral-settings-change', onSettings);
  }, []);
  // Mida de la lletra (Configuració > Aspecte): la graella mesura en píxels i creix amb ella
  const [scale, setScale] = useState(textScale);
  useEffect(() => {
    const onDisplay = () => setScale(textScale());
    window.addEventListener(DISPLAY_EVENT, onDisplay);
    return () => window.removeEventListener(DISPLAY_EVENT, onDisplay);
  }, []);
  const px = (n: number) => Math.round(n * scale);
  const isCompact = density === 'compact';
  const rowHeight = px(isCompact ? 44 : 56);
  const columnWidth = px(isCompact ? 104 : 132);
  const areaColWidth = px(AREA_COL_WIDTH);
  const finalColWidth = px(130);
  // Al mòbil la columna de noms no pot menjar-se la pantalla: màxim un 42 % de l'amplada.
  const gridTemplateColumns = `min(${px(240)}px, 36vw) repeat(${filteredActivities.length}, ${columnWidth}px)${areaColumns.map(() => ` ${areaColWidth}px`).join('')} ${finalColWidth}px 50px`;
  /** Posició fixa (des de la dreta) de la columna de cada àrea: davant de la conjunta i del «+» (50). */
  const areaColumnRight = (index: number) => 50 + finalColWidth + areaColWidth * (areaColumns.length - 1 - index);

  const [noteTarget, setNoteTarget] = useState<{ student: Student; activity: Activity } | null>(null);
  /** Activitat de la qual es miren les estadístiques. */
  const [statsActivityId, setStatsActivityId] = useState<string | null>(null);
  const [iconsActivityId, setIconsActivityId] = useState<string | null>(null);
  /** Editor d'icones obert, amb les altres classes on es poden copiar els canvis. */
  const [iconEditorGroups, setIconEditorGroups] = useState<Group[] | null>(null);
  /** Activitat de la qual es tria qui la fa (només alguns alumnes). */
  const [assignActivityId, setAssignActivityId] = useState<string | null>(null);
  const [activeRubricModal, setActiveRubricModal] = useState<{
    student: Student;
    activity: Activity;
    currentGrade: Grade | undefined;
  } | null>(null);
  const [savingKeys, setSavingKeys] = useState<Set<string>>(new Set());
  const [optimisticGrades, setOptimisticGrades] = useState<Map<string, GradeValue | null>>(new Map());

  // Filter students by search query (name or GestIB ID)
  const neseCount = useMemo(() => students.filter(isNese).length, [students]);
  const filteredStudents = useMemo(() => {
    const base = onlyNese ? students.filter(isNese) : students;
    if (!searchQuery.trim()) return base;
    const q = searchQuery.toLowerCase().trim();
    // Es busca pel nom tal com surt (format de la classe) i com a «Llinatges, Nom»
    return base.filter(s =>
      s.fullName.toLowerCase().includes(q) ||
      nameOf(s).toLowerCase().includes(q) ||
      (s.gestibId && s.gestibId.toLowerCase().includes(q))
    );
  }, [students, searchQuery, nameOf, onlyNese]);

  const parentRef = React.useRef<HTMLDivElement>(null);

  /**
   * Amb la capçalera plegada, la graella ocupa tot l'alt que queda fins a baix
   * de la pantalla. L'alt fix (100vh - 250px) pensat per a la capçalera oberta
   * deixava una franja buida de gairebé 200 px just quan es volia més espai.
   */
  const [foldedMaxHeight, setFoldedMaxHeight] = useState<number | null>(null);
  useLayoutEffect(() => {
    if (!topCollapsed) { setFoldedMaxHeight(null); return; }
    const measure = () => {
      const el = parentRef.current;
      const main = el?.closest('main');
      if (!el || !main) return;
      const mainRect = main.getBoundingClientRect();
      const top = el.getBoundingClientRect().top - mainRect.top + main.scrollTop;
      const padBottom = parseFloat(getComputedStyle(main).paddingBottom) || 0;
      // 2 px: la vora del contenidor blanc
      setFoldedMaxHeight(Math.max(320, Math.floor(main.clientHeight - padBottom - top - 2)));
    };
    measure();
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, [topCollapsed, students.length === 0]);
  const rowVirtualizer = useVirtualizer({
    count: filteredStudents.length,
    getScrollElement: () => parentRef.current,
    estimateSize: () => rowHeight,
    overscan: 5,
    // Sense flushSync: en desplaçar-se, React pinta quan pot i no bloqueja el
    // desplaçament (amb classes grans anava a batzegades)
    useFlushSync: false,
  });

  // En canviar l'alçada de fila (densitat o mida de lletra), el virtualitzador ha de tornar a comptar
  useEffect(() => { rowVirtualizer.measure(); }, [rowHeight]);

  // Track active cell for seamless Excel-like keyboard navigation (Enter, Arrows, Tab)
  // Per alumne i no per número de fila: si la llista canvia mentre s'escriu (arriba un alumne
  // nou del co-tutor), la cel·la oberta passava a ser la d'un altre i la nota hi anava a parar.
  const [editingCell, setEditingCell] = useState<{
    studentId: string;
    activityId: string;
  } | null>(null);

  /**
   * Mou l'edició a la cel·la veïna. Retorna false si no hi ha destí (última
   * fila o columna): la cel·la ho fa servir per deixar passar el Tab natiu en
   * lloc de capturar-lo per sempre (abans, Tab a l'última columna no sortia
   * mai de la graella: trampa de teclat).
   */
  const handleCellNavigate = (
    currentStudentId: string,
    currentActivityId: string,
    direction: GridDirection
  ): boolean => {
    const editable = filteredActivities.filter(a => a.evaluationType !== 'CALCULATED');
    const row = filteredStudents.findIndex(s => s.id === currentStudentId);
    const goTo = (index: number, activityId: string | undefined) => {
      const student = filteredStudents[index];
      if (activityId === undefined || !student) return false;
      rowVirtualizer.scrollToIndex(index, { align: 'auto' });
      setEditingCell({ studentId: student.id, activityId });
      return true;
    };
    if (row < 0) { setEditingCell(null); return false; }
    if (direction === 'home') return goTo(row, editable[0]?.id);
    if (direction === 'end') return goTo(row, editable[editable.length - 1]?.id);
    if (direction === 'top') return goTo(0, currentActivityId);
    if (direction === 'bottom') return goTo(filteredStudents.length - 1, currentActivityId);
    const column = editable.findIndex(a => a.id === currentActivityId);
    const moved =
      direction === 'down' ? goTo(row + 1, currentActivityId)
      : direction === 'up' ? goTo(row - 1, currentActivityId)
      : column >= 0 && goTo(row, editable[direction === 'right' ? column + 1 : column - 1]?.id);
    if (!moved) setEditingCell(null);
    return moved;
  };

  // Dreceres globals (Alt+N nova activitat, Alt+F cercar, Alt+M canviar de vista).
  // Amb Alt no xoquen amb l'edició de cel·les ni amb les dreceres del navegador.
  useEffect(() => {
    const handleGlobalKeyDown = (e: KeyboardEvent) => {
      if (!e.altKey || e.ctrlKey || e.metaKey) return;
      const key = e.key.toLowerCase();
      if (key === 'n') {
        e.preventDefault();
        onAddActivity();
      } else if (key === 'f') {
        e.preventDefault();
        document.getElementById('student-search-input')?.focus();
      } else if (key === 'm') {
        e.preventDefault();
        // El que s'està escrivint es desa en sortir del quadre: canviar de vista el treia abans
        (document.activeElement as HTMLElement | null)?.blur?.();
        const order: Array<typeof viewMode> = ['GRID', 'SUBJECTS', 'CARDS', 'ACTIVITY', 'SEATING', 'OBSERVATIONS', 'ATTENDANCE', 'PLANNER'];
        handleSetViewMode(order[(order.indexOf(viewMode) + 1) % order.length]);
      }
    };
    window.addEventListener('keydown', handleGlobalKeyDown);
    return () => window.removeEventListener('keydown', handleGlobalKeyDown);
  }, [onAddActivity, viewMode]);

  const activeRowStudentId = editingCell?.studentId ?? null;
  const activeColActivityId = editingCell !== null ? editingCell.activityId : null;
  useLayoutEffect(() => {
    const el = activeStyleRef.current;
    if (!el) return;
    const esc = (v: string) => (typeof CSS !== 'undefined' && CSS.escape ? CSS.escape(v) : v);
    const overlay = 'background-image:linear-gradient(rgba(14,165,233,.1),rgba(14,165,233,.1))';
    el.textContent = [
      activeRowStudentId ? `.grade-grid tr[data-row="${esc(activeRowStudentId)}"]>td[data-col]{${overlay}}` : '',
      activeColActivityId ? `.grade-grid td[data-col="${esc(activeColActivityId)}"]{${overlay}}` : '',
    ].join('');
  }, [activeRowStudentId, activeColActivityId]);

  const resolveGradeValue = (studentId: string, activityId: string): GradeValue | null | undefined => {
    const key = `${studentId}_${activityId}`;
    if (optimisticGrades.has(key)) {
      return optimisticGrades.get(key);
    }
    return gradeMap.get(key)?.value;
  };

  /** Canvia el plànol a partir de com és ara. Retorna si s'ha desat. */
  const handleChangeSeating = async (change: (current: SeatingChartConfig) => SeatingChartConfig): Promise<boolean> => {
    try {
      await nativeDb.update<Group>('groups', group.id, g => ({ ...g, seatingChart: change(g.seatingChart ?? DEFAULT_SEATING) }));
      return true;
    } catch (err: any) {
      toastError('El plànol NO s\'ha desat', err?.message);
      return false;
    }
  };
  /** Canvia una activitat a partir de com és ara (el co-tutor en pot haver canviat una altra cosa). */
  const changeActivity = (id: string, change: (latest: Activity) => Activity) =>
    nativeDb.update<Activity>('activities', id, latest => ({ ...change(latest), ...(userEmail ? { updatedBy: userEmail } : {}) }));

  /**
   * Els valors optimistes només han de viure mentre la nota viatja cap a
   * IndexedDB. Quan la base de dades ja retorna el mateix valor, l'entrada
   * s'elimina: si no, el mapa creixia sense límit i continuava tapant el valor
   * real (per exemple, després que una sincronització portés el canvi d'un
   * co-tutor, la graella seguia mostrant l'antic).
   */
  useEffect(() => {
    setOptimisticGrades(prev => {
      if (prev.size === 0) return prev;
      const next = new Map(prev);
      let changed = false;
      for (const [key, optimisticValue] of prev) {
        const stored = gradeMap.get(key)?.value ?? null;
        if (JSON.stringify(stored) === JSON.stringify(optimisticValue ?? null)) {
          next.delete(key);
          changed = true;
        }
      }
      return changed ? next : prev;
    });
  }, [grades]);

  const studentIdList = useMemo(() => students.map(s => s.id), [students]);
  // Icones de seguiment: recompte de cada columna i de cada alumne
  const iconSet = useMemo(() => groupIcons(group), [group.gradeIcons]); // eslint-disable-line react-hooks/exhaustive-deps
  const iconCounts = useMemo(() => iconCountsByActivity(grades, new Set(students.map(s => s.id)), iconSet), [grades, students, iconSet]);
  const iconsActivity = iconsActivityId ? activities.find(a => a.id === iconsActivityId && !a.isDeleted) ?? null : null;
  const iconTotals = useMemo(() => {
    const out = new Map<string, number>();
    if (!iconsActivityId) return out;
    const live = new Set(activities.filter(a => !a.isDeleted).map(a => a.id));
    for (const g of grades) {
      if (!g.icons || g.isDeleted || !live.has(g.activityId)) continue;
      for (const c of iconsOf(g, iconSet)) out.set(`${g.studentId}_${c}`, (out.get(`${g.studentId}_${c}`) ?? 0) + 1);
    }
    return out;
  }, [grades, activities, iconsActivityId, iconSet]);
  const cellIcons = (studentId: string, activityId: string) => iconsOf(gradeMap.get(`${studentId}_${activityId}`), iconSet);
  const filesOf = (studentId: string, activityId: string) => attachmentsOf(gradeMap.get(`${studentId}_${activityId}`)).length;
  const attachmentsFor = (studentId: string, activityId: string) => (
    <AttachmentsSection
      owner={{ groupId: group.id, studentId, activityId }}
      items={gradeMap.get(`${studentId}_${activityId}`)?.attachments}
      group={group}
      userEmail={userEmail}
    />
  );
  const setIcons = async (studentId: string, activityId: string, changes: Record<GradeIconCode, boolean>) => {
    if (Object.keys(changes).length === 0) return;
    try {
      await saveGradeIcons(studentId, activityId, group.id, changes, userEmail);
    } catch (err: any) {
      toastError('La icona NO s\'ha desat', `${err?.message ?? 'Error desconegut'}. Torna-ho a provar.`);
    }
  };
  const statsActivity = statsActivityId ? activities.find(a => a.id === statsActivityId && !a.isDeleted) ?? null : null;
  const assignActivity = assignActivityId ? activities.find(a => a.id === assignActivityId && !a.isDeleted) ?? null : null;
  /**
   * Dreceres «els que han suspès…» per a una activitat: la nota de cada àrea seva
   * (sense comptar-la) i cada activitat de la mateixa àrea i trimestre.
   */
  const failingOptionsFor = (target: Activity): FailingOption[] => {
    const termLabel = { T1: '1r trim.', T2: '2n trim.', T3: '3r trim.' }[target.term];
    const others = activities.filter(a => !a.isDeleted && a.id !== target.id && a.term === target.term && a.evaluationType !== 'ATTENDANCE');
    const options: FailingOption[] = [];
    // (la nota del trimestre de l'activitat, encara que la graella en mostri un altre)
    const { scorer: ofTerm } = termScores(target.term);
    for (const area of activityAreas(target)) {
      const failing = new Map<string, number | null>();
      for (const st of students) {
        const sc = ofTerm.areaScore(st.id, others, area)?.score;
        if (sc !== undefined && !isPass(sc)) failing.set(st.id, sc);
      }
      options.push({ key: `area:${area}`, label: `Suspesos a ${getSubjectInfo(area as SubjectType).label} (nota de l'àrea, ${termLabel})`, failing });
    }
    // Alumnat NESE: proves adaptades
    for (const area of activityAreas(target)) {
      const label = getSubjectInfo(area as SubjectType).label;
      const acs = students.filter(st => hasAcs(st, area));
      const pi = students.filter(st => hasPi(st, area));
      if (acs.length) options.push({ key: `acs:${area}`, label: `Amb ACS a ${label}`, failing: new Map(acs.map(st => [st.id, null])) });
      if (pi.length) options.push({ key: `pi:${area}`, label: `Amb PI a ${label}`, failing: new Map(pi.map(st => [st.id, null])) });
    }
    const nese = students.filter(isNese);
    if (nese.length) options.push({ key: 'nese', label: 'Tot l\'alumnat NESE', failing: new Map(nese.map(st => [st.id, null])) });
    for (const a of others) {
      if (a.evaluationType === 'CALCULATED' && !a.isAreaGrade) continue;
      if (!activityAreas(a).some(x => activityAreas(target).includes(x))) continue;
      const failing = new Map<string, number | null>();
      for (const st of students) {
        const sc = scorer.normalizedScore(st.id, a);
        if (sc !== null && !isPass(sc)) failing.set(st.id, sc);
      }
      options.push({ key: a.id, label: `Suspesos a ${activityCodeMap.get(a.id) ?? ''} · ${a.title}`, failing });
    }
    return options;
  };

  /** Avís en intentar canviar una nota d'una columna bloquejada. */
  const warnLocked = (activity: Activity) =>
    toast({ variant: 'info', title: `«${activity.title}» està bloquejada`, description: 'Per canviar-hi notes, desbloqueja-la al menú de la columna.', key: 'column-locked' });

  /** Bloqueja o desbloqueja una columna. */
  const toggleLocked = async (activity: Activity) => {
    const locked = !activity.locked;
    try {
      await changeActivity(activity.id, ({ locked: _was, ...latest }) => (locked ? { ...latest, locked } : latest));
      toast({ variant: 'success', title: locked ? `«${activity.title}» bloquejada` : `«${activity.title}» desbloquejada`, description: locked ? 'Les notes ja no es poden canviar per error.' : undefined, key: 'column-locked' });
    } catch (err: any) {
      toastError(locked ? 'No s\'ha pogut bloquejar' : 'No s\'ha pogut desbloquejar', err?.message);
    }
  };

  /** Desa només l'observació d'una nota, sense tocar-ne el valor (pot no tenir-ne). */
  const handleSaveNote = async (studentId: string, activityId: string, text: string) => {
    const current = gradeMap.get(`${studentId}_${activityId}`)?.feedback ?? '';
    if (text === current) return;
    await handleSaveGrade(studentId, activityId, resolveGradeValue(studentId, activityId) ?? null, false, text);
  };

  /**
   * L'última versió de `handleSaveGrade`, per al «Desfer» dels avisos. L'avís guardava la
   * versió de quan es va posar la nota, que encara veia la nota d'abans: en prémer «Desfer»
   * creia que no hi havia res a canviar i no feia res.
   */
  const saveGradeRef = useRef<typeof handleSaveGrade | null>(null);

  const handleSaveGrade = async (
    studentId: string,
    activityId: string,
    value: GradeValue | null,
    isUndo = false,
    /** Observació (rúbriques). `undefined`: no la toquis. */
    feedback?: string
  ) => {
    const key = `${studentId}_${activityId}`;
    const previousValue = resolveGradeValue(studentId, activityId) ?? null;
    const previousFeedback = gradeMap.get(key)?.feedback ?? '';
    const feedbackChanged = feedback !== undefined && feedback !== previousFeedback;
    if (JSON.stringify(previousValue) === JSON.stringify(value) && !feedbackChanged) return; // res a canviar
    // Columna bloquejada: la nota no es canvia (l'observació sí)
    const target = activities.find(a => a.id === activityId);
    if (target?.locked && JSON.stringify(previousValue) !== JSON.stringify(value)) {
      warnLocked(target);
      return;
    }

    setSavingKeys(prev => new Set(prev).add(key));
    setOptimisticGrades(prev => new Map(prev).set(key, value));
    try {
      await saveGrade(studentId, activityId, group.id, value, feedback, userEmail);
      // «Desfer» només quan la nota s'esborra o se sobreescriu una d'existent:
      // en posar-ne una de nova ja hi ha el tick verd, i un avís per cada tecla
      // seria soroll.
      if (!isUndo && previousValue !== null) {
        toast({
          variant: 'success',
          title: value === null ? 'Nota esborrada'
            : JSON.stringify(previousValue) === JSON.stringify(value) ? 'Observació desada'
            : 'Nota substituïda',
          action: {
            label: 'Desfer',
            onClick: () => { void saveGradeRef.current?.(studentId, activityId, previousValue, true, feedback !== undefined ? previousFeedback : undefined); },
          },
          key: 'grade-undo', // un sol avís encara que es canviïn diverses notes seguides
        });
      } else if (!isUndo) {
        announce('Nota desada'); // qui no veu el tick verd també ho ha de saber
      }
    } catch (err: any) {
      // Abans l'error només anava a la consola i el valor optimista es quedava a
      // la graella: el docent veia una nota que mai s'havia desat. Ara es desfà
      // el canvi a pantalla i se l'avisa.
      console.error('Error saving grade:', err);
      setOptimisticGrades(prev => {
        const next = new Map(prev);
        next.delete(key); // torna a mostrar el que hi ha realment a la base de dades
        return next;
      });
      toastError(
        'La nota NO s\'ha desat',
        `${err?.message ?? 'Error desconegut'}. Torna-ho a provar; si continua, exporta una còpia de seguretat.`
      );
    } finally {
      setTimeout(() => {
        setSavingKeys(prev => {
          const next = new Set(prev);
          next.delete(key);
          return next;
        });
      }, 1200);
    }
  };

  saveGradeRef.current = handleSaveGrade;

  // ==========================================
  // Ordre de les columnes (arrossegar i deixar anar, o «Moure» al menú)
  // ==========================================
  const [dragColId, setDragColId] = useState<string | null>(null);
  const [dropTarget, setDropTarget] = useState<{ id: string; after: boolean } | null>(null);

  /** Desa un canvi d'ordre i ofereix desfer-lo. */
  const saveColumnOrder = async (changed: Activity[], message: string) => {
    if (changed.length === 0) return;
    // Només es toca el lloc de cada columna: la resta de l'activitat pot haver canviat mentrestant
    const placesOf = (list: Activity[]) => new Map(list.map(a => [a.id, a.position]));
    const place = (places: Map<string, number | undefined>) =>
      nativeDb.updateMany<Activity>('activities', [...places.keys()], ({ position: _old, ...a }) => {
        const position = places.get(a.id);
        return { ...a, ...(position !== undefined ? { position } : {}), ...(userEmail ? { updatedBy: userEmail } : {}) };
      });
    const previous = placesOf(activities.filter(a => changed.some(c => c.id === a.id)));
    try {
      await place(placesOf(changed));
      toast({
        variant: 'success',
        title: message,
        key: 'column-order',
        action: {
          label: 'Desfer',
          onClick: () => {
            place(previous).catch(err => toastError("No s'ha pogut desfer", err?.message));
          },
        },
      });
    } catch (err: any) {
      toastError("No s'ha pogut desar l'ordre de les columnes", err?.message);
    }
  };

  const moveColumnTo = (activityId: string, targetIndex: number) => {
    const changed = moveActivityColumn({
      activities,
      visibleIds: filteredActivities.map(a => a.id),
      activityId,
      targetIndex,
      now: new Date().toISOString(),
    });
    const title = activities.find(a => a.id === activityId)?.title ?? 'La columna';
    saveColumnOrder(changed, `«${title}» s'ha mogut`);
  };

  const moveColumnBy = (activityId: string, delta: number) => {
    const idx = filteredActivities.findIndex(a => a.id === activityId);
    if (idx < 0) return;
    moveColumnTo(activityId, idx + delta);
  };

  const resetColumnOrder = async () => {
    const ok = await requestConfirm({
      title: "Tornar a l'ordre per data?",
      message: "Les columnes tornaran a anar per data i, el mateix dia, per codi (A1, A2…). Les notes i les fórmules no canvien.",
      confirmLabel: "Ordenar per data",
    });
    if (!ok) return;
    saveColumnOrder(clearActivityOrder(activities, new Date().toISOString()), 'Columnes ordenades per data');
  };

  const handleColumnDrop = () => {
    if (!dragColId || !dropTarget) return;
    const from = filteredActivities.findIndex(a => a.id === dragColId);
    const over = filteredActivities.findIndex(a => a.id === dropTarget.id);
    if (from < 0 || over < 0) return;
    // Índex final dins la llista sense la columna que es mou
    let to = over + (dropTarget.after ? 1 : 0);
    if (from < to) to -= 1;
    moveColumnTo(dragColId, to);
  };

  /**
   * Desa diverses notes d'una columna d'un cop (avaluació de tota la classe i el
   * seu «Desfer»). Retorna quantes s'han desat.
   */
  const applyGradeChanges = async (activityId: string, items: { studentId: string; value: GradeValue | null }[]): Promise<number> => {
    const keys = items.map(i => `${i.studentId}_${activityId}`);
    setSavingKeys(prev => new Set([...prev, ...keys]));
    setOptimisticGrades(prev => {
      const next = new Map(prev);
      items.forEach((i, idx) => next.set(keys[idx], i.value));
      return next;
    });
    let saved = 0;
    const failed: string[] = [];
    for (const [idx, item] of items.entries()) {
      try {
        await saveGrade(item.studentId, activityId, group.id, item.value, undefined, userEmail);
        saved++;
      } catch (err) {
        console.error('Error saving grade:', err);
        failed.push(keys[idx]);
      }
    }
    if (failed.length > 0) {
      setOptimisticGrades(prev => {
        const next = new Map(prev);
        failed.forEach(k => next.delete(k));
        return next;
      });
      toastError('Algunes notes NO s\'han desat', `${failed.length} de ${items.length}. Torna-ho a provar.`);
    }
    setTimeout(() => {
      setSavingKeys(prev => {
        const next = new Set(prev);
        keys.forEach(k => next.delete(k));
        return next;
      });
    }, 1200);
    return saved;
  };

  /** Posa la mateixa nota a tota la classe (des del menú de la columna). */
  const handleBulkGrade = async (activityId: string, value: GradeValue, mode: BulkGradeMode) => {
    const bulkActivity = activities.find(a => a.id === activityId);
    if (bulkActivity?.locked) { warnLocked(bulkActivity); return; }
    const plan = planBulkGrade({
      // Només els que fan l'activitat (una recuperació no és per a tothom)
      studentIds: (bulkActivity ? studentsFor(bulkActivity, students) : students).map(s => s.id),
      value,
      mode,
      current: studentId => resolveGradeValue(studentId, activityId),
    });
    const label = gradeLabel(value);
    if (plan.changes.length === 0) {
      toast({ variant: 'info', title: 'No hi ha res a canviar', description: mode === 'EMPTY' ? 'Tots els alumnes ja tenen nota en aquesta activitat.' : `Tothom ja té «${label}».`, key: 'bulk-grade' });
      return;
    }
    const saved = await applyGradeChanges(activityId, plan.changes.map(c => ({ studentId: c.studentId, value: c.next })));
    if (saved === 0) return;
    const kept = plan.keptExisting === 1 ? " (1 ja en tenia i no s'ha tocat)"
      : plan.keptExisting > 1 ? ` (${plan.keptExisting} ja en tenien i no s'han tocat)` : '';
    toast({
      variant: 'success',
      title: `«${label}» a ${saved === 1 ? '1 alumne' : `${saved} alumnes`}`,
      description: `Ara canvia només els que siguin diferents${kept}.`,
      durationMs: 15_000,
      key: 'bulk-grade',
      action: {
        label: 'Desfer',
        onClick: () => {
          applyGradeChanges(activityId, plan.changes.map(c => ({ studentId: c.studentId, value: c.previous })))
            .then(n => n > 0 && toast({ variant: 'success', title: 'Desfet', description: 'Les notes tornen a ser com abans.', key: 'bulk-grade' }));
        },
      },
    });
  };

  const getSubjectInfo = (subCode?: SubjectType) => {
    return getGroupSubjects(group).find(s => s.code === subCode) || {
      code: 'ALTRES',
      label: 'Altres',
      shortLabel: 'Altres',
      icon: 'folder',
      color: 'bg-slate-100 text-slate-700',
    };
  };

  const getEvaluationTypeIcon = (type: EvaluationType) => {
    switch (type) {
      case 'NUMERIC':
        return <Hash className="w-3.5 h-3.5 text-blue-600" />;
      case 'QUALITATIVE':
        return <Tag className="w-3.5 h-3.5 text-sky-600" />;
      case 'RUBRIC':
        return <Award className="w-3.5 h-3.5 text-sky-700" />;
      case 'CALCULATED':
        return <Calculator className="w-3.5 h-3.5 text-cyan-600" />;
    }
  };

  /**
   * Puntuació 0-10 comparable de qualsevol nota. Passar l'activitat és el que
   * permet respectar les escales qualitatives personalitzades i el maxScore
   * configurat: vegeu services/calculations/grade-normalization.ts.
   */
  const getNormalizedScore = (
    val: GradeValue | null | undefined,
    activity?: Activity
  ): number | null => normalizeGradeScore(val, activity);

  // Font única del càlcul (columnes calculades, nota final, mitjanes): la
  // mateixa que fan servir el butlletí i el generador d'equips.
  // Es manté entre pintades (desplaçar-se, passar el ratolí) i es refà quan
  // canvien les notes: així la memòria cau de les fórmules serveix de veritat.
  // Els ajustos són a les fitxes dels alumnes, que canvien per moltes altres coses: si els
  // ajustos són els mateixos, no s'ha de tornar a calcular res
  const adjustedRef = useRef<AdjustedGrades>({});
  const adjusted = useMemo(() => (adjustedRef.current = replaceEqualDeep(adjustedRef.current, adjustedGradesOf(students))), [students]);
  const termScores = useMemo(
    () => scorersByTerm({ group, activities, resolveGradeValue, adjusted }),
    [group, activities, grades, optimisticGrades, adjusted] // eslint-disable-line react-hooks/exhaustive-deps
  );
  const { scorer, activities: termActivities } = termScores(selectedTerm);

  // «Passar al GestIB»: el recorregut, i les notes que ja s'hi havien passat i han canviat
  const transfer = useMemo(() => new GestibTransfer(group, termScores), [group, termScores]);
  const [transferStart, setTransferStart] = useState<TransferStart | null>(null);
  const gestibChanges = useGestibChanges({ group, students, transfer, isOpen: transferStart !== null, onShow: setTransferStart });
  /** Des de la graella: el trimestre i l'àrea que es miren (amb «Tot el curs», on hi ha canvis o el darrer amb notes). */
  const openTransfer = () => setTransferStart({
    term: selectedTerm !== 'ALL' ? selectedTerm : gestibChanges[0]?.term ?? transfer.gradedTerms(students).pop() ?? 'T1',
    ...(selectedSubjects.length === 1 ? { area: selectedSubjects[0] } : {}),
  });

  /**
   * Alumnes en risc (student-risk.ts): alguna àrea per sota de 5 en el trimestre
   * que es mira, o massa faltes o retards. Totes les àrees, encara que el filtre
   * en mostri només una: l'avís és de l'alumne, no de la vista.
   */
  // Amb poca prioritat (useDeferredValue): es refà a cada nota i, en una classe
  // gran, no ha de fer esperar el teclat; l'avís s'actualitza un moment després.
  const deferredScorer = useDeferredValue(scorer);
  /** Llindars de la classe (Ajustos de la classe → Avisos); per defecte, els de student-risk.ts. */
  const riskRules = useMemo(() => resolveRiskRules(group.riskRules), [group.riskRules]);
  const riskByStudent = useMemo(() => {
    const scorer = deferredScorer;
    if (!riskRules.enabled) return new Map<string, RiskReason[]>();
    const termActs = activities.filter(a => !a.isDeleted && a.evaluationType !== 'ATTENDANCE' && (selectedTerm === 'ALL' || a.term === selectedTerm));
    const areas = scorer.areasWithGrades(termActs); // també les notes rebudes dels especialistes
    const map = new Map<string, RiskReason[]>();
    for (const st of students) {
      const areaScores = areas.map(area => ({
        area,
        label: getGroupSubjects(group).find(x => x.code === area)?.shortLabel ?? area,
        score: scorer.areaScore(st.id, termActs, area)?.score ?? null,
      }));
      const reasons = studentRisks(areaScores, attendanceSummary(st.id, activities, resolveGradeValue, selectedTerm), riskRules);
      if (reasons.length) map.set(st.id, reasons);
    }
    return map;
  }, [deferredScorer, students, activities, selectedTerm, group, riskRules]); // eslint-disable-line react-hooks/exhaustive-deps
  const [isRiskListOpen, setIsRiskListOpen] = useState(false);

  // Accions de les cel·les: un objecte que no canvia mai (perquè les cel·les
  // memoritzades no es tornin a pintar), que crida la versió actual de cada funció.
  const cellActionsRef = useRef<GradeCellActions | null>(null);
  cellActionsRef.current = {
    save: (studentId, activityId, value) => { handleSaveGrade(studentId, activityId, value); },
    startEdit: (studentId, activityId) => setEditingCell({ studentId, activityId }),
    closeEdit: (studentId, activityId) =>
      setEditingCell(prev => (prev && prev.studentId === studentId && prev.activityId === activityId ? null : prev)),
    navigate: (studentId, activityId, direction) => handleCellNavigate(studentId, activityId, direction),
    openRubric: (student, activity) => {
      const grade = gradeMap.get(`${student.id}_${activity.id}`);
      const val = resolveGradeValue(student.id, activity.id);
      setActiveRubricModal({
        student,
        activity,
        currentGrade: {
          ...(grade || { id: '', studentId: student.id, activityId: activity.id, groupId: group.id, createdAt: '', updatedAt: '' }),
          value: (val || null) as any,
        },
      });
    },
    openNote: (student, activity) => setNoteTarget({ student, activity }),
    openIcons: activity => setIconsActivityId(activity.id),
    openAssign: activity => setAssignActivityId(activity.id),
    lockedHint: activity => warnLocked(activity),
    hover: (_studentId, activityId) => setHoveredCol(activityId),
    leaveColumn: () => setHoveredCol(null),
  };
  const cellActions = useMemo<GradeCellActions>(() => ({
    save: (...a) => cellActionsRef.current!.save(...a),
    startEdit: (...a) => cellActionsRef.current!.startEdit(...a),
    closeEdit: (...a) => cellActionsRef.current!.closeEdit(...a),
    navigate: (...a) => cellActionsRef.current!.navigate(...a),
    openRubric: (...a) => cellActionsRef.current!.openRubric(...a),
    openNote: (...a) => cellActionsRef.current!.openNote(...a),
    openIcons: (...a) => cellActionsRef.current!.openIcons(...a),
    openAssign: (...a) => cellActionsRef.current!.openAssign(...a),
    lockedHint: (...a) => cellActionsRef.current!.lockedHint(...a),
    hover: (...a) => cellActionsRef.current!.hover(...a),
    leaveColumn: () => cellActionsRef.current!.leaveColumn(),
  }), []);

  // Nivells per columna i del grup, estables entre pintades
  const groupLevels = useMemo(() => getGroupQualitativeLevels(group), [group]);
  const calcLevels = useMemo(() => (showsQualitativeLevels(group) ? groupLevels : null), [group, groupLevels]);
  const allowedLevelsByActivity = useMemo(() => {
    const map = new Map<string, QualitativeLevelOption[]>();
    for (const a of activities) map.set(a.id, getActivityLevels(a, group));
    return map;
  }, [activities, group]);

  const evaluateStudentCalculation = (studentId: string, activity: Activity) =>
    scorer.evaluateCalculated(studentId, activity);

  /**
   * Calculates the weighted final score for a student across filtered activities
   */
  const calculateStudentFinalScore = (studentId: string) =>
    selectedSubjects.length === 0
      ? scorer.finalScore(studentId, filteredActivities)
      : selectedSubjects.length === 1
      ? scorer.areaScore(studentId, filteredActivities, selectedSubjects[0])
      : scorer.combinedAreasScore(studentId, filteredActivities, selectedSubjects);

  /**
   * Exporta el que es veu (trimestre i àrees filtrats) a un fitxer per a Excel:
   * per a la junta d'avaluació i per passar les notes al GestIB (grid-export.ts).
   * Hi va tot l'alumnat, encara que hi hagi una cerca escrita.
   */
  const handleExportGrid = async () => {
    try {
      const shown = filteredActivities;
      const areasShown = areaColumns.length > 0
        ? areaColumns
        : selectedSubjects.length === 0
          ? [...new Set(shown.flatMap(a => activityAreas(a)))]
          : [];
      const csv = buildGridCsv({
        students,
        activities: shown,
        scorer,
        resolveGradeValue,
        codeOf: a => activityCodeMap.get(a.id),
        areas: areasShown.length > 1 ? areasShown.map(code => ({ code, label: getSubjectInfo(code as SubjectType).label })) : [],
        withLevels: showsQualitativeLevels(group),
        finalScore: id => calculateStudentFinalScore(id),
        categories: selectedSubjects.length === 1 ? categoriesForArea(classCategories, selectedSubjects[0]) : [],
        categoryBreakdown: selectedSubjects.length === 1 ? finalBreakdown : undefined,
      });
      const termPart = { ALL: 'curs', T1: '1r_trimestre', T2: '2n_trimestre', T3: '3r_trimestre' }[selectedTerm];
      const areaPart = selectedSubjects.length === 0 ? '' : `_${selectedSubjects.map(a => getSubjectInfo(a as SubjectType).shortLabel).join('-')}`;
      await saveTextFile(csv, `Notes_${group.name}_${termPart}${areaPart}_${todayISO()}.csv`, 'text/csv;charset=utf-8');
      toast({
        variant: 'success',
        title: 'Graella exportada',
        description: `${students.length} alumnes i ${shown.length} activitats. S'obre amb Excel, LibreOffice o Google Fulls.`,
        key: 'grid-export',
      });
    } catch (err: any) {
      toastError('No s\'ha pogut exportar la graella', err?.message);
    }
  };

  /**
   * Desglossament per categories de la nota que es veu (grade-categories.ts):
   * només quan es mira una sola àrea que en té.
   */
  const finalBreakdown = (studentId: string) =>
    selectedSubjects.length === 1 && !scorer.areaGradeFor(studentId, filteredActivities, selectedSubjects[0])
      ? scorer.categoryBreakdown(studentId, filteredActivities, selectedSubjects[0])
      : null;
  const classCategories = useMemo(() => activeCategories(group), [group]);
  /** La nota final que s'explica o s'ajusta (panell «D'on surt la nota?»): de qui, quan i de quines àrees (buit: totes). */
  const [explaining, setExplaining] = useState<{ studentId: string; term: Term; areas: string[] } | null>(null);
  /** La nota final que es veu a la graella és d'una sola àrea: es pot ajustar encara que no n'hi hagi cap. */
  const isOneArea = selectedSubjects.length === 1 || (selectedSubjects.length === 0 && scorer.areasWithGrades(filteredActivities).length === 1);
  const explainFinal = (studentId: string, areas = selectedSubjects) => setExplaining({ studentId, term: selectedTerm, areas });
  /** Àrees ajustades pel docent que entren a la nota final que es veu. */
  const adjustmentsIn = (studentId: string): (Adjustment & { area: string })[] =>
    !adjusted[studentId] ? [] : (selectedSubjects.length > 0 ? selectedSubjects : scorer.areasOf(filteredActivities)).flatMap(area => {
      const own = scorer.adjustment(studentId, filteredActivities, area);
      return own ? [{ ...own, area }] : [];
    });
  const adjustedInWords = (list: (Adjustment & { area: string })[]) => list.map(a =>
    `${getSubjectInfo(a.area as SubjectType).shortLabel}: ajustada a ${formatNota(a.adjusted.score, 2)} (el càlcul ${a.calculated ? `dona ${formatNota(a.calculated.score, 2)}` : 'no en dona cap'})${a.outdated ? '. El càlcul ha canviat des que es va ajustar' : ''}`).join('\n');

  // Una nota ajustada no es mou quan en canvia una d'una activitat: si el càlcul ja és un altre, es diu
  useOutdatedAdjustments({
    group, students, termScores,
    onShow: list => {
      if (list.length === 1) { setExplaining({ studentId: list[0].studentId, term: list[0].term, areas: [list[0].area] }); return; }
      setSelectedTerm(list[0].term);
      handleSetViewMode('SUBJECTS');
    },
  });

  /** Posa la nota final d'una àrea que ha decidit el docent (`null`: torna a ser la calculada), i ofereix desfer-ho. */
  const adjustGrade = async (studentId: string, term: Term, area: string, next: AdjustedGrade | null): Promise<boolean> => {
    const key = termAreaKey(term, area);
    const before = students.find(s => s.id === studentId)?.adjustedGrades?.[key] ?? null;
    const label = getSubjectInfo(area as SubjectType).shortLabel;
    try {
      await saveAdjustedGrade(studentId, key, next, userEmail);
      const level = next ? scorer.scoreTone(next.score).levelCode : '';
      toast({
        variant: 'success',
        key: 'grade-adjusted',
        title: next ? `${label}: nota ajustada a ${formatNota(next.score, 2)}${level ? ` (${level})` : ''}` : `${label}: torna la nota calculada`,
        action: {
          label: 'Desfer',
          onClick: () => { saveAdjustedGrade(studentId, key, before, userEmail).catch(err => toastError('No s\'ha pogut desfer', err?.message)); },
        },
      });
      return true;
    } catch (err: any) {
      toastError('La nota NO s\'ha ajustat', `${err?.message ?? 'Error desconegut'}. Torna-ho a provar.`);
      return false;
    }
  };
  /** Nota de cada àrea que es veu (la «Mitjana global» d'una classe amb categories n'és la mitjana). */
  const areaScoresOf = (studentId: string) => {
    if (!scorer.usesAreaMean(filteredActivities) || selectedSubjects.length === 1) return null;
    const areas = selectedSubjects.length > 1 ? selectedSubjects : scorer.areasWithGrades(filteredActivities);
    return areas.map(area => ({ area, label: getSubjectInfo(area as SubjectType).label, score: scorer.areaScore(studentId, filteredActivities, area)?.score ?? null }));
  };
  /** Text del títol de la nota final: d'on surt. */
  const finalExplanation = (studentId: string, own: ReturnType<typeof adjustmentsIn>): string | undefined => {
    if (own.length > 0) return adjustedInWords(own);
    if (selectedSubjects.length === 1) {
      const override = scorer.areaGradeFor(studentId, filteredActivities, selectedSubjects[0]);
      if (override) return `Nota de l'àrea: ${activityCodeMap.get(override.activity.id) ?? ''} · ${override.activity.title}`;
    }
    const breakdown = finalBreakdown(studentId);
    if (breakdown) return describeBreakdown(breakdown, n => formatNota(n, 2));
    const areas = areaScoresOf(studentId);
    if (!areas) return undefined;
    return ['Mitjana de les notes de cada àrea:', ...areas.map(x => `${x.label}: ${x.score === null ? 'sense notes' : formatNota(x.score, 2)}`)].join('\n');
  };
  /** Activitats que es veuen i no tenen categoria en una àrea que en fa servir: no hi compten. */
  const uncategorizedShown = classCategories.length === 0
    ? 0
    : filteredActivities.filter(a =>
        activityAreas(a)
          .filter(area => selectedSubjects.length === 0 || selectedSubjects.includes(area))
          .some(area => categoriesForArea(classCategories, area).length > 0 && areaWeight(a, area) > 0 && !categoryOf(a, area, classCategories))
      ).length;

  const computeColumnAverage = (activity: Activity) => {
    const avg = scorer.columnAverage(activity, students.map(s => s.id));
    return avg === null ? null : formatNota(avg, 1);
  };

  if (students.length === 0) {
    return (
      <EmptyState
        icon={<Users className="w-8 h-8" />}
        badgeText="Classe sense alumnat"
        title={`La classe «${group.name}» encara no té cap alumne`}
        description="Pots importar directament l'alumnat a partir d'un fitxer CSV o llista de GestIB, o afegir-los manualment per començar a avaluar."
        primaryAction={
          onOpenGestibImport
            ? {
                label: "Importar l'alumnat des de GestIB",
                onClick: onOpenGestibImport,
                icon: <FileSpreadsheet className="w-4 h-4" />,
              }
            : undefined
        }
      />
    );
  }

  return (
    <GradeIconSet.Provider value={iconSet}>
    <div className="space-y-3">
      {/* Part de dalt plegada: una sola línia amb la classe i els filtres actius */}
      {topCollapsed && (
        <button
          type="button"
          onClick={onToggleTop}
          className="w-full flex items-center gap-2 px-3 py-1.5 bg-white hover:bg-slate-50 rounded-xl border border-slate-200/80 shadow-2xs text-left transition print:hidden"
          title="Mostrar la capçalera, els indicadors i els filtres"
          aria-expanded={false}
        >
          <ChevronDown className="w-4 h-4 text-slate-500 shrink-0" />
          <span className="text-xs font-bold text-slate-900 truncate">{group.name}</span>
          <span className="text-xs text-slate-500 truncate">
            · {({ ALL: 'Tots els trimestres', T1: '1r trimestre', T2: '2n trimestre', T3: '3r trimestre' } as Record<string, string>)[selectedTerm]}
            {' · '}
            {selectedSubjects.length === 0 ? 'Totes les àrees' : selectedSubjects.map(a => getSubjectInfo(a as any).shortLabel).join(' + ')}
            {searchQuery ? ` · «${searchQuery}»` : ''}
            {onlyNese ? ' · només NESE' : ''}
            {' · '}{filteredActivities.length} activitats
          </span>
          {gestibChanges.length > 0 && <span className="px-1.5 rounded-lg border border-amber-400 bg-amber-100 text-xs font-bold text-amber-900 shrink-0">GestIB: {gestibChanges.length} per canviar</span>}
          <span className="ml-auto text-xs font-semibold text-sky-700 shrink-0">Mostrar filtres</span>
        </button>
      )}

      {/* Resum de la classe: només on hi ha notes (no al Diari, l'Assistència ni el Plànol) */}
      {!topCollapsed && (viewMode === 'GRID' || viewMode === 'SUBJECTS') && <ClassKpiBar
        students={students}
        filteredActivities={filteredActivities}
        levels={calcLevels}
        getStudentScore={calculateStudentFinalScore}
        riskCount={riskByStudent.size}
        onShowRisks={() => setIsRiskListOpen(true)}
        getActivityAverage={act => {
          const avg = computeColumnAverage(act);
          return avg !== null ? parseFloat(avg) : null;
        }}
      />}

      {/* Term & Subject Filters Bar with Student Search */}
      <div className={`flex flex-wrap items-center justify-between gap-2 bg-white p-2 rounded-2xl border border-slate-200/80 shadow-2xs ${topCollapsed ? 'hidden' : ''}`}>
        {/* Left: Term Tabs, Subject Selector and Student Search */}
        <div className={`flex flex-wrap items-center gap-2 ${viewMode === 'OBSERVATIONS' || viewMode === 'ATTENDANCE' || viewMode === 'PLANNER' ? 'hidden' : ''}`}>
          {/* Term Tabs */}
          <div className="flex items-center space-x-1 bg-slate-100/90 p-1 rounded-xl">
            <button
              type="button"
              onClick={() => setSelectedTerm('ALL')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap transition ${
                selectedTerm === 'ALL'
                  ? 'bg-white text-sky-900 shadow-2xs border border-sky-100'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              Tot el curs ({activities.filter(a => !a.isDeleted && a.evaluationType !== 'ATTENDANCE').length})
            </button>
            <button
              type="button"
              onClick={() => setSelectedTerm('T1')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap transition ${
                selectedTerm === 'T1'
                  ? 'bg-white text-sky-900 shadow-2xs border border-sky-100'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              1r trim.
            </button>
            <button
              type="button"
              onClick={() => setSelectedTerm('T2')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap transition ${
                selectedTerm === 'T2'
                  ? 'bg-white text-sky-900 shadow-2xs border border-sky-100'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              2n trim.
            </button>
            <button
              type="button"
              onClick={() => setSelectedTerm('T3')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap transition ${
                selectedTerm === 'T3'
                  ? 'bg-white text-sky-900 shadow-2xs border border-sky-100'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              3r trim.
            </button>
          </div>

          {/* Subject Filter Dropdown */}
          <div className="flex items-center">
            <AreaFilter group={group} value={selectedSubjects} onChange={setSelectedSubjects} onManage={onManageSubjects} />
          </div>

          {/* Quick Student Search */}
          <div className="relative flex items-center">
            <Search size={13} className="text-slate-500 absolute left-2.5 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              id="student-search-input"
              placeholder="Cercar alumne"
              aria-label="Cercar alumne (Alt+F)"
              title="Cercar alumne (drecera: Alt+F)"
              className="text-xs pl-7 pr-6 py-1.5 bg-slate-100/90 hover:bg-slate-200/60 focus:bg-white text-slate-800 rounded-xl border border-slate-200 focus:border-sky-500 focus:ring-2 focus:ring-sky-500/40 outline-none w-36 sm:w-40 transition shadow-2xs font-medium placeholder:text-slate-500"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-2 text-slate-500 hover:text-slate-600 cursor-pointer"
                title="Netejar cerca"
              >
                <X size={12} />
              </button>
            )}
          </div>

          {/* Només l'alumnat NESE (si n'hi ha) */}
          {(neseCount > 0 || onlyNese) && (
            <button
              type="button"
              aria-pressed={onlyNese}
              onClick={() => setOnlyNese(v => !v)}
              data-testid="nese-filter"
              title="Mostrar només l'alumnat amb suport educatiu (NESE, ACS, PI)"
              className={`text-xs font-semibold px-2.5 py-1.5 rounded-xl border transition ${onlyNese ? 'bg-violet-600 text-white border-violet-600' : 'bg-white text-violet-800 border-violet-200 hover:bg-violet-50'}`}
            >
              Només NESE ({neseCount})
            </button>
          )}
        </div>

        {/* Dreta: vista (desplegable) i plegar. Equips i Butlletins ja són a la barra lateral. */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleExportGrid}
            className={`${(viewMode === 'GRID' || viewMode === 'SUBJECTS') ? 'hidden sm:flex' : 'hidden'} items-center gap-1.5 px-3 py-2 text-xs font-bold text-slate-700 bg-white hover:bg-slate-50 rounded-xl border border-slate-200 transition shrink-0 cursor-pointer`}
            title="Exportar la graella que es veu (trimestre i àrees triats) a un fitxer per a Excel, LibreOffice o Google Fulls"
            aria-label="Exportar a Excel"
            data-testid="export-grid"
          >
            <FileSpreadsheet className="w-4 h-4 text-sky-700" />
            <span className="hidden 2xl:inline">Exportar</span>
          </button>
          <button
            type="button"
            onClick={openTransfer}
            // (si hi ha res a canviar al GestIB, també des de les altres vistes on es posen notes)
            className={`${viewMode === 'GRID' || viewMode === 'SUBJECTS' || (gestibChanges.length > 0 && (viewMode === 'CARDS' || viewMode === 'ACTIVITY')) ? 'flex' : 'hidden'} items-center gap-1.5 px-3 py-2 text-xs font-bold text-slate-700 bg-white hover:bg-slate-50 rounded-xl border ${gestibChanges.length > 0 ? 'border-amber-400' : 'border-slate-200'} transition shrink-0 cursor-pointer`}
            title={gestibChanges.length > 0
              ? `${gestibChanges.length === 1 ? '1 nota que ja havies passat' : `${gestibChanges.length} notes que ja havies passat`} al GestIB ${gestibChanges.length === 1 ? 'ha' : 'han'} canviat: obre-ho per veure què hi has de canviar`
              : 'Passar les notes de cada àrea al GestIB, alumne per alumne i en el seu ordre, amb una marca de «fet»'}
            data-testid="open-gestib-transfer"
          >
            <Upload className="w-4 h-4 text-sky-700" />
            <span className="sr-only xl:not-sr-only xl:whitespace-nowrap">Passar al GestIB</span>{' '}
            {gestibChanges.length > 0 && <>
              <span className="min-w-5 px-1 rounded-full border border-amber-400 bg-amber-100 text-amber-900 text-center tabular-nums" data-testid="gestib-changes">{gestibChanges.length}</span>
              <span className="sr-only"> per canviar</span>
            </>}
          </button>
          <ViewModeMenu value={viewMode} onChange={handleSetViewMode} />

          {onToggleTop && (
            <button
              type="button"
              onClick={onToggleTop}
              className="p-2 text-slate-500 hover:text-slate-800 hover:bg-slate-100 rounded-xl border border-slate-200 transition shrink-0"
              title="Plegar la capçalera i els filtres per veure més graella"
              aria-label="Plegar la capçalera i els filtres"
              aria-expanded={true}
            >
              <ChevronDown className="w-4 h-4 rotate-180" />
            </button>
          )}
        </div>
      </div>

      {/* Amb categories, una activitat sense categoria no compta: es diu */}
      {uncategorizedShown > 0 && viewMode === 'GRID' && (
        <div className="flex flex-wrap items-center gap-2 px-3 py-2 rounded-xl border border-amber-200 bg-amber-50 text-[12px] text-amber-900" data-testid="uncategorized-warning">
          <span>
            {uncategorizedShown === 1 ? '1 activitat' : `${uncategorizedShown} activitats`} d'aquesta vista no {uncategorizedShown === 1 ? 'té' : 'tenen'} categoria
            i no {uncategorizedShown === 1 ? 'compta' : 'compten'} a la nota de la seva àrea.
          </span>
          {onManageSubjects && (
            <button type="button" onClick={onManageSubjects} className="font-bold underline cursor-pointer">
              Assignar-les a «Ajustos de la classe»
            </button>
          )}
        </div>
      )}

      {/* La vista. Si una falla, la resta de Mestral (i les altres vistes) continuen anant bé */}
      <ErrorBoundary area="aquesta vista" resetKey={`${viewMode}|${selectedTerm}|${selectedSubjects.join()}`}>
      {viewMode === 'SEATING' ? (
        <SeatingChart
          group={group}
          students={students}
          activities={filteredActivities}
          resolveGradeValue={resolveGradeValue}
          onSaveGrade={handleSaveGrade}
          onOpenRubric={(student, activity) => cellActions.openRubric(student, activity)}
          savingKeys={savingKeys}
          calculateStudentFinalScore={calculateStudentFinalScore}
          onChangeSeating={handleChangeSeating}
        />
      ) : viewMode === 'SUBJECTS' ? (
        <SubjectSummaryView
          group={group}
          students={filteredStudents}
          activities={termActivities}
          scorer={scorer}
          termLabel={selectedTerm === 'ALL' ? 'tot el curs' : { T1: '1r trimestre', T2: '2n trimestre', T3: '3r trimestre' }[selectedTerm]}
          onOpenTransfer={openTransfer}
          onExplain={(studentId, area) => explainFinal(studentId, [area])}
          gestibChanges={gestibChanges}
          term={selectedTerm}
          allStudents={students}
          currentUserEmail={userEmail}
        />
      ) : viewMode === 'OBSERVATIONS' ? (
        <ObservationsView students={students} userEmail={userEmail} />
      ) : viewMode === 'ATTENDANCE' ? (
        <AttendanceView students={students} activities={activities} group={group} resolveGradeValue={resolveGradeValue} userEmail={userEmail} />
      ) : viewMode === 'PLANNER' ? (
        <PlannerView group={group} userEmail={userEmail} at={memory.planner} onMove={planner => onMemoryChange({ planner })} />
      ) : viewMode === 'ACTIVITY' ? (
        <ActivityRollView
          group={group}
          students={filteredStudents}
          activities={filteredActivities}
          activityCode={id => activityCodeMap.get(id) || ''}
          resolveGradeValue={resolveGradeValue}
          onSaveGrade={(studentId, activityId, value) => { handleSaveGrade(studentId, activityId, value); }}
          onOpenRubric={(student, activity) => cellActions.openRubric(student, activity)}
          levelsFor={a => allowedLevelsByActivity.get(a.id) ?? groupLevels}
          savingKeys={savingKeys}
          noteOf={(studentId, activityId) => gradeMap.get(`${studentId}_${activityId}`)?.feedback || undefined}
          onEditNote={(student, activity) => setNoteTarget({ student, activity })}
          iconsFor={cellIcons}
          filesOf={filesOf}
          onOpenIcons={activity => setIconsActivityId(activity.id)}
        />
      ) : viewMode === 'CARDS' ? (
        <StudentCardView
          riskOf={studentId => { const r = riskByStudent.get(studentId); return r ? describeRisks(r) : null; }}
          attendanceOf={studentId => {
            const sum = attendanceSummary(studentId, activities, resolveGradeValue, selectedTerm);
            return sum.days > 0 ? describeAttendance(sum) : null;
          }}
          students={students}
          activities={filteredActivities}
          group={group}
          resolveGradeValue={resolveGradeValue}
          onSaveGrade={handleSaveGrade}
          savingKeys={savingKeys}
          calculateStudentFinalScore={calculateStudentFinalScore}
          onExplainFinal={explainFinal}
          isFinalAdjusted={studentId => { const own = adjustmentsIn(studentId); return own.length === 0 ? null : { outdated: own.some(a => a.outdated) }; }}
          canSetFinal={isOneArea}
          finalBreakdown={finalBreakdown}
          areaScores={areaScoresOf}
          evaluateStudentCalculation={evaluateStudentCalculation}
          activityCodeMap={activityCodeMap}
          getSubjectInfo={getSubjectInfo}
          noteOf={(studentId, activityId) => gradeMap.get(`${studentId}_${activityId}`)?.feedback || undefined}
          onEditNote={(student, activity) => setNoteTarget({ student, activity })}
          iconsFor={cellIcons}
          filesOf={filesOf}
          onOpenRubric={(student, activity) => {
            const grade = gradeMap.get(`${student.id}_${activity.id}`);
            setActiveRubricModal({ student, activity, currentGrade: grade });
          }}
          onOpenReport={studentId => setReportModalStudentId(studentId)}
          onSwitchToGrid={() => handleSetViewMode('GRID')}
        />
      ) : filteredActivities.length === 0 ? (
        /* Empty activities state */
        <EmptyState
          badgeText={activities.length === 0 ? "Sense activitats" : "Filtre sense activitats"}
          title={activities.length === 0 ? `La classe «${group.name}» encara no té cap activitat creada` : "No hi ha activitats amb els filtres seleccionats"}
          description={
            activities.length === 0
              ? "Afegeix la teva primera activitat d'avaluació: pots escollir qualificació numèrica, nivells LOMLOE, rúbriques o columnes calculades."
              : "Pots canviar el trimestre o matèria seleccionats a dalt, o crear una nova activitat d'avaluació."
          }
          primaryAction={{
            label: "Crear una activitat nova",
            onClick: onAddActivity,
            icon: <Plus className="w-4 h-4" />,
          }}
          secondaryAction={
            selectedTerm !== 'ALL' || selectedSubjects.length > 0
              ? {
                  label: "Restablir els filtres",
                  onClick: () => {
                    setSelectedTerm('ALL');
                    setSelectedSubjects([]);
                  },
                }
              : undefined
          }
        />
      ) : filteredStudents.length === 0 ? (
        /* No student matching search query */
        <EmptyState
          icon={<Search className="w-8 h-8" />}
          badgeText="Sense coincidències"
          title="No s'ha trobat cap alumne"
          description={searchQuery ? `Cap alumne${onlyNese ? ' NESE' : ''} de la classe coincideix amb la cerca «${searchQuery}». Comprova que el nom estigui ben escrit.` : 'Cap alumne de la classe té marcat suport educatiu (NESE, ACS o PI).'}
          primaryAction={{
            label: searchQuery ? "Netejar cerca" : "Mostrar tota la classe",
            onClick: () => { setSearchQuery(''); setOnlyNese(false); },
            icon: <X className="w-4 h-4" />,
          }}
        />
      ) : (
        /* Spreadsheet Matrix */
        <div className="bg-white rounded-2xl shadow-xs border border-slate-200/80 overflow-hidden flex flex-col transition-all">
        <div
          ref={parentRef}
          className={`overflow-x-auto overflow-y-auto relative scrollbar-thin ${foldedMaxHeight ? '' : 'max-h-[calc(100vh-250px)]'}`}
          style={foldedMaxHeight ? { maxHeight: foldedMaxHeight } : undefined}
        >
          <style ref={hoverStyleRef} />
          <style ref={activeStyleRef} />
          <table role="table" aria-label="Graella de notes" className="grade-grid w-full border-collapse text-xs" onMouseLeave={() => setHoveredCol(null)}>
            {/* Table Header */}
            {/* La capçalera sencera és la que queda fixa a dalt. Abans ho era la fila
                (<tr>), però un element «sticky» no pot sortir del seu pare, i el <thead>
                només fa l'alçada de la fila: en baixar, la capçalera se n'anava amb tot.
                display:block, com el <tbody>, perquè funcioni igual a Safari (iPad). */}
            <thead role="rowgroup" className="sticky top-0 z-30" style={{ display: 'block', width: 'fit-content', minWidth: '100%' }}>
              <tr role="row" className="bg-slate-50/90 backdrop-blur-md text-slate-700 border-b border-slate-200 grid" style={{ gridTemplateColumns }}>
                {/* Sticky Student Header */}
                <th role="columnheader" className="p-3 text-left font-bold sticky left-0 z-40 bg-slate-50 border-r border-slate-200 ">
                  <div className="flex items-center justify-between text-slate-600">
                    <span className="uppercase tracking-wider text-xs font-bold">Alumnat ({students.length})</span>
                  </div>
                </th>

                {/* Activity Columns Header */}
                {filteredActivities.map(activity => {
                  const code = activityCodeMap.get(activity.id) || 'A';
                  const isCalculated = activity.evaluationType === 'CALCULATED';
                  const isColActive = activeColActivityId === activity.id;
                  const colColor = columnColor(activity.color);

                  return (
                    <th role="columnheader"
                      key={activity.id}
                      onClick={() => setActionActivity(activity)}
                      tabIndex={0}
                      onKeyDown={e => {
                        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setActionActivity(activity); }
                      }}
                      aria-label={`${activity.title}: obre les opcions de l'activitat`}
                      draggable={filteredActivities.length > 1}
                      onDragStart={e => {
                        setDragColId(activity.id);
                        e.dataTransfer.effectAllowed = 'move';
                        e.dataTransfer.setData('text/plain', activity.id); // Firefox no arrossega sense dades
                      }}
                      onDragOver={e => {
                        if (!dragColId) return;
                        e.preventDefault();
                        e.dataTransfer.dropEffect = 'move';
                        const rect = e.currentTarget.getBoundingClientRect();
                        const after = e.clientX > rect.left + rect.width / 2;
                        if (dropTarget?.id !== activity.id || dropTarget.after !== after) setDropTarget({ id: activity.id, after });
                      }}
                      onDrop={e => { e.preventDefault(); handleColumnDrop(); setDragColId(null); setDropTarget(null); }}
                      onDragEnd={() => { setDragColId(null); setDropTarget(null); }}
                      style={
                        dropTarget?.id === activity.id && dragColId && dragColId !== activity.id
                          ? { boxShadow: `inset ${dropTarget.after ? '-4px' : '4px'} 0 0 #0284c7` }
                          : undefined
                      }
                      className={`p-2.5 text-center font-semibold border-r border-slate-200 cursor-pointer transition-colors group relative focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-sky-600 ${dragColId === activity.id ? 'opacity-40' : ''} ${
                        isColActive && colColor
                          ? `${colColor.header} brightness-95` // manté el color de la columna
                          : isColActive
                          ? 'bg-sky-100/70 text-sky-950 border-sky-300'
                          : colColor
                          ? `${colColor.header} ${colColor.headerHover}`
                          : isCalculated
                          ? 'bg-cyan-50/70 hover:bg-cyan-100/80'
                          : 'bg-slate-50 hover:bg-sky-50'
                      }`}
                      data-col={activity.id}
                      onMouseEnter={() => setHoveredCol(activity.id)}
                      onMouseLeave={() => setHoveredCol(null)}
                      title={
                        isCalculated
                          ? `${activity.title}\nNota combinada: ${activity.config?.calculatedConfig?.formula || 'Sense fórmula'} (fes clic per editar; arrossega per moure-la)`
                          : `${activity.title}\nFes clic per editar l'activitat. Arrossega-la per canviar-la de lloc.`
                      }
                    >
                      <div className="flex flex-col items-center space-y-1">
                        {/* Token Reference Code Badge [A1] and Type Tag */}
                        <div className="flex items-center space-x-1">
                          {getEvaluationTypeIcon(activity.evaluationType)}
                          <span className={`px-1.5 py-0.5 rounded tabular-nums font-bold text-xs ${
                            isCalculated ? 'bg-cyan-200 text-cyan-950 border border-cyan-300' : 'bg-sky-100 text-sky-800 border border-sky-200'
                          }`}>
                            {code}
                          </span>
                          {isCalculated && (
                            <span className="px-1 py-0.5 bg-cyan-100 text-cyan-900 border border-cyan-200 rounded font-semibold text-xs" title="Nota combinada (calculada amb una fórmula)">
                              fx
                            </span>
                          )}
                          {activity.locked && (
                            <span className="text-slate-600" title="Columna bloquejada: les notes no es poden canviar" aria-label="Columna bloquejada" role="img" data-testid="locked-badge">
                              <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="4" y="11" width="16" height="10" rx="2" /><path d="M8 11V7a4 4 0 0 1 8 0v4" /></svg>
                            </span>
                          )}
                          <span className="text-xs text-slate-600 font-medium ml-1 truncate">
                            {activityAreas(activity).map(code => getSubjectInfo(code as any).shortLabel).join(' + ')}
                          </span>
                        </div>

                        {/* Títol en dues línies (abans es tallava a «Control Fracci…»); el complet, en passar-hi el ratolí */}
                        <span className="font-semibold text-slate-900 text-xs leading-snug line-clamp-2 break-words max-w-full" title={activity.title}>
                          {activity.shortTitle?.trim() || activity.title}
                        </span>

                        <div className="flex items-center gap-1 text-xs text-slate-600 whitespace-nowrap tabular-nums">
                          <span className="px-1.5 py-0.5 bg-slate-200/80 rounded font-semibold text-slate-700 leading-none">
                            {activity.term} · x{formatNota(activity.weight ?? 1, 2)}
                          </span>
                          <span title={formatDateCa(activity.date)}>{formatDateCa(activity.date, true)}</span>
                        </div>
                        {describePartial(activity, studentIdList) && (
                          <button
                            type="button"
                            data-testid="partial-badge"
                            onClick={e => { e.stopPropagation(); setAssignActivityId(activity.id); }}
                            className="px-1.5 py-0.5 rounded bg-violet-100 text-violet-900 border border-violet-300 text-xs font-semibold leading-none hover:bg-violet-200"
                            title="Només la fan alguns alumnes. Tocar per canviar-ho"
                          >
                            {describePartial(activity, studentIdList)}
                          </button>
                        )}
                        {isCalculated && activity.isAreaGrade && (
                          <span
                            data-testid="area-grade-badge"
                            className="px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-900 border border-emerald-300 text-xs font-semibold leading-none"
                            title="Aquesta fórmula és la nota de l'àrea: substitueix la mitjana a «Per àrea», al butlletí i a la nota final"
                          >
                            Nota de l'àrea
                          </span>
                        )}
                      </div>
                    </th>
                  );
                })}

                {/* Una columna per àrea quan se'n filtren dues o més */}
                {areaColumns.map((area, i) => (
                  <th role="columnheader"
                    key={`area-h-${area}`}
                    className="p-2 text-center border-l border-sky-200 bg-sky-50 text-navy-900 sm:sticky z-40"
                    style={{ right: areaColumnRight(i) }}
                    title={`Nota de ${getSubjectInfo(area as any).label}: les seves activitats, amb el pes que hi tenen`}
                  >
                    <div className="flex flex-col items-center space-y-0.5">
                      <span className="uppercase tracking-wider text-xs font-bold text-navy-900 truncate max-w-full">
                        {getSubjectInfo(area as any).shortLabel}
                      </span>
                      <span className="text-xs font-semibold text-sky-700">nota àrea</span>
                    </div>
                  </th>
                ))}

                {/* CALCULATED FINAL GRADE COLUMN HEADER (Item 3) */}
                <th role="columnheader"
                  className={`p-2.5 text-center border-l-2 ${avgColor.border} ${avgColor.header} sm:sticky right-[50px] z-40`}
                  title={
                    selectedSubjects.length === 0
                      ? "Mitjana de TOTES les àrees del filtre. La nota per àrea (la que va al GestIB) és a la vista «Per àrea»."
                      : selectedSubjects.length === 1
                      ? `Mitjana ponderada de ${getSubjectInfo(selectedSubject as any).label}`
                      : `Mitjana de les notes de ${selectedSubjects.map(a => getSubjectInfo(a as any).label).join(' i ')} (cada àrea compta igual)`
                  }
                >
                  <div className="flex flex-col items-center space-y-0.5">
                    <span className="uppercase tracking-wider text-xs font-bold text-navy-900">
                      {selectedSubjects.length === 0 ? 'Mitjana global' : selectedSubjects.length === 1 ? 'Nota final' : 'Mitjana àrees'}
                    </span>
                    <span className="text-xs font-semibold text-sky-800 bg-sky-200/70 px-1.5 py-0.5 rounded-full truncate max-w-full">
                      {selectedSubjects.length === 1
                        ? getSubjectInfo(selectedSubject as any).shortLabel
                        : selectedSubjects.length >= 2
                        ? selectedSubjects.map(a => getSubjectInfo(a as any).shortLabel).join(' + ')
                        : selectedTerm === 'ALL' ? 'totes les àrees' : `${selectedTerm} · totes les àrees`}
                    </span>
                  </div>
                </th>

                {/* Add Activity Action Button */}
                <th role="columnheader" className="p-2 text-center bg-slate-50 sm:sticky right-0 z-40">
                  <button
                    type="button"
                    onClick={onAddActivity}
                    className="p-2 text-sky-700 hover:text-sky-900 hover:bg-sky-50 hover:border-sky-300 rounded-xl transition inline-flex items-center justify-center shadow-2xs bg-white border border-slate-200 cursor-pointer"
                    title="Afegir activitat d'avaluació"
                  >
                    <Plus className="w-4 h-4" />
                  </button>
                </th>
              </tr>
            </thead>

            {/* Table Body */}
            <tbody role="rowgroup" className="divide-y divide-slate-100" style={{ height: `${rowVirtualizer.getTotalSize()}px`, position: "relative", display: "block", width: "fit-content", minWidth: "100%" }}>
              {rowVirtualizer.getVirtualItems().map((virtualRow) => {
                const sIdx = virtualRow.index;
                const student = filteredStudents[sIdx];
                if (!student) return null;
                // Només la fila que s'edita: la del ratolí es ressalta amb CSS (.grade-row:hover)
                const isRowHovered = activeRowStudentId === student.id;
                const finalGrade = calculateStudentFinalScore(student.id);
                const finalAdjusted = adjustmentsIn(student.id);
                const explanation = finalExplanation(student.id, finalAdjusted);

                return (
                  <tr role="row"
                    key={student.id}
                    style={{ position: "absolute", top: 0, left: 0, width: "100%", height: `${rowHeight}px`, transform: `translateY(${virtualRow.start}px)`, gridTemplateColumns }}
                    data-row={student.id}
                    className={`grade-row grid ${isRowHovered ? 'bg-sky-50/40' : ''}`}
                  >
                    {/* Sticky Student Name & Avatar Cell (Item 3) */}
                    <td role="rowheader"
                      onClick={() => setInspectedStudent(student)}
                      className={`px-2 py-1 sticky left-0 z-20 border-r border-slate-200 font-medium cursor-pointer transition-colors ${
                        isRowHovered ? 'bg-sky-50/90 text-sky-950 shadow-xs' : 'bg-white text-slate-800 hover:bg-slate-50'
                      }`}
                      title="Obrir la fitxa de l'alumne"
                    >
                      <div className="flex items-center justify-between gap-1 h-full">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="text-xs text-slate-500 w-5 shrink-0 text-right tabular-nums select-none">{sIdx + 1}</span>
                          <span className="hidden sm:block shrink-0"><StudentAvatar student={student} size="md" /></span>
                          {/* Nom sencer en dues línies (abans «Alcover Pon…»); el codi GestIB, en passar-hi el ratolí */}
                          <div className="min-w-0">
                            <div
                              className={`font-semibold text-sm text-slate-900 leading-tight ${isNese(student) ? 'line-clamp-1' : 'line-clamp-2'} break-words group-hover:text-sky-800 transition`}
                              title={student.gestibId ? `${nameOf(student)} · ${student.gestibId}` : nameOf(student)}
                            >
                              {nameOf(student)}
                            </div>
                            {/* Sota el nom: al costat l'escanyava («Ber n…») */}
                            <SupportBadge student={student} areaLabel={code => getSubjectInfo(code as SubjectType).label} className="mt-0.5" />
                          </div>
                          {riskByStudent.has(student.id) && (
                            <span
                              className="shrink-0 text-amber-600"
                              title={`Necessita atenció: ${describeRisks(riskByStudent.get(student.id)!)}`}
                              aria-label={`Necessita atenció: ${describeRisks(riskByStudent.get(student.id)!)}`}
                              role="img"
                              data-testid="risk-flag"
                            >
                              <AlertTriangle className="w-4 h-4" aria-hidden="true" />
                            </span>
                          )}
                        </div>

                        {/* Fitxa i butlletí (al mòbil i la tauleta, tocar el nom ja obre la fitxa) */}
                        <div className="hidden lg:flex items-center shrink-0" onClick={e => e.stopPropagation()}>
                          <button
                            type="button"
                            onClick={() => setInspectedStudent(student)}
                            className="p-1.5 text-slate-500 hover:text-sky-700 hover:bg-sky-50 rounded-lg transition"
                            title="Fitxa i observacions de l'alumne"
                            aria-label={`Fitxa de ${nameOf(student)}`}
                          >
                            <User className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setReportModalStudentId(student.id)}
                            className="p-1.5 text-slate-500 hover:text-sky-700 hover:bg-sky-50 rounded-lg transition"
                            title="Butlletí d'aquest alumne"
                            aria-label={`Butlletí de ${nameOf(student)}`}
                          >
                            <FileText className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    </td>

                    {/* Grade Data Cells (memoritzades: vegeu GradeCell.tsx) */}
                    {filteredActivities.map(activity => {
                      const isCalculated = activity.evaluationType === 'CALCULATED';
                      const calc = isCalculated ? scorer.evaluateCalculated(student.id, activity) : null;
                      return (
                        <GradeCell
                          key={activity.id}
                          student={student}
                          studentName={nameOf(student)}
                          activity={activity}
                          value={resolveGradeValue(student.id, activity.id)}
                          feedback={gradeMap.get(`${student.id}_${activity.id}`)?.feedback}
                          icons={isCalculated ? undefined : cellIcons(student.id, activity.id).join(',') || undefined}
                          files={isCalculated ? 0 : filesOf(student.id, activity.id)}
                          calcScore={calc ? calc.score : undefined}
                          calcTitle={calc ? [
                            calc.breakdown || (calc.error ? `Error: ${calc.error}` : `Fórmula: ${activity.config?.calculatedConfig?.formula || '-'}`),
                            calc.missing?.length ? `Falta la nota de ${calc.missing.join(', ')}: ${calc.score !== null ? 'el resultat no la té en compte' : 'no es pot calcular'}.` : '',
                          ].filter(Boolean).join('\n') : undefined}
                          calcMissing={calc?.missing?.join(', ')}
                          isSaving={savingKeys.has(`${student.id}_${activity.id}`)}
                          isEditing={editingCell?.studentId === student.id && editingCell?.activityId === activity.id}
                          colorClass={columnColor(activity.color)?.cell}
                          allowedLevels={allowedLevelsByActivity.get(activity.id) ?? groupLevels}
                          calcLevels={calcLevels}
                          actions={cellActions}
                          notAssigned={!appliesTo(activity, student.id)}
                          locked={!!activity.locked}
                        />
                      );
                    })}

                    {areaColumns.map((area, i) => {
                      const areaGrade = scorer.areaScore(student.id, filteredActivities, area);
                      const own = finalAdjusted.find(a => a.area === area);
                      return (
                        <td role="cell"
                          key={`area-c-${area}`}
                          className={`p-1.5 border-l border-sky-100 text-center tabular-nums transition-colors sm:sticky z-20 ${isRowHovered ? 'bg-sky-50' : 'bg-white'}`}
                          style={{ right: areaColumnRight(i) }}
                        >
                          <button
                            type="button"
                            onClick={() => explainFinal(student.id, [area])}
                            className="w-full flex items-center justify-center gap-1 py-1 rounded-lg hover:bg-sky-100/70 cursor-pointer focus-visible:outline-2 focus-visible:outline-sky-600"
                            title={[own && adjustedInWords([own]), 'Fes clic per veure d\'on surt la nota o ajustar-la.'].filter(Boolean).join('\n\n')}
                          >
                            <span className="sr-only">{nameOf(student)}, {getSubjectInfo(area as SubjectType).shortLabel}: </span>
                            {own && <AdjustedMark outdated={own.outdated} />}
                            {areaGrade ? (
                              <>
                                <span className={`font-bold text-sm tabular-nums ${!isPass(areaGrade.score) ? 'text-rose-700' : 'text-slate-800'}`}>
                                  {formatNota(areaGrade.score, 2)}
                                </span>
                                {areaGrade.levelCode && (
                                  <span className={`px-1 rounded text-[10px] font-bold border ${areaGrade.color}`}>{areaGrade.levelCode}</span>
                                )}
                              </>
                            ) : (
                              <span className="text-slate-500 text-xs">-</span>
                            )}
                          </button>
                        </td>
                      );
                    })}

                    {/* CALCULATED FINAL GRADE VALUE CELL (Item 3 & Item 4) */}
                    <td role="cell" className={`p-1.5 border-l-2 ${avgColor.border} text-center tabular-nums transition-colors sm:sticky right-[50px] z-20 ${
                      isRowHovered ? avgColor.solidCellHover : avgColor.solidCell
                    }`}>
                      {finalGrade || isOneArea ? (
                        <button
                          type="button"
                          onClick={() => explainFinal(student.id)}
                          className="relative w-full flex items-center justify-center gap-1.5 py-1 px-1.5 bg-white/95 hover:bg-sky-50 rounded-lg shadow-2xs border border-sky-200/70 cursor-pointer focus-visible:outline-2 focus-visible:outline-sky-600"
                          title={[explanation, 'Fes clic per veure d\'on surt la nota o ajustar-la.'].filter(Boolean).join('\n\n')}
                          data-testid={explanation ? 'final-breakdown' : undefined}
                        >
                          <span className="sr-only">{nameOf(student)}, nota final: </span>
                          {finalAdjusted.length > 0 && <AdjustedMark outdated={finalAdjusted.some(a => a.outdated)} />}
                          {finalGrade ? (
                            <span className="font-bold text-sm text-navy-900 tabular-nums">{formatNota(finalGrade.score, 2)}</span>
                          ) : (
                            <span className="text-slate-500 text-xs">-</span>
                          )}
                          {finalGrade?.levelCode && (
                            <span className={`px-1.5 py-0.5 rounded text-xs font-bold border ${finalGrade.color}`}>
                              {finalGrade.levelCode}
                            </span>
                          )}
                          <span className="sr-only">. D'on surt la nota?</span>
                        </button>
                      ) : (
                        <span className="text-slate-500 text-xs tabular-nums">-</span>
                      )}
                    </td>

                    <td role="cell" className="p-1 bg-white sm:sticky right-0 z-20"></td>
                  </tr>
                );
              })}
            </tbody>

            {/* Table Footer: Column Averages (Sticky Bottom) */}
            <tfoot role="rowgroup" className="sticky bottom-0 z-30">
              <tr role="row" className="bg-slate-50/95 backdrop-blur-md border-t-2 border-slate-200 text-slate-700 font-bold grid shadow-xs" style={{ gridTemplateColumns }}>
                <td role="cell" className="p-2.5 sticky left-0 z-40 bg-slate-50 border-r border-slate-200 text-right pr-4 uppercase tracking-wider text-xs">
                  Mitjana de classe
                </td>
                {filteredActivities.map(activity => {
                  const avg = computeColumnAverage(activity);
                  return (
                    <td role="cell" key={activity.id} className="p-2 border-r border-slate-200 text-center tabular-nums text-xs">
                      {avg !== null ? (
                        <button
                          type="button"
                          onClick={() => setStatsActivityId(activity.id)}
                          data-testid="column-average"
                          title="Estadístiques de l'activitat (distribució, mediana, aprovats)"
                          className="px-2 py-0.5 rounded bg-slate-200/70 hover:bg-sky-100 hover:text-sky-900 text-slate-800 font-bold tabular-nums"
                        >
                          {avg}
                        </button>
                      ) : (
                        <span className="text-slate-500">-</span>
                      )}
                      {iconCounts.has(activity.id) && (() => {
                        const counts = iconCounts.get(activity.id)!;
                        const text = counts.map(c => `${iconInfo(c.code, iconSet).label}: ${c.count}`).join(' · ');
                        return (
                          <button
                            type="button"
                            onClick={() => setIconsActivityId(activity.id)}
                            title={text}
                            aria-label={`Icones de ${activity.title}. ${text}`}
                            data-testid="column-icon-counts"
                            className="mt-1 w-full flex items-center justify-center gap-1.5 rounded hover:bg-sky-100"
                          >
                            {counts.slice(0, 3).map(c => (
                              <span key={c.code} className="inline-flex items-center gap-0.5 text-[11px] font-bold text-slate-800"><GradeIcon code={c.code} size={15} />{c.count}</span>
                            ))}
                            {counts.length > 3 && <span className="text-[11px]">…</span>}
                          </button>
                        );
                      })()}
                    </td>
                  );
                })}
                {areaColumns.map((area, i) => {
                  const values = students
                    .map(s => scorer.areaScore(s.id, filteredActivities, area))
                    .filter((v): v is NonNullable<typeof v> => v !== null)
                    .map(v => v.score);
                  return (
                    <td role="cell"
                      key={`area-f-${area}`}
                      className="p-2 bg-sky-50 border-l border-sky-200 text-center text-xs font-bold text-navy-900 tabular-nums sm:sticky z-30"
                      style={{ right: areaColumnRight(i) }}
                    >
                      {values.length > 0 ? formatNota(values.reduce((a, b) => a + b, 0) / values.length, 2) : '-'}
                    </td>
                  );
                })}
                <td role="cell" className={`p-2 ${avgColor.solidCellHover} border-l-2 ${avgColor.border} text-center text-xs font-bold text-navy-900 tabular-nums sm:sticky right-[50px] z-30`}>
                  {(() => {
                    let totalFinalSum = 0;
                    let count = 0;
                    students.forEach(s => {
                      const res = calculateStudentFinalScore(s.id);
                      if (res) {
                        totalFinalSum += res.score;
                        count++;
                      }
                    });
                    return count > 0 ? formatNota(totalFinalSum / count, 2) : '-';
                  })()}
                </td>
                <td role="cell" className="p-2 bg-slate-50 sm:sticky right-0 z-30"></td>
              </tr>
            </tfoot>
          </table>
        </div>
      </div>
      )}
      </ErrorBoundary>

        {statsActivity && (
          <ColumnStatsModal
            activity={statsActivity}
            code={activityCodeMap.get(statsActivity.id) ?? ''}
            students={studentsFor(statsActivity, students)}
            nameOf={nameOf}
            scoreOf={id => scorer.normalizedScore(id, statsActivity)}
            markOf={id => (statsActivity.evaluationType === 'CALCULATED' ? null : gradeMark(resolveGradeValue(id, statsActivity.id)) as 'NP' | 'EXEMPT' | null)}
            levelOf={statsActivity.evaluationType === 'QUALITATIVE' ? (id => {
              const v = resolveGradeValue(id, statsActivity.id);
              return v?.type === 'QUALITATIVE' && !gradeMark(v) ? String(v.level) : null;
            }) : undefined}
            levels={statsActivity.evaluationType === 'QUALITATIVE' ? (allowedLevelsByActivity.get(statsActivity.id) ?? groupLevels) : undefined}
            onClose={() => setStatsActivityId(null)}
          />
        )}

        {assignActivity && (
          <ActivityStudentsModal
            activity={assignActivity}
            students={students}
            nameOf={nameOf}
            failingOptions={failingOptionsFor(assignActivity)}
            onClose={() => setAssignActivityId(null)}
            onSave={async selected => {
              const studentIds = normalizeStudentIds(selected, students.map(s => s.id));
              try {
                await changeActivity(assignActivity.id, ({ studentIds: _was, ...latest }) => (studentIds ? { ...latest, studentIds } : latest));
                toast({
                  variant: 'success',
                  title: studentIds ? `${assignActivity.title}: només ${studentIds.length === 1 ? '1 alumne' : `${studentIds.length} alumnes`}` : `${assignActivity.title}: tota la classe`,
                  key: 'activity-students',
                });
              } catch (err: any) {
                toastError('No s\'ha pogut desar qui fa l\'activitat', err?.message);
              }
            }}
          />
        )}

        {noteTarget && (
          <GradeNoteDialog
            studentName={nameOf(noteTarget.student)}
            activityTitle={noteTarget.activity.title}
            initial={gradeMap.get(`${noteTarget.student.id}_${noteTarget.activity.id}`)?.feedback ?? ''}
            initialIcons={cellIcons(noteTarget.student.id, noteTarget.activity.id)}
            attachments={attachmentsFor(noteTarget.student.id, noteTarget.activity.id)}
            onClose={() => setNoteTarget(null)}
            onSave={async (text, icons) => {
              const { student, activity } = noteTarget;
              const before = cellIcons(student.id, activity.id);
              await handleSaveNote(student.id, activity.id, text);
              await setIcons(student.id, activity.id, Object.fromEntries([
                ...icons.filter(c => !before.includes(c)).map(c => [c, true]),
                ...before.filter(c => !icons.includes(c)).map(c => [c, false]),
              ]));
            }}
          />
        )}

        {iconsActivity && (
          <ColumnIconsModal
            activity={iconsActivity}
            students={studentsFor(iconsActivity, students)}
            nameOf={nameOf}
            has={(studentId, code) => cellIcons(studentId, iconsActivity.id).includes(code)}
            counts={iconCounts.get(iconsActivity.id) ?? []}
            totalOf={(studentId, code) => iconTotals.get(`${studentId}_${code}`) ?? 0}
            onToggle={(studentId, code, on) => { void setIcons(studentId, iconsActivity.id, { [code]: on }); }}
            onCustomize={async () => setIconEditorGroups((await nativeDb.getAll<Group>('groups')).filter(g => !g.isDeleted && g.id !== group.id))}
            onClose={() => setIconsActivityId(null)}
          />
        )}

        {iconEditorGroups && (
          <GradeIconsEditor group={group} otherGroups={iconEditorGroups} userEmail={userEmail} onClose={() => setIconEditorGroups(null)} />
        )}

        {/* Rubric Evaluation Modal */}
        {activeRubricModal && (
          <RubricModal
            isOpen={true}
            onClose={() => setActiveRubricModal(null)}
            studentName={nameOf(activeRubricModal.student)}
            activityTitle={activeRubricModal.activity.title}
            criteria={activeRubricModal.activity.config?.rubricConfig?.criteria || []}
            currentGrade={
              activeRubricModal.currentGrade?.value?.type === 'RUBRIC'
                ? activeRubricModal.currentGrade.value
                : null
            }
            currentFeedback={activeRubricModal.currentGrade?.feedback}
            attachments={attachmentsFor(activeRubricModal.student.id, activeRubricModal.activity.id)}
            currentMark={gradeMark(activeRubricModal.currentGrade?.value)}
            onSave={(newVal, feedback) => {
              handleSaveGrade(
                activeRubricModal.student.id,
                activeRubricModal.activity.id,
                newVal,
                false,
                feedback
              );
            }}
          />
        )}

        {/* Accions d'activitat (avaluació massiva / editar) */}
        <ActivityActionsModal
          isOpen={!!actionActivity}
          onClose={() => setActionActivity(null)}
          activity={actionActivity}
          group={group}
          onOpenEdit={(act) => { setActionActivity(null); setEditingActivity(act); }}
          onBulkGrade={handleBulkGrade}
          studentCount={actionActivity ? studentsFor(actionActivity, students).length : students.length}
          gradedCount={actionActivity ? countGraded(studentsFor(actionActivity, students).map(st => st.id), id => resolveGradeValue(id, actionActivity.id)) : 0}
          onAssignStudents={act => setAssignActivityId(act.id)}
          onShowStats={act => setStatsActivityId(act.id)}
          onToggleLocked={act => { toggleLocked(act); }}
          onOpenIcons={act => setIconsActivityId(act.id)}
          partialLabel={actionActivity ? describePartial(actionActivity, students.map(s => s.id)) : null}
          columnIndex={actionActivity ? filteredActivities.findIndex(a => a.id === actionActivity.id) : -1}
          columnCount={filteredActivities.length}
          onMoveColumn={delta => actionActivity && moveColumnBy(actionActivity.id, delta)}
          onCopyToClasses={onCopyActivity ? act => onCopyActivity(act.id) : undefined}
          hasManualOrder={hasManualOrder(activities)}
          onResetOrder={() => { setActionActivity(null); resetColumnOrder(); }}
        />

        {/* Edit Activity & Subject Modal */}
        {editingActivity && (
          <EditActivityModal
            key={editingActivity.id}
            onClose={() => setEditingActivity(null)}
            activity={editingActivity}
            group={group}
            existingActivities={activities}
            grades={grades}
            students={students}
            userEmail={userEmail}
          />
        )}

        {/* Student Report Cards (PDF) Modal */}
        {reportModalStudentId !== undefined && (
          <StudentReportModal
            isOpen={true}
            onClose={() => setReportModalStudentId(undefined)}
            group={group}
            students={students}
            activities={activities}
            grades={grades}
            initialStudentId={reportModalStudentId}
            initialTerm={selectedTerm !== 'ALL' ? selectedTerm : undefined}
          />
        )}

        {transferStart && (
          <GestibTransferModal group={group} students={students} transfer={transfer} start={transferStart} userEmail={userEmail}
            onAdjust={(studentId, term, area) => setExplaining({ studentId, term, areas: [area] })} onClose={() => setTransferStart(null)} />
        )}

        {isRiskListOpen && (
          <RiskListModal
            students={students.filter(st => riskByStudent.has(st.id))}
            risksOf={id => riskByStudent.get(id) ?? []}
            rules={riskRules}
            nameOf={nameOf}
            scopeLabel={selectedTerm === 'ALL' ? 'Tot el curs' : ({ T1: '1r trimestre', T2: '2n trimestre', T3: '3r trimestre' } as Record<string, string>)[selectedTerm]}
            onOpenStudent={st => { setIsRiskListOpen(false); setInspectedStudent(st); }}
            onClose={() => setIsRiskListOpen(false)}
          />
        )}

        {explaining && (() => {
          const st = students.find(x => x.id === explaining.studentId);
          if (!st) return null;
          return (
            <FinalScoreExplanationModal
              studentId={st.id}
              studentName={nameOf(st)}
              group={group}
              term={explaining.term}
              scores={termScores(explaining.term)}
              areas={explaining.areas}
              areaLabel={area => getSubjectInfo(area as SubjectType).label}
              userEmail={userEmail}
              onAdjust={(term, area, next) => adjustGrade(st.id, term, area, next)}
              onClose={() => setExplaining(null)}
            />
          );
        })()}

        {/* Student Inspector Drawer */}
        <StudentInspectorDrawer
          isOpen={!!inspectedStudent}
          onClose={() => setInspectedStudent(null)}
          // La còpia desada a l'estat es queda antiga quan la fitxa desa alguna cosa
          // (observacions, entrevistes): es passa sempre la versió viva de la llista.
          student={inspectedStudent ? students.find(s => s.id === inspectedStudent.id) ?? inspectedStudent : null}
          group={group}
          activities={activities}
          grades={grades}
          getStudentScore={calculateStudentFinalScore}
          getNormalizedScore={getNormalizedScore}
          scorer={scorer}
          term={selectedTerm}
          risks={inspectedStudent ? riskByStudent.get(inspectedStudent.id) : undefined}
          userEmail={userEmail}
          onOpenReport={(studentId) => setReportModalStudentId(studentId)}
        />
    </div>
    </GradeIconSet.Provider>
  );
};
