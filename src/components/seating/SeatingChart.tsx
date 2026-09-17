/**
 * src/components/seating/SeatingChart.tsx
 * Interactive Classroom Seating Chart Canvas with Custom Templates and In-Place Grading
 */

import React, { useState } from 'react';
import {
  Student,
  Activity,
  Group,
  GradeValue,
  ClassroomTemplate,
  SeatingChartConfig,
} from '../../types/models';
import { DeskCard } from './DeskCard';
import { CustomTemplateModal } from './CustomTemplateModal';
import {
  getAllClassroomTemplates,
  generatePresetDesks,
} from '../../services/seating/seating-templates';
import { StudentAvatar } from '../common/StudentAvatar';
import { Settings, Shuffle, ArrowDownAZ, Eraser } from '../icons/Icons';

interface SeatingChartProps {
  group: Group;
  students: Student[];
  activities: Activity[];
  resolveGradeValue: (studentId: string, activityId: string) => GradeValue | null | undefined;
  onSaveGrade: (studentId: string, activityId: string, val: GradeValue | null) => Promise<void>;
  savingKeys: Set<string>;
  calculateStudentFinalScore: (studentId: string) => { score: number; levelCode: string; color: string } | null;
  onUpdateGroupSeating: (seating: SeatingChartConfig) => void;
}

