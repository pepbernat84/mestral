import { useVirtualizer } from "@tanstack/react-virtual";

/**
 * src/components/grading/GradingGrid.tsx
 * Master Spreadsheet with Subject Filtering, Term Filtering, Competencial Weighting, Printable Report Cards, and Custom Calculated Columns
 */

import React, { useState, useMemo, useEffect } from 'react';
import { Plus, Hash, Tag, Award, FileText, Edit, Users, Calculator, Search, X, FileSpreadsheet } from '../icons/Icons';
import { Student, Activity, Grade, GradeValue, EvaluationType, SubjectType, Group, getGroupSubjects, getGroupQualitativeLevels } from '../../types/models';
import { NumericCell } from './cells/NumericCell';
import { QualitativeCell } from './cells/QualitativeCell';
import { RubricModal } from './cells/RubricModal';
import { EditActivityModal } from '../modals/EditActivityModal';
import { ActivityActionsModal } from '../modals/ActivityActionsModal';
import { StudentAvatar } from '../common/StudentAvatar';
import { StudentReportModal } from '../reports/StudentReportModal';
import { EmptyState } from '../common/EmptyState';
import { saveGrade } from '../../db/operations';
import { evaluateFormula } from '../../services/calculations/formula-evaluator';
import { resolveActivityCodes } from '../../services/calculations/activity-codes';
import { normalizeGradeScore, scoreToQualitativeLevel } from '../../services/calculations/grade-normalization';
import { StudentCardView } from './mobile/StudentCardView';
import { SeatingChart } from '../seating/SeatingChart';
import { ObservationsView } from '../observations/ObservationsView';
import { AttendanceView } from '../attendance/AttendanceView';
import { SeatingChartConfig } from '../../types/models';
import { nativeDb } from '../../db/native-db';
import { ClassKpiBar } from './analytics/ClassKpiBar';
import { StudentInspectorDrawer } from './inspector/StudentInspectorDrawer';
import { useToast } from '../common/Toast';

interface GradingGridProps {
  group: Group;
  students: Student[];
  activities: Activity[];
  grades: Grade[];
  onAddActivity: () => void;
  userEmail?: string;
  onOpenCooperativeGroups?: () => void;
  onOpenGestibImport?: () => void;
  externalViewMode?: 'GRID' | 'CARDS' | 'SEATING' | 'OBSERVATIONS' | 'ATTENDANCE';
  onViewModeChange?: (mode: 'GRID' | 'CARDS' | 'SEATING' | 'OBSERVATIONS' | 'ATTENDANCE') => void;
}