export const SeatingChart: React.FC<SeatingChartProps> = ({
  group,
  students,
  activities,
  resolveGradeValue,
  onSaveGrade,
  savingKeys,
  calculateStudentFinalScore,
  onUpdateGroupSeating,
}) => {
  // Initialize seating chart from group or fallback default
  const [seatingConfig, setSeatingConfig] = useState<SeatingChartConfig>(() => {
    if (group.seatingChart) {
      return group.seatingChart;
    }
    const defaultRows = 5;
    const defaultCols = 6;
    return {
      rows: defaultRows,
      cols: defaultCols,
      activeDesks: generatePresetDesks('GRID', defaultRows, defaultCols),
      assignments: {},
      templateName: 'Files Tradicionals (5x6)',
    };
  });

  const [selectedActivityId, setSelectedActivityId] = useState<string>('FINAL');
  const [isTemplateModalOpen, setIsTemplateModalOpen] = useState(false);
  const [availableTemplates, setAvailableTemplates] = useState<ClassroomTemplate[]>(getAllClassroomTemplates());

  const selectedActivity = activities.find(a => a.id === selectedActivityId);

  // Student lookups
  const studentMap = new Map<string, Student>();
  students.forEach(s => studentMap.set(s.id, s));

  // Find students that have been assigned
  const assignedStudentIds = new Set<string>(Object.values(seatingConfig.assignments));
  const unassignedStudents = students.filter(s => !assignedStudentIds.has(s.id));

  const updateAndSaveSeating = (newConfig: SeatingChartConfig) => {
    setSeatingConfig(newConfig);
    onUpdateGroupSeating(newConfig);
  };

  // 1. Assign student to desk
  const handleAssignStudent = (deskKey: string, studentId: string) => {
    const updatedAssignments = { ...seatingConfig.assignments, [deskKey]: studentId };
    updateAndSaveSeating({
      ...seatingConfig,
      assignments: updatedAssignments,
    });
  };

  // 2. Unassign desk
  const handleUnassignStudent = (deskKey: string) => {
    const updatedAssignments = { ...seatingConfig.assignments };
    delete updatedAssignments[deskKey];
    updateAndSaveSeating({
      ...seatingConfig,
      assignments: updatedAssignments,
    });
  };

  // 3. Clear all desks
  const handleClearAllDesks = () => {
    if (confirm('Vols alliberar totes les taules de l\'aula?')) {
      updateAndSaveSeating({
        ...seatingConfig,
        assignments: {},
      });
    }
  };

  // 4. Shuffle at random (Atzar)
  const handleShuffleRandom = () => {
    const shuffledStudents = [...students].sort(() => Math.random() - 0.5);
    const newAssignments: Record<string, string> = {};

    seatingConfig.activeDesks.forEach((deskKey, idx) => {
      if (idx < shuffledStudents.length) {
        newAssignments[deskKey] = shuffledStudents[idx].id;
      }
    });

    updateAndSaveSeating({
      ...seatingConfig,
      assignments: newAssignments,
    });
  };

  // 5. Fill alphabetically (Ordre alfabètic)
  const handleFillAlphabetical = () => {
    const sortedStudents = [...students].sort((a, b) => a.fullName.localeCompare(b.fullName, 'ca'));
    const newAssignments: Record<string, string> = {};

    seatingConfig.activeDesks.forEach((deskKey, idx) => {
      if (idx < sortedStudents.length) {
        newAssignments[deskKey] = sortedStudents[idx].id;
      }
    });

    updateAndSaveSeating({
      ...seatingConfig,
      assignments: newAssignments,
    });
  };

  // 6. Apply a template
  const handleApplyTemplate = (tmpl: ClassroomTemplate) => {
    setAvailableTemplates(getAllClassroomTemplates());
    // Keep assignments that are still in active desks
    const validAssignments: Record<string, string> = {};
    const newActiveSet = new Set(tmpl.activeDesks);

    Object.entries(seatingConfig.assignments).forEach(([k, sId]) => {
      if (newActiveSet.has(k)) {
        validAssignments[k] = sId;
      }
    });

    updateAndSaveSeating({
      rows: tmpl.rows,
      cols: tmpl.cols,
      activeDesks: tmpl.activeDesks,
      assignments: validAssignments,
      templateId: tmpl.id,
      templateName: tmpl.name,
    });
  };

  return (
    <div className="flex flex-col space-y-4 pb-20 font-sans text-slate-800">
      {/* Top Controls & Toolbar */}
      <div className="bg-white rounded-3xl p-4 sm:p-5 shadow-xs border border-slate-200/80 flex flex-col md:flex-row md:items-center md:justify-between gap-3">
        {/* Left: Template Selector & Layout Builder */}
        <div className="flex items-center space-x-2 flex-wrap gap-y-2">
          <div className="flex items-center space-x-1.5">
            <span className="text-xs font-bold text-slate-600">Plantilla:</span>
            <select
              value={seatingConfig.templateId || ''}
              onChange={e => {
                const tmpl = availableTemplates.find(t => t.id === e.target.value);
                if (tmpl) handleApplyTemplate(tmpl);
              }}
              className="text-xs font-bold bg-slate-50 hover:bg-slate-100 text-slate-800 border border-slate-300 rounded-xl px-3 py-2 outline-none cursor-pointer max-w-[220px] truncate"
            >
              {availableTemplates.map(t => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            onClick={() => setIsTemplateModalOpen(true)}
            className="flex items-center space-x-1.5 px-3 py-2 bg-sky-50 hover:bg-sky-100 text-sky-900 border border-sky-200 rounded-xl text-xs font-bold transition cursor-pointer shadow-2xs"
            title="Dissenya una disposició d'aula nova o edita la forma actual"
          >
            <Settings className="w-3.5 h-3.5 text-sky-600" />
            <span>Editar Forma Aula</span>
          </button>
        </div>

        {/* Center: Live Evaluation Activity Selector */}
        <div className="flex items-center space-x-2">
          <span className="text-xs font-bold text-slate-600">Avaluar a l'aula:</span>
          <select
            value={selectedActivityId}
            onChange={e => setSelectedActivityId(e.target.value)}
            className="text-xs font-bold bg-sky-50 hover:bg-sky-100/80 text-sky-950 border border-sky-200 rounded-xl px-3 py-2 outline-none cursor-pointer max-w-[240px] truncate shadow-2xs focus:ring-2 focus:ring-sky-500/20"
          >
            <option value="FINAL">Nota final ponderada</option>
            {activities.map(a => (
              <option key={a.id} value={a.id}>
                {a.title} ({a.term} · x{a.weight || 1})
              </option>
            ))}
          </select>
        </div>

        {/* Right: Quick Action Buttons (Atzar, Alfabètic, Buidar) */}
        <div className="flex items-center space-x-1.5 flex-wrap gap-y-1">
          <button
            type="button"
            onClick={handleShuffleRandom}
            className="flex items-center space-x-1 px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-xl text-xs font-bold transition cursor-pointer active:scale-95 shadow-2xs"
            title="Canviar de llocs la classe a l'atzar"
          >
            <Shuffle className="w-3.5 h-3.5" /><span>Barrejar</span>
          </button>

          <button
            type="button"
            onClick={handleFillAlphabetical}
            className="flex items-center space-x-1 px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-xl text-xs font-bold transition cursor-pointer active:scale-95 shadow-2xs"
            title="Col·locar els alumnes per ordre alfabètic de davant cap enrere"
          >
            <ArrowDownAZ className="w-3.5 h-3.5" /><span>Alfabètic</span>
          </button>

          <button
            type="button"
            onClick={handleClearAllDesks}
            className="px-3 py-2 bg-slate-100 hover:bg-rose-50 hover:text-rose-700 text-slate-600 rounded-xl text-xs font-bold transition cursor-pointer shadow-2xs"
            title="Buidar totes les taules"
          >
            <Eraser className="w-3.5 h-3.5" /><span>Buidar</span>
          </button>
        </div>
      </div>

      {/* Classroom Canvas Card */}
      <div className="bg-white rounded-3xl p-4 sm:p-6 shadow-xs border border-slate-200/80 flex flex-col space-y-4">
        {/* Front of Classroom Indicator (Pissarra / Pissarra Digital) */}
        <div className="w-full max-w-lg mx-auto py-2 px-4 bg-slate-900 text-slate-100 rounded-2xl shadow-sm text-center flex items-center justify-center space-x-3 select-none">
          <span className="w-2.5 h-2.5 rounded-full bg-cyan-400 animate-pulse"></span>
          <span className="font-black text-xs uppercase tracking-widest">
            Pissarra Digital · Taula del Professorat
          </span>
          <span className="w-2.5 h-2.5 rounded-full bg-cyan-400 animate-pulse"></span>
        </div>

        {/* Desks Matrix Canvas */}
        <div className="overflow-x-auto py-2">
          <div
            className="grid gap-3 mx-auto min-w-[500px]"
            style={{
              gridTemplateColumns: `repeat(${seatingConfig.cols}, minmax(130px, 1fr))`,
            }}
          >
            {Array.from({ length: seatingConfig.rows }).map((_, r) =>
              Array.from({ length: seatingConfig.cols }).map((_, c) => {
                const deskKey = `${r}_${c}`;
                const isActive = seatingConfig.activeDesks.includes(deskKey);
                const assignedStudentId = seatingConfig.assignments[deskKey];
                const student = assignedStudentId ? studentMap.get(assignedStudentId) : undefined;
                const gradeVal = student && selectedActivity ? resolveGradeValue(student.id, selectedActivity.id) : null;
                const finalGrade = student ? calculateStudentFinalScore(student.id) : null;
                const isSaving = student && selectedActivity ? savingKeys.has(`${student.id}_${selectedActivity.id}`) : false;

                return (
                  <DeskCard
                    key={deskKey}
                    deskKey={deskKey}
                    row={r}
                    col={c}
                    isActive={isActive}
                    student={student}
                    unassignedStudents={unassignedStudents}
                    selectedActivity={selectedActivity}
                    gradeValue={gradeVal}
                    finalScore={finalGrade}
                    onAssignStudent={handleAssignStudent}
                    onUnassignStudent={handleUnassignStudent}
                    onSaveGrade={onSaveGrade}
                    isSaving={isSaving}
                  />
                );
              })
            )}
          </div>
        </div>
      </div>

      {/* Tray of Unassigned Students (if any) */}
      {unassignedStudents.length > 0 && (
        <div className="bg-white rounded-3xl p-4 shadow-xs border border-amber-200/80 bg-gradient-to-r from-amber-50/50 to-white">
          <div className="flex items-center justify-between mb-2.5">
            <div className="flex items-center space-x-2">
              <span className="px-2 py-0.5 bg-amber-100 text-amber-900 border border-amber-300 font-bold rounded-lg text-xs">
                {unassignedStudents.length}
              </span>
              <span className="font-bold text-xs text-slate-800">
                Alumnes pendents d'ubicar a una taula:
              </span>
            </div>
            <span className="text-[11px] text-slate-500">
              Toca "+ Assignar" a qualsevol taula lliure
            </span>
          </div>

          <div className="flex items-center space-x-2 overflow-x-auto pb-1">
            {unassignedStudents.map(s => (
              <div
                key={s.id}
                className="shrink-0 flex items-center space-x-2 px-3 py-1.5 bg-white rounded-xl border border-slate-200 shadow-2xs text-xs font-semibold"
              >
                <StudentAvatar student={s} size="sm" />
                <span className="truncate text-slate-800">{s.fullName}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Modal to build custom layout & templates */}
      <CustomTemplateModal
        isOpen={isTemplateModalOpen}
        onClose={() => setIsTemplateModalOpen(false)}
        onApplyTemplate={handleApplyTemplate}
        initialRows={seatingConfig.rows}
        initialCols={seatingConfig.cols}
        initialActiveDesks={seatingConfig.activeDesks}
      />
    </div>
  );
};