export const GradingGrid: React.FC<GradingGridProps> = ({
  group,
  students,
  activities,
  grades,
  onAddActivity,
  userEmail,
  onOpenCooperativeGroups,
  onOpenGestibImport,
  externalViewMode,
  onViewModeChange,
}) => {
  const { success: toastSuccess, error: toastError } = useToast();
  const [selectedTerm, setSelectedTerm] = useState<'ALL' | 'T1' | 'T2' | 'T3'>('ALL');
  const [selectedSubject, setSelectedSubject] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [inspectedStudent, setInspectedStudent] = useState<Student | null>(null);
  const [hoveredRowId, setHoveredRowId] = useState<string | null>(null);
  const [hoveredColId, setHoveredColId] = useState<string | null>(null);
  const [editingActivity, setEditingActivity] = useState<Activity | null>(null);
  const [actionActivity, setActionActivity] = useState<Activity | null>(null);
  const [reportModalStudentId, setReportModalStudentId] = useState<string | null | undefined>(undefined);
  const [viewMode, setViewMode] = useState<'GRID' | 'CARDS' | 'SEATING' | 'OBSERVATIONS' | 'ATTENDANCE'>(externalViewMode || 'GRID');

  // Sync external view mode
  useEffect(() => {
    if (externalViewMode && externalViewMode !== viewMode) {
      setViewMode(externalViewMode);
    }
  }, [externalViewMode]);

  const handleSetViewMode = (mode: 'GRID' | 'CARDS' | 'SEATING' | 'OBSERVATIONS' | 'ATTENDANCE') => {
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
    if (a.evaluationType === 'ATTENDANCE') return false; // Hide from main grid
    if (selectedTerm !== 'ALL' && a.term !== selectedTerm) return false;
    if (selectedSubject !== 'ALL' && a.subject !== selectedSubject) return false;
    return true;
  });

  // Mapa estable act.id -> 'A1', 'A2'... (mai posicional: vegeu activity-codes.ts)
  const activityCodeMap = useMemo(() => resolveActivityCodes(activities), [activities]);

  const gridTemplateColumns = `240px repeat(${filteredActivities.length}, 140px) 130px 50px`;

  const [activeRubricModal, setActiveRubricModal] = useState<{
    student: Student;
    activity: Activity;
    currentGrade: Grade | undefined;
  } | null>(null);
  const [savingKeys, setSavingKeys] = useState<Set<string>>(new Set());
  const [optimisticGrades, setOptimisticGrades] = useState<Map<string, GradeValue | null>>(new Map());

  // Filter students by search query (name or GestIB ID)
  const filteredStudents = useMemo(() => {
    if (!searchQuery.trim()) return students;
    const q = searchQuery.toLowerCase().trim();
    return students.filter(s =>
      s.fullName.toLowerCase().includes(q) ||
      (s.gestibId && s.gestibId.toLowerCase().includes(q))
    );
  }, [students, searchQuery]);

  const parentRef = React.useRef<HTMLDivElement>(null);
  const rowVirtualizer = useVirtualizer({
    count: filteredStudents.length,
    getScrollElement: () => parentRef.current,
    estimateSize: () => 56, // estimated row height in px
    overscan: 5,
  });

  // Track active cell for seamless Excel-like keyboard navigation (Enter, Arrows, Tab)
  const [editingCell, setEditingCell] = useState<{
    studentIndex: number;
    activityId: string;
  } | null>(null);

  const handleCellNavigate = (
    currentStudentIdx: number,
    currentActivityId: string,
    direction: 'up' | 'down' | 'left' | 'right'
  ) => {
    if (direction === 'down') {
      const nextIdx = currentStudentIdx + 1;
      if (nextIdx < filteredStudents.length) {
        rowVirtualizer.scrollToIndex(nextIdx, { align: 'auto' });
        setEditingCell({ studentIndex: nextIdx, activityId: currentActivityId });
      } else {
        setEditingCell(null);
      }
    } else if (direction === 'up') {
      const prevIdx = currentStudentIdx - 1;
      if (prevIdx >= 0) {
        rowVirtualizer.scrollToIndex(prevIdx, { align: 'auto' });
        setEditingCell({ studentIndex: prevIdx, activityId: currentActivityId });
      } else {
        setEditingCell(null);
      }
    } else if (direction === 'right') {
      const actIdx = filteredActivities.findIndex(a => a.id === currentActivityId);
      if (actIdx >= 0 && actIdx < filteredActivities.length - 1) {
        const nextAct = filteredActivities[actIdx + 1];
        setEditingCell({ studentIndex: currentStudentIdx, activityId: nextAct.id });
      }
    } else if (direction === 'left') {
      const actIdx = filteredActivities.findIndex(a => a.id === currentActivityId);
      if (actIdx > 0) {
        const prevAct = filteredActivities[actIdx - 1];
        setEditingCell({ studentIndex: currentStudentIdx, activityId: prevAct.id });
      }
    }
  };

  // Global Keyboard Shortcuts
  useEffect(() => {
    const handleGlobalKeyDown = (e: KeyboardEvent) => {
      // Only trigger if not typing inside an input/textarea
      const activeTag = document.activeElement?.tagName.toLowerCase();
      const isInput = activeTag === 'input' || activeTag === 'textarea' || activeTag === 'select';
      
      // We allow Alt+N and Alt+F to override if they are specifically Alt shortcuts
      if (e.altKey && !e.ctrlKey && !e.metaKey) {
        if (e.key.toLowerCase() === 'n') { e.preventDefault(); onAddActivity(); } else if (e.key.toLowerCase() === 'f') {
          e.preventDefault();
          document.getElementById('student-search-input')?.focus();
        } else if (e.key.toLowerCase() === 'm') {
          e.preventDefault();
          handleSetViewMode(
            viewMode === 'GRID' ? 'CARDS' : 
            viewMode === 'CARDS' ? 'SEATING' : 
            viewMode === 'SEATING' ? 'OBSERVATIONS' : 
            viewMode === 'OBSERVATIONS' ? 'ATTENDANCE' : 'GRID'
          );
        }
      }
    };

    window.addEventListener('keydown', handleGlobalKeyDown);
    return () => window.removeEventListener('keydown', handleGlobalKeyDown);
  }, [onAddActivity, viewMode]);

  const activeRowStudentId = editingCell !== null ? filteredStudents[editingCell.studentIndex]?.id : null;
  const activeColActivityId = editingCell !== null ? editingCell.activityId : null;

  const resolveGradeValue = (studentId: string, activityId: string): GradeValue | null | undefined => {
    const key = `${studentId}_${activityId}`;
    if (optimisticGrades.has(key)) {
      return optimisticGrades.get(key);
    }
    return gradeMap.get(key)?.value;
  };

  const handleUpdateGroupSeating = async (seating: SeatingChartConfig) => {
    try {
      await nativeDb.put('groups', {
        ...group,
        seatingChart: seating,
        updatedAt: new Date().toISOString(),
      });
    } catch (err) {
      console.error('Error saving seating chart to group:', err);
    }
  };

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

  const handleSaveGrade = async (
    studentId: string,
    activityId: string,
    value: GradeValue | null,
    isUndo = false
  ) => {
    const key = `${studentId}_${activityId}`;
    const previousValue = resolveGradeValue(studentId, activityId);

    if (previousValue === value) return; // No change needed

    setSavingKeys(prev => new Set(prev).add(key));
    setOptimisticGrades(prev => new Map(prev).set(key, value));
    try {
      await saveGrade(studentId, activityId, group.id, value, undefined, userEmail);
      
      if (!isUndo) {
        toastSuccess(
          'Nota desada',
          value === null ? 'S\'ha esborrat la nota.' : `S'ha posat un ${value}.`,
          {
            label: 'Desfer',
            onClick: () => handleSaveGrade(studentId, activityId, previousValue, true)
          }
        );
      }
    } catch (err: any) {
      console.error('Error saving grade:', err);
      setOptimisticGrades(prev => {
        const next = new Map(prev);
        next.delete(key);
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

  const handleBulkGrade = (activityId: string, value: GradeValue, overrideExisting: boolean) => {
    // We execute save grade for each student that matches the conditions
    // nativeDb supports concurrent writes efficiently since each is an individual put
    students.forEach(s => {
      const existing = resolveGradeValue(s.id, activityId);
      if (overrideExisting || existing === null || existing === undefined) {
        handleSaveGrade(s.id, activityId, value);
      }
    });
  };

  const getSubjectInfo = (subCode?: SubjectType) => {
    return getGroupSubjects(group).find(s => s.code === subCode) || {
      code: 'ALTRES',
      label: 'Altres',
      shortLabel: 'Altres',
      icon: '📁',
      color: 'bg-slate-100 text-slate-700',
    };
  };

  const getEvaluationTypeIcon = (type: EvaluationType) => {
    switch (type) {
      case 'NUMERIC':
        return <Hash className="w-3.5 h-3.5 text-blue-600" />;
      case 'QUALITATIVE':
        return <Tag className="w-3.5 h-3.5 text-emerald-600" />;
      case 'RUBRIC':
        return <Award className="w-3.5 h-3.5 text-purple-600" />;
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

  /**
   * Evaluates a CALCULATED activity dynamically on the fly for a given student.
   */
  const evaluateStudentCalculation = (studentId: string, activity: Activity): {
    score: number | null;
    breakdown?: string;
    error?: string;
  } => {
    if (activity.evaluationType !== 'CALCULATED') return { score: null };
    const formula = activity.config?.calculatedConfig?.formula;
    if (!formula || !formula.trim()) return { score: null, error: 'Fórmula no definida' };

    // Build variable score lookup table from all activities
    const vars: Record<string, number | null> = {};
    activities.forEach(act => {
      if (act.id !== activity.id && !act.isDeleted) {
        const code = activityCodeMap.get(act.id);
        if (code) {
          const gVal = resolveGradeValue(studentId, act.id);
          vars[code] = getNormalizedScore(gVal, act);
        }
      }
    });

    const decimals = activity.config?.calculatedConfig?.decimalPlaces ?? 2;
    const result = evaluateFormula(formula, vars, decimals);
    return {
      score: result.value,
      breakdown: result.breakdown,
      error: result.error,
    };
  };

  /**
   * Calculates the weighted final score for a student across filtered activities
   */
  const calculateStudentFinalScore = (studentId: string): { score: number; levelCode: string; levelLabel: string; color: string } | null => {
    let totalWeight = 0;
    let weightedSum = 0;
    let gradedCount = 0;

    filteredActivities.forEach(act => {
      let normScore: number | null = null;
      if (act.evaluationType === 'CALCULATED') {
        normScore = evaluateStudentCalculation(studentId, act).score;
      } else {
        const gVal = resolveGradeValue(studentId, act.id);
        normScore = getNormalizedScore(gVal, act);
      }

      const w = (act.weight !== undefined && act.weight !== null) ? act.weight : 1;

      if (normScore !== null) {
        weightedSum += normScore * w;
        totalWeight += w;
        gradedCount++;
      }
    });

    if (gradedCount === 0 || totalWeight === 0) return null;

    const finalScore = weightedSum / totalWeight;
    const groupLevels = getGroupQualitativeLevels(group);
    const lvl = scoreToQualitativeLevel(finalScore, groupLevels);

    return {
      score: finalScore,
      levelCode: lvl.code,
      levelLabel: lvl.label,
      color: lvl.color || 'bg-emerald-100 text-emerald-800 border-emerald-300'
    };
  };

  const computeColumnAverage = (activity: Activity) => {
    let sum = 0;
    let count = 0;
    students.forEach(s => {
      let score: number | null = null;
      if (activity.evaluationType === 'CALCULATED') {
        score = evaluateStudentCalculation(s.id, activity).score;
      } else {
        const gVal = resolveGradeValue(s.id, activity.id);
        score = getNormalizedScore(gVal, activity);
      }
      if (score !== null) {
        sum += score;
        count++;
      }
    });
    if (count === 0) return null;
    return (sum / count).toFixed(1);
  };

  if (students.length === 0) {
    return (
      <EmptyState
        icon={<Users className="w-8 h-8" />}
        badgeText="Grup sense alumnat"
        title={`El grup «${group.name}» encara no té cap alumne`}
        description="Pots importar directament l'alumnat a partir d'un fitxer CSV o llista de GestIB, o afegir-los manualment per començar a avaluar."
        primaryAction={
          onOpenGestibImport
            ? {
                label: "Importar Alumnat des de GestIB",
                onClick: onOpenGestibImport,
                icon: <FileSpreadsheet className="w-4 h-4" />,
              }
            : undefined
        }
      />
    );
  }

  return (
    <div className="space-y-3">
      {/* Executive Class Analytics KPI Bar */}
      <ClassKpiBar
        students={students}
        filteredActivities={filteredActivities}
        getStudentScore={calculateStudentFinalScore}
        getActivityAverage={act => {
          const avg = computeColumnAverage(act);
          return avg !== null ? parseFloat(avg) : null;
        }}
      />

      {/* Term & Subject Filters Bar with Student Search */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 bg-white p-2.5 rounded-2xl border border-slate-200/80 shadow-2xs">
        {/* Left: Term Tabs, Subject Selector and Student Search */}
        <div className="flex flex-wrap items-center gap-2">
          {/* Term Tabs */}
          <div className="flex items-center space-x-1 bg-slate-100/90 p-1 rounded-xl">
            <button
              type="button"
              onClick={() => setSelectedTerm('ALL')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition ${
                selectedTerm === 'ALL'
                  ? 'bg-white text-sky-900 shadow-2xs border border-sky-100'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              Tots els Trimestres ({activities.length})
            </button>
            <button
              type="button"
              onClick={() => setSelectedTerm('T1')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition ${
                selectedTerm === 'T1'
                  ? 'bg-white text-sky-900 shadow-2xs border border-sky-100'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              1r Trimestre (T1)
            </button>
            <button
              type="button"
              onClick={() => setSelectedTerm('T2')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition ${
                selectedTerm === 'T2'
                  ? 'bg-white text-sky-900 shadow-2xs border border-sky-100'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              2n Trimestre (T2)
            </button>
            <button
              type="button"
              onClick={() => setSelectedTerm('T3')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition ${
                selectedTerm === 'T3'
                  ? 'bg-white text-sky-900 shadow-2xs border border-sky-100'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              3r Trimestre (T3)
            </button>
          </div>

          {/* Subject Filter Dropdown */}
          <div className="flex items-center space-x-1.5">
            <span className="text-[11px] font-bold text-slate-500 pl-1">Matèria:</span>
            <select
              value={selectedSubject}
              onChange={e => setSelectedSubject(e.target.value)}
              className="text-xs font-bold bg-slate-100 hover:bg-slate-200/70 text-slate-800 rounded-xl px-3 py-1.5 border border-slate-200 outline-none cursor-pointer shadow-2xs"
            >
              <option value="ALL">🌟 Totes les Àrees</option>
              {getGroupSubjects(group).map(s => (
                <option key={s.code} value={s.code}>
                  {s.icon} {s.label}
                </option>
              ))}
            </select>
          </div>

          {/* Quick Student Search */}
          <div className="relative flex items-center">
            <Search size={13} className="text-slate-400 absolute left-2.5 pointer-events-none" />
            <input
              id="student-search-input"
              type="text"
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              placeholder="Cercar alumne/a... (Alt+F)"
              className="text-xs pl-7 pr-6 py-1.5 bg-slate-100/90 hover:bg-slate-200/60 focus:bg-white text-slate-800 rounded-xl border border-slate-200 focus:border-sky-500 focus:ring-1 focus:ring-sky-500/20 outline-none w-36 sm:w-44 transition shadow-2xs font-medium placeholder:text-slate-400"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-2 text-slate-400 hover:text-slate-600 cursor-pointer"
                title="Netejar cerca"
              >
                <X size={12} />
              </button>
            )}
          </div>
        </div>

        {/* View Mode Toggle: Graella vs Fitxa d'Alumne vs Plànol */}
        <div className="flex items-center bg-slate-100 p-1 rounded-xl border border-slate-200 shadow-2xs">
          <button
            type="button"
            onClick={() => handleSetViewMode('GRID')}
            className={`flex items-center space-x-1.5 px-2.5 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer touch-manipulation ${
              viewMode === 'GRID'
                ? 'bg-white text-sky-950 shadow-2xs border border-sky-200/80'
                : 'text-slate-500 hover:text-slate-800'
            }`}
            title="Vista de Graella d'Excel (Alt+M)"
          >
            <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="2">
              <rect x="3" y="3" width="18" height="18" rx="2" ry="2"></rect>
              <line x1="3" y1="9" x2="21" y2="9"></line>
              <line x1="3" y1="15" x2="21" y2="15"></line>
              <line x1="9" y1="3" x2="9" y2="21"></line>
              <line x1="15" y1="3" x2="15" y2="21"></line>
            </svg>
            <span className="hidden md:inline">Graella</span>
          </button>
          <button
            type="button"
            onClick={() => handleSetViewMode('CARDS')}
            className={`flex items-center space-x-1.5 px-2.5 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer touch-manipulation ${
              viewMode === 'CARDS'
                ? 'bg-white text-sky-950 shadow-2xs border border-sky-200/80'
                : 'text-slate-500 hover:text-slate-800'
            }`}
            title="Vista de Fitxa d'Alumne (Alt+M)"
          >
            <Users className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Fitxa Alumne</span>
            <span className="sm:hidden">Fitxa</span>
          </button>
          <button
            type="button"
            onClick={() => handleSetViewMode('SEATING')}
            className={`flex items-center space-x-1.5 px-2.5 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer touch-manipulation ${
              viewMode === 'SEATING'
                ? 'bg-white text-sky-950 shadow-2xs border border-sky-200/80'
                : 'text-slate-500 hover:text-slate-800'
            }`}
            title="Vista de Plànol de l'Aula (Alt+M)"
          >
            <span>🪑</span>
            <span className="hidden sm:inline">Plànol Aula</span>
            <span className="sm:hidden">Plànol</span>
          </button>
          <button
            type="button"
            onClick={() => handleSetViewMode('OBSERVATIONS')}
            className={`flex items-center space-x-1.5 px-2.5 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer touch-manipulation ${
              viewMode === 'OBSERVATIONS'
                ? 'bg-white text-sky-950 shadow-2xs border border-sky-200/80'
                : 'text-slate-500 hover:text-slate-800'
            }`}
            title="Diari d'Aula i Observacions (Alt+M)"
          >
            <FileText className="w-3.5 h-3.5 text-amber-500" />
            <span className="hidden sm:inline">Diari d'Aula</span>
            <span className="sm:hidden">Diari</span>
          </button>
          <button
            type="button"
            onClick={() => handleSetViewMode('ATTENDANCE')}
            className={`flex items-center space-x-1.5 px-2.5 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer touch-manipulation ${
              viewMode === 'ATTENDANCE'
                ? 'bg-white text-sky-950 shadow-2xs border border-sky-200/80'
                : 'text-slate-500 hover:text-slate-800'
            }`}
            title="Control d'Assistència (Alt+M)"
          >
            <span>📅</span>
            <span className="hidden sm:inline">Assistència</span>
            <span className="sm:hidden">Llista</span>
          </button>
        </div>

        {/* Right: Actions (Report cards button and Weight summary) */}
        <div className="flex items-center space-x-3">
          <div className="text-[11px] text-slate-500 font-medium hidden sm:block">
            Pes actiu: <strong>{filteredActivities.reduce((acc, a) => acc + (a.weight || 1), 0)}x</strong>
          </div>

          {onOpenCooperativeGroups && (
            <button
              type="button"
              data-testid="open-coop-groups-btn"
              onClick={onOpenCooperativeGroups}
              className="flex items-center space-x-1.5 px-3.5 py-1.5 bg-sky-50 hover:bg-sky-100 text-sky-950 border border-sky-200/80 rounded-xl text-xs font-bold shadow-2xs transition cursor-pointer touch-manipulation"
              title="Generador de Grups de Treball Cooperatiu, rols i avaluació d'equip"
            >
              <Users className="w-3.5 h-3.5 text-sky-600" />
              <span className="hidden sm:inline">Equips Cooperatius</span>
              <span className="sm:hidden">Equips</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setReportModalStudentId('ALL')}
            className="flex items-center space-x-1.5 px-3.5 py-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-900 border border-emerald-200/80 rounded-xl text-xs font-bold shadow-2xs transition"
            title="Generar butlletins i informes d'avaluació en PDF per a les famílies"
          >
            <FileText className="w-3.5 h-3.5 text-emerald-700" />
            <span>📄 Butlletins Famílies (PDF)</span>
          </button>
        </div>
      </div>

      {/* View Mode Switching */}
      {viewMode === 'SEATING' ? (
        <SeatingChart
          group={group}
          students={students}
          activities={filteredActivities}
          resolveGradeValue={resolveGradeValue}
          onSaveGrade={handleSaveGrade}
          savingKeys={savingKeys}
          calculateStudentFinalScore={calculateStudentFinalScore}
          onUpdateGroupSeating={handleUpdateGroupSeating}
        />
      ) : viewMode === 'CARDS' ? (
        <StudentCardView
          students={students}
          activities={filteredActivities}
          group={group}
          resolveGradeValue={resolveGradeValue}
          onSaveGrade={handleSaveGrade}
          savingKeys={savingKeys}
          calculateStudentFinalScore={calculateStudentFinalScore}
          evaluateStudentCalculation={evaluateStudentCalculation}
          activityCodeMap={activityCodeMap}
          getSubjectInfo={getSubjectInfo}
          onOpenRubric={(student, activity) => {
            const grade = gradeMap.get(`${student.id}_${activity.id}`);
            setActiveRubricModal({ student, activity, currentGrade: grade });
          }}
          onOpenReport={studentId => setReportModalStudentId(studentId)}
          onSwitchToGrid={() => setViewMode('GRID')}
        />
      ) : viewMode === 'OBSERVATIONS' ? (
        <ObservationsView students={students} />
      ) : viewMode === 'ATTENDANCE' ? (
        <AttendanceView students={students} activities={activities} group={group} resolveGradeValue={resolveGradeValue} />
      ) : filteredActivities.length === 0 ? (
        /* Empty activities state */
        <EmptyState
          badgeText={activities.length === 0 ? "Sense activitats" : "Filtre sense activitats"}
          title={activities.length === 0 ? `El grup «${group.name}» encara no té cap activitat creada` : "No hi ha activitats amb els filtres seleccionats"}
          description={
            activities.length === 0
              ? "Afegeix la teva primera activitat d'avaluació: pots escollir qualificació numèrica, nivells LOMLOE, rúbriques o columnes calculades."
              : "Pots canviar el trimestre o matèria seleccionats a dalt, o crear una nova activitat d'avaluació."
          }
          primaryAction={{
            label: "Crear Activitat Nova",
            onClick: onAddActivity,
            icon: <Plus className="w-4 h-4" />,
          }}
          secondaryAction={
            selectedTerm !== 'ALL' || selectedSubject !== 'ALL'
              ? {
                  label: "Restablir Filtres",
                  onClick: () => {
                    setSelectedTerm('ALL');
                    setSelectedSubject('ALL');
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
          description={`Cap alumne del grup coincideix amb la cerca «${searchQuery}». Comprova que el nom estigui ben escrit.`}
          primaryAction={{
            label: "Netejar cerca",
            onClick: () => setSearchQuery(''),
            icon: <X className="w-4 h-4" />,
          }}
        />
      ) : (
        /* Spreadsheet Matrix */
        <div className="bg-white rounded-2xl shadow-xs border border-slate-200/80 overflow-hidden flex flex-col transition-all">
        <div ref={parentRef} className="overflow-x-auto overflow-y-auto max-h-[calc(100vh-250px)] relative scrollbar-thin overscroll-contain">
          <table role="table" className="w-full border-collapse text-xs">
            {/* Table Header */}
            <thead role="rowgroup">
              <tr role="row" className="bg-slate-50/90 backdrop-blur-md text-slate-700 sticky top-0 z-30 border-b border-slate-200 grid" style={{ gridTemplateColumns }}>
                {/* Sticky Student Header */}
                <th role="columnheader" className="p-3 text-left font-bold sticky left-0 z-40 bg-slate-50 border-r border-slate-200 ">
                  <div className="flex items-center justify-between text-slate-600">
                    <span className="uppercase tracking-wider text-[11px] font-bold">Alumnat ({students.length})</span>
                  </div>
                </th>

                {/* Activity Columns Header */}
                {filteredActivities.map(activity => {
                  const sub = getSubjectInfo(activity.subject);
                  const code = activityCodeMap.get(activity.id) || 'A';
                  const isCalculated = activity.evaluationType === 'CALCULATED';
                  const isColActive = hoveredColId === activity.id || activeColActivityId === activity.id;

                  return (
                    <th
                      key={activity.id}
                      role="columnheader"
                      onClick={() => setActionActivity(activity)}
                      className={`p-2.5 text-center font-semibold border-r border-slate-200 cursor-pointer transition-colors group relative ${
                        isCalculated
                          ? 'bg-cyan-50/70 hover:bg-cyan-100/80'
                          : isColActive
                          ? 'bg-indigo-100/70 text-indigo-950 border-indigo-300'
                          : 'bg-slate-50 hover:bg-sky-50'
                      }`}
                      onMouseEnter={() => setHoveredColId(activity.id)}
                      onMouseLeave={() => setHoveredColId(null)}
                      title={
                        isCalculated
                          ? `Columna calculada: ${activity.config?.calculatedConfig?.formula || 'Sense fórmula'} (Fes clic per veure opcions)`
                          : "Fes clic per editar l'activitat o fer una avaluació massiva"
                      }
                    >
                      <div className="flex flex-col items-center space-y-1">
                        {/* Token Reference Code Badge [A1] and Type Tag */}
                        <div className="flex items-center space-x-1">
                          {getEvaluationTypeIcon(activity.evaluationType)}
                          <span className={`px-1.5 py-0.2 rounded font-mono font-bold text-[10px] ${
                            isCalculated ? 'bg-cyan-200 text-cyan-950 border border-cyan-300' : 'bg-sky-100 text-sky-800 border border-sky-200'
                          }`}>
                            {code}
                          </span>
                          {isCalculated && (
                            <span className="px-1 py-0.2 bg-cyan-600 text-white rounded font-mono font-bold text-[9px]">
                              fx
                            </span>
                          )}
                          <span className="text-[10px] text-slate-500 font-bold ml-1">
                            {sub.icon} {sub.shortLabel}
                          </span>
                        </div>

                        <div className="flex items-center space-x-1 max-w-full">
                          <span className="font-bold text-slate-900 truncate" title={activity.title}>
                            {activity.title}
                          </span>
                          <Edit className="w-3 h-3 text-slate-400 group-hover:text-sky-600 transition shrink-0" />
                        </div>

                        <div className="flex items-center space-x-1 text-[10px] text-slate-600 font-medium">
                          <span className="px-1.5 py-0.2 bg-slate-200/80 rounded font-bold text-slate-600">
                            {activity.term} · x{activity.weight || 1}
                          </span>
                          <span className="truncate">{activity.date}</span>
                        </div>
                      </div>
                    </th>
                  );
                })}

                {/* CALCULATED FINAL GRADE COLUMN HEADER (Item 3) */}
                <th role="columnheader" className="p-2.5 text-center border-r-2 border-emerald-300 bg-emerald-100/80 text-emerald-950 shadow-inner">
                  <div className="flex flex-col items-center space-y-0.5">
                    <span className="uppercase tracking-wider text-[11px] font-black text-emerald-900">
                      Nota Final
                    </span>
                    <span className="text-[10px] font-semibold text-emerald-700 bg-emerald-200/60 px-1.5 py-0.2 rounded-full">
                      {selectedSubject !== 'ALL' ? getSubjectInfo(selectedSubject as any).shortLabel : selectedTerm === 'ALL' ? 'Global' : selectedTerm}
                    </span>
                  </div>
                </th>

                {/* Add Activity Action Button */}
                <th role="columnheader" className="p-2 text-center bg-slate-50">
                  <button
                    type="button"
                    onClick={onAddActivity}
                    aria-label="Afegir activitat d'avaluació"
                    className="p-2 text-sky-700 hover:text-sky-900 hover:bg-sky-50 hover:border-sky-300 rounded-xl transition inline-flex items-center justify-center shadow-2xs bg-white border border-slate-200 cursor-pointer focus-visible:ring-2 focus-visible:ring-sky-500"
                    title="Afegir activitat d'avaluació (Alt+N)"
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
                const isRowHovered = hoveredRowId === student.id || activeRowStudentId === student.id;
                const finalGrade = calculateStudentFinalScore(student.id);

                return (
                  <tr
                    key={student.id}
                    role="row"
                    style={{ position: "absolute", top: 0, left: 0, width: "100%", transform: `translateY(${virtualRow.start}px)`, gridTemplateColumns }}
                    className={`grid transition-colors ${isRowHovered ? 'bg-indigo-50/40' : 'hover:bg-slate-50/30'}`}
                    onMouseEnter={() => setHoveredRowId(student.id)}
                    onMouseLeave={() => setHoveredRowId(null)}
                  >
                    {/* Sticky Student Name & Avatar Cell (Item 3) */}
                    <td
                      role="cell"
                      onClick={() => setInspectedStudent(student)}
                      className={`p-2.5 sticky left-0 z-20 border-r border-slate-200 font-medium cursor-pointer transition-colors ${
                        isRowHovered ? 'bg-indigo-50/90 text-indigo-950 shadow-xs' : 'bg-white text-slate-800 hover:bg-slate-50'
                      }`}
                      title="Fes clic per obrir l'Inspector d'Alumne"
                    >
                      <div className="flex items-center justify-between">
                        <div className="flex items-center space-x-2.5 truncate">
                          <span className="text-[10px] text-slate-400 w-4 font-mono select-none font-semibold">{sIdx + 1}.</span>
                          <StudentAvatar student={student} size="md" />
                          <div className="truncate min-w-0">
                            <div className="font-extrabold text-sm text-slate-900 truncate leading-tight group-hover:text-indigo-700 transition" title={student.fullName}>
                              {student.fullName}
                            </div>
                            {student.gestibId && (
                              <div className="text-[9px] text-slate-400 font-mono mt-0.5 font-normal tracking-wide">
                                {student.gestibId}
                              </div>
                            )}
                          </div>
                        </div>

                        {/* Individual Student Actions: Inspector & Report */}
                        <div className="flex items-center space-x-1" onClick={e => e.stopPropagation()}>
                          <button
                            type="button"
                            onClick={() => setInspectedStudent(student)}
                            className="p-1 text-slate-400 hover:text-sky-700 hover:bg-sky-50 rounded-lg transition"
                            title="Obrir fitxa i observacions de l'alumne (Inspector)"
                          >
                            <Edit className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setReportModalStudentId(student.id)}
                            className="p-1 text-slate-300 hover:text-emerald-700 hover:bg-emerald-50 rounded-lg transition"
                            title="Generar butlletí individual en PDF d'aquest alumne/a"
                          >
                            <FileText className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    </td>

                    {/* Grade Data Cells */}
                    {filteredActivities.map(activity => {
                      const grade = gradeMap.get(`${student.id}_${activity.id}`);
                      const val = resolveGradeValue(student.id, activity.id);
                      const isColHovered = hoveredColId === activity.id || activeColActivityId === activity.id;
                      const isCalculated = activity.evaluationType === 'CALCULATED';
                      const isCrosshair = isColHovered && isRowHovered;
                      const isCrosshairBeam = isColHovered || isRowHovered;
                      const isCellSaving = savingKeys.has(`${student.id}_${activity.id}`);
                      const isCellEditing = editingCell?.studentIndex === sIdx && editingCell?.activityId === activity.id;

                      return (
                        <td
                          key={activity.id}
                          role="cell"
                          onMouseEnter={() => {
                            setHoveredRowId(student.id);
                            setHoveredColId(activity.id);
                          }}
                          onMouseLeave={() => {
                            setHoveredColId(null);
                          }}
                          className={`p-1 border-r border-slate-100 h-11 text-center relative transition-all duration-150 ${
                            isCellSaving
                              ? 'bg-emerald-50/80 ring-2 ring-emerald-400/70 z-10'
                              : isCrosshair
                              ? 'bg-indigo-100/80 ring-2 ring-indigo-400/50 z-10'
                              : isCrosshairBeam
                              ? 'bg-indigo-50/50'
                              : isCalculated
                              ? 'bg-cyan-50/20'
                              : ''
                          }`}
                        >
                          {activity.evaluationType === 'NUMERIC' && (
                            <NumericCell
                              studentName={student.fullName}
                              activityTitle={activity.title}
                              gradeValue={val?.type === 'NUMERIC' ? val : null}
                              maxScore={activity.config?.numericConfig?.maxScore || 10}
                              onSave={newVal => handleSaveGrade(student.id, activity.id, newVal)}
                              isSaving={isCellSaving}
                              isEditing={isCellEditing}
                              onStartEdit={() => setEditingCell({ studentIndex: sIdx, activityId: activity.id })}
                              onCloseEdit={() => {
                                if (isCellEditing) setEditingCell(null);
                              }}
                              onNavigate={direction => handleCellNavigate(sIdx, activity.id, direction)}
                            />
                          )}

                          {activity.evaluationType === 'QUALITATIVE' && (
                            <QualitativeCell
                              studentName={student.fullName}
                              activityTitle={activity.title}
                              gradeValue={val?.type === 'QUALITATIVE' ? val : null}
                              allowedLevels={activity.config?.qualitativeConfig?.allowedLevels || getGroupQualitativeLevels(group)}
                              onSave={newVal => handleSaveGrade(student.id, activity.id, newVal)}
                              isSaving={isCellSaving}
                              isFocused={isCellEditing}
                              onNavigate={direction => handleCellNavigate(sIdx, activity.id, direction)}
                            />
                          )}

                          {activity.evaluationType === 'RUBRIC' && (
                            <button
                              type="button"
                              aria-label={`Avaluar rúbrica per a ${student.fullName} a l'activitat ${activity.title}`}
                              title={`Avaluar rúbrica per a ${student.fullName}`}
                              onClick={() =>
                                setActiveRubricModal({
                                  student,
                                  activity,
                                  currentGrade: {
                                    ...(grade || { id: '', studentId: student.id, activityId: activity.id, groupId: group.id, createdAt: '', updatedAt: '' }),
                                    value: (val || null) as any,
                                  },
                                })
                              }
                              className="w-full h-full flex items-center justify-center p-1 hover:bg-purple-50 transition rounded-lg"
                            >
                              {val?.type === 'RUBRIC' ? (
                                <span className="px-2 py-0.5 rounded-md text-[11px] font-bold bg-purple-50 text-purple-800 border border-purple-200">
                                  {val.percentage}% ({val.totalScore}/{val.maxTotalScore})
                                </span>
                              ) : (
                                <span className="text-slate-300 text-xs hover:text-purple-600 font-medium">
                                  + Rúbrica
                                </span>
                              )}
                            </button>
                          )}

                          {/* CALCULATED DYNAMIC CELL */}
                          {activity.evaluationType === 'CALCULATED' && (() => {
                            const calc = evaluateStudentCalculation(student.id, activity);
                            const score = calc.score;

                            let levelBadge: { code: string; color: string } | null = null;
                            if (score !== null) {
                              const lvl = scoreToQualitativeLevel(score, getGroupQualitativeLevels(group));
                              levelBadge = { code: lvl.code, color: lvl.color || 'bg-cyan-100 text-cyan-800 border-cyan-300' };
                            }

                            return (
                              <div
                                className="w-full h-full flex items-center justify-center p-1 cursor-help"
                                title={calc.breakdown || (calc.error ? `Error: ${calc.error}` : `Fórmula: ${activity.config?.calculatedConfig?.formula || '-'}`)}
                              >
                                {score !== null ? (
                                  <div className="flex items-center space-x-1.5 px-2 py-0.5 bg-cyan-50/90 border border-cyan-200 rounded-lg text-cyan-950 font-mono shadow-2xs">
                                    <span className="font-black text-xs tabular-nums">
                                      {score.toFixed(activity.config?.calculatedConfig?.decimalPlaces ?? 2)}
                                    </span>
                                    {levelBadge && (
                                      <span className={`px-1 py-0.2 rounded text-[9px] font-bold border ${levelBadge.color}`}>
                                        {levelBadge.code}
                                      </span>
                                    )}
                                  </div>
                                ) : (
                                  <span className="text-slate-300 text-xs font-mono">-</span>
                                )}
                              </div>
                            );
                          })()}
                        </td>
                      );
                    })}

                    {/* CALCULATED FINAL GRADE VALUE CELL (Item 3 & Item 4) */}
                    <td role="cell" className={`p-1.5 border-r-2 border-emerald-200/80 text-center font-mono transition-colors ${
                      isRowHovered ? 'bg-emerald-100/60' : 'bg-emerald-50/40'
                    }`}>
                      {finalGrade ? (
                        <div className="flex items-center justify-center space-x-1.5 py-1 px-1.5 bg-white/95 rounded-lg shadow-2xs border border-emerald-200/70">
                          <span className="font-black text-sm text-emerald-950 tabular-nums">
                            {finalGrade.score.toFixed(2)}
                          </span>
                          <span className={`px-1.5 py-0.2 rounded text-[10px] font-bold border ${finalGrade.color}`}>
                            {finalGrade.levelCode}
                          </span>
                        </div>
                      ) : (
                        <span className="text-slate-300 text-xs font-mono">-</span>
                      )}
                    </td>

                    <td role="cell" className="p-1 bg-slate-50/20"></td>
                  </tr>
                );
              })}
            </tbody>

            {/* Table Footer: Column Averages (Sticky Bottom) */}
            <tfoot role="rowgroup" className="sticky bottom-0 z-30">
              <tr role="row" className="bg-slate-50/95 backdrop-blur-md border-t-2 border-slate-200 text-slate-700 font-bold grid shadow-xs" style={{ gridTemplateColumns }}>
                <td role="cell" className="p-2.5 sticky left-0 z-40 bg-slate-50 border-r border-slate-200 text-right pr-4 uppercase tracking-wider text-[10px]">
                  Mitjana de classe
                </td>
                {filteredActivities.map(activity => {
                  const avg = computeColumnAverage(activity);
                  return (
                    <td role="cell" key={activity.id} className="p-2 border-r border-slate-200 text-center font-mono text-xs">
                      {avg !== null ? (
                        <span className="px-2 py-0.5 rounded bg-slate-200/70 text-slate-800 font-bold tabular-nums">
                          {avg}
                        </span>
                      ) : (
                        <span className="text-slate-300">-</span>
                      )}
                    </td>
                  );
                })}
                <td role="cell" className="p-2 bg-emerald-100/70 border-r-2 border-emerald-300 text-center font-mono text-xs font-black text-emerald-950 tabular-nums">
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
                    return count > 0 ? (totalFinalSum / count).toFixed(2) : '-';
                  })()}
                </td>
                <td role="cell" className="p-2 bg-slate-50"></td>
              </tr>
            </tfoot>
          </table>
        </div>
      </div>
      )}

        {/* Rubric Evaluation Modal */}
        {activeRubricModal && (
          <RubricModal
            isOpen={true}
            onClose={() => setActiveRubricModal(null)}
            studentName={activeRubricModal.student.fullName}
            activityTitle={activeRubricModal.activity.title}
            criteria={activeRubricModal.activity.config?.rubricConfig?.criteria || []}
            currentGrade={
              activeRubricModal.currentGrade?.value?.type === 'RUBRIC'
                ? activeRubricModal.currentGrade.value
                : null
            }
            onSave={newVal => {
              handleSaveGrade(
                activeRubricModal.student.id,
                activeRubricModal.activity.id,
                newVal
              );
            }}
          />
        )}

        {/* Edit Activity & Subject Modal */}
        {editingActivity && (
          <EditActivityModal
            isOpen={true}
            onClose={() => setEditingActivity(null)}
            activity={editingActivity}
            group={group}
            existingActivities={activities}
            onUpdated={() => {}}
            onDeleted={() => {}}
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
            initialTerm={selectedTerm !== 'ALL' ? selectedTerm : 'T1'}
          />
        )}

        {/* Student Inspector Drawer */}
        <StudentInspectorDrawer
          isOpen={!!inspectedStudent}
          onClose={() => setInspectedStudent(null)}
          student={inspectedStudent}
          group={group}
          activities={activities}
          grades={grades}
          getStudentScore={calculateStudentFinalScore}
          getNormalizedScore={getNormalizedScore}
          onOpenReport={(studentId) => setReportModalStudentId(studentId)}
        />

        {/* Activity Actions (Bulk Grade / Edit) Modal */}
        <ActivityActionsModal
          isOpen={!!actionActivity}
          onClose={() => setActionActivity(null)}
          activity={actionActivity}
          group={group}
          onOpenEdit={(act) => setEditingActivity(act)}
          onBulkGrade={handleBulkGrade}
        />
    </div>
  );
};
