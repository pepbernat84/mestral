/**
 * src/components/cooperative/CooperativeTeamCard.tsx
 * Interactive card component for an individual cooperative team with member management,
 * role assignments, and batch group grading.
 */

import React, { useRef, useState } from 'react';
import { requestConfirm } from '../common/ConfirmDialog';
import {
  Student,
  Activity,
  GradeValue,
  CooperativeTeam,
  CooperativeRole,
  DEFAULT_COOPERATIVE_ROLES,
  QualitativeLevelOption,
} from '../../types/models';
import {
  getTeamColorPalette,
  TEAM_COLOR_PALETTES,
  getRoleOption,
} from '../../services/cooperative/cooperative-generator';
import { StudentAvatar } from '../common/StudentAvatar';
import { Check, Edit, Trash2, X, KeyIcon } from '../icons/Icons';
import { QuickGradeForm } from '../grading/QuickGradeForm';
import { useDismiss } from '../../hooks/useDismiss';
import { gradeMark, markLabel } from '../../services/grades/grade-marks';
import { formatNota } from '../../services/calculations/format';
import { normalizeGradeScore } from '../../services/calculations/grade-normalization';
import { appliesTo } from '../../services/activities/activity-students';

interface CooperativeTeamCardProps {
  team: CooperativeTeam;
  allTeams: CooperativeTeam[];
  studentsMap: Map<string, Student>;
  selectedActivity?: Activity;
  /** Nivells de l'activitat triada (els seus o els de la classe). */
  levels: QualitativeLevelOption[];
  resolveGradeValue: (studentId: string, activityId: string) => GradeValue | null | undefined;
  onUpdateTeam: (teamId: string, patch: Partial<Pick<CooperativeTeam, 'name' | 'color'>>) => void;
  onDeleteTeam: (teamId: string) => void;
  onMoveStudent: (studentId: string, toTeamId: string | null) => void;
  onChangeRole: (teamId: string, studentId: string, newRole?: CooperativeRole) => void;
  onGradeTeam: (teamName: string, memberIds: string[], activity: Activity, value: GradeValue) => Promise<boolean>;
  isPresentationMode?: boolean;
}

export const CooperativeTeamCard: React.FC<CooperativeTeamCardProps> = ({
  team,
  allTeams,
  studentsMap,
  selectedActivity,
  levels,
  resolveGradeValue,
  onUpdateTeam,
  onDeleteTeam,
  onMoveStudent,
  onChangeRole,
  onGradeTeam,
  isPresentationMode = false,
}) => {
  const [isEditingName, setIsEditingName] = useState(false);
  const [teamName, setTeamName] = useState(team.name);
  const [isColorMenuOpen, setIsColorMenuOpen] = useState(false);
  const [isGradingPopoverOpen, setIsGradingPopoverOpen] = useState(false);
  const [isSavingGrade, setIsSavingGrade] = useState(false);
  const colorRef = useRef<HTMLDivElement>(null);
  const gradeRef = useRef<HTMLDivElement>(null);
  useDismiss(colorRef, () => setIsColorMenuOpen(false), isColorMenuOpen);
  useDismiss(gradeRef, () => setIsGradingPopoverOpen(false), isGradingPopoverOpen);

  const palette = getTeamColorPalette(team.color);
  /** Es pot posar una mateixa nota a tot l'equip? (Una rúbrica es fa alumne per alumne i una fórmula es calcula sola.) */
  const canGrade = selectedActivity?.evaluationType === 'NUMERIC' || selectedActivity?.evaluationType === 'QUALITATIVE';

  const handleSaveName = () => {
    const clean = teamName.trim();
    if (clean && clean !== team.name) onUpdateTeam(team.id, { name: clean });
    setIsEditingName(false);
  };

  const handleGrade = async (value: GradeValue | null) => {
    if (!selectedActivity || !value) return;
    setIsSavingGrade(true);
    const saved = await onGradeTeam(team.name, team.members.map(m => m.studentId), selectedActivity, value);
    setIsSavingGrade(false);
    if (saved) setIsGradingPopoverOpen(false);
  };

  /** La nota d'un membre a l'activitat triada, com a la graella. */
  const gradeText = (studentId: string): { text: string; color: string } => {
    const v = selectedActivity ? resolveGradeValue(studentId, selectedActivity.id) : null;
    const mark = gradeMark(v);
    if (mark) return { text: markLabel(mark), color: mark === 'NP' ? 'bg-rose-50 text-rose-700 border-rose-200' : 'bg-slate-100 text-slate-600 border-slate-300' };
    if (v?.type === 'QUALITATIVE') {
      const lvl = levels.find(l => l.code === v.level);
      return { text: lvl?.shortLabel || String(v.level), color: lvl?.color ?? 'bg-slate-50 text-slate-800 border-slate-200' };
    }
    const score = v?.type === 'NUMERIC' ? v.score : normalizeGradeScore(v, selectedActivity);
    return { text: score === null ? '' : formatNota(score), color: 'bg-blue-50 text-blue-900 border-blue-200' };
  };

  return (
    <div
      data-testid="cooperative-team-card"
      className={`rounded-2xl border-2 transition-all flex flex-col justify-between overflow-hidden shadow-xs hover:shadow-md ${
        palette.border
      } ${palette.bgLight} ${isPresentationMode ? 'p-5 scale-105' : 'p-4'}`}
    >
      {/* Team Header */}
      <div>
        <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-200/80">
          <div className="flex items-center space-x-2 flex-1 min-w-0">
            {/* Color indicator / picker button */}
            {!isPresentationMode ? (
              <div className="relative" ref={colorRef}>
                <button
                  type="button"
                  onClick={() => setIsColorMenuOpen(!isColorMenuOpen)}
                  className={`w-5 h-5 rounded-full shadow-2xs border border-white/60 cursor-pointer ${palette.headerBg}`}
                  title="Canviar el color de l'equip"
                  aria-label={`Canviar el color de ${team.name}`}
                />
                {isColorMenuOpen && (
                  <div className="absolute top-full mt-1.5 left-0 z-20 bg-white p-2 rounded-2xl shadow-xl border border-slate-200 grid grid-cols-4 gap-1.5 w-36">
                    {TEAM_COLOR_PALETTES.map(p => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => {
                          onUpdateTeam(team.id, { color: p.id });
                          setIsColorMenuOpen(false);
                        }}
                        className={`w-6 h-6 rounded-full border border-white/50 cursor-pointer ${p.headerBg} hover:scale-110 transition`}
                        title={p.name}
                        aria-label={p.name}
                      />
                    ))}
                  </div>
                )}
              </div>
            ) : (
              <span className={`w-4 h-4 rounded-full ${palette.headerBg}`} />
            )}

            {/* Team Title */}
            {isEditingName && !isPresentationMode ? (
              <div className="flex items-center space-x-1 flex-1">
                <input
                  type="text"
                  value={teamName}
                  onChange={e => setTeamName(e.target.value)}
                  onKeyDown={e => {
                    if (e.key === 'Enter') handleSaveName();
                    if (e.key === 'Escape') { e.stopPropagation(); setIsEditingName(false); }
                  }}
                  aria-label="Nom de l'equip"
                  className="px-2 py-1 text-xs font-bold rounded-lg border border-sky-500 bg-white text-slate-800 outline-none w-full"
                  autoFocus
                />
                <button
                  type="button"
                  onClick={handleSaveName}
                  aria-label="Desar el nom"
                  className="p-1 text-emerald-600 hover:bg-emerald-50 rounded-md"
                >
                  <Check className="w-3.5 h-3.5" />
                </button>
              </div>
            ) : (
              <div className="flex items-center space-x-1.5 min-w-0 flex-1">
                <h3
                  className={`font-bold tracking-tight truncate ${
                    isPresentationMode ? 'text-lg text-slate-900' : 'text-sm text-slate-800'
                  }`}
                  title={team.name}
                >
                  {team.name}
                </h3>
                {!isPresentationMode && (
                  <button
                    type="button"
                    onClick={() => { setTeamName(team.name); setIsEditingName(true); }}
                    className="p-0.5 text-slate-500 hover:text-slate-700 transition"
                    title="Canviar el nom de l'equip"
                    aria-label={`Canviar el nom de ${team.name}`}
                  >
                    <Edit className="w-3 h-3" />
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Member Count & Delete Team */}
          <div className="flex items-center space-x-1.5 shrink-0">
            <span
              className={`px-2 py-0.5 rounded-full text-xs font-bold border ${palette.badge}`}
            >
              {team.members.length} {team.members.length === 1 ? 'alumne' : 'alumnes'}
            </span>

            {!isPresentationMode && (
              <button
                type="button"
                onClick={async () => {
                  const ok = await requestConfirm({
                    title: `Esborrar l'equip «${team.name}»?`,
                    message: 'Els alumnes passaran a la safata de no assignats.',
                    confirmLabel: "Esborrar l'equip",
                    danger: true,
                  });
                  if (ok) onDeleteTeam(team.id);
                }}
                className="p-1 text-slate-500 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition cursor-pointer"
                title="Eliminar l'equip"
                aria-label={`Eliminar ${team.name}`}
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Team Members List */}
        <div className="mt-3 space-y-2">
          {team.members.length === 0 ? (
            <div className="p-4 text-center rounded-2xl border border-dashed border-slate-300 text-xs text-slate-500 italic">
              Cap alumne assignat a aquest equip.
            </div>
          ) : (
            team.members.map(member => {
              const student = studentsMap.get(member.studentId);
              if (!student) return null;
              const roleOpt = getRoleOption(member.role);
              const grade = gradeText(student.id);

              return (
                <div
                  key={member.studentId}
                  className="bg-white/90 rounded-2xl p-2 sm:p-2.5 border border-slate-200/90 shadow-2xs flex items-center justify-between gap-2 hover:border-slate-300 transition"
                >
                  {/* Left: Avatar & Name */}
                  <div className="flex items-center space-x-2 min-w-0 flex-1">
                    <StudentAvatar student={student} size={isPresentationMode ? 'md' : 'sm'} />
                    <div className="truncate min-w-0">
                      <div
                        className={`font-bold text-slate-900 truncate leading-snug ${
                          isPresentationMode ? 'text-sm' : 'text-xs'
                        }`}
                        title={student.fullName}
                      >
                        {student.name} {student.firstSurname}
                      </div>
                      <div className="text-xs text-slate-500 truncate">
                        {student.secondSurname || ''}
                      </div>
                    </div>
                  </div>

                  {/* Center/Right: Cooperative Role Badge */}
                  <div className="flex items-center space-x-1.5 shrink-0">
                    {!isPresentationMode ? (
                      <select
                        aria-label={`Rol de ${student.name}`}
                        value={member.role || ''}
                        onChange={e => onChangeRole(team.id, student.id, e.target.value as CooperativeRole)}
                        className="text-xs font-bold bg-slate-50 hover:bg-slate-100 text-slate-700 border border-slate-200 rounded-xl px-2 py-1 outline-none cursor-pointer max-w-[125px] truncate transition"
                        title={roleOpt ? `${roleOpt.label}: ${roleOpt.description}` : 'Assignar rol cooperatiu'}
                      >
                        <option value="">Sense rol</option>
                        {DEFAULT_COOPERATIVE_ROLES.map(r => (
                          <option key={r.code} value={r.code}>
                            {r.shortLabel}
                          </option>
                        ))}
                      </select>
                    ) : (
                      roleOpt && (
                        <span
                          className="flex items-center space-x-1 px-2.5 py-1 rounded-xl bg-slate-100 text-slate-800 text-xs font-bold border border-slate-200"
                          title={roleOpt.description}
                        >
                          <KeyIcon icon={roleOpt.icon} className="w-3.5 h-3.5 shrink-0" />
                          <span>{roleOpt.label}</span>
                        </span>
                      )
                    )}

                    {/* Member's grade for selected activity */}
                    {selectedActivity && !isPresentationMode && (
                      <div className="text-right min-w-[45px]">
                        {!appliesTo(selectedActivity, student.id) ? (
                          <span className="text-xs text-slate-500" title="No fa aquesta activitat">No la fa</span>
                        ) : grade.text ? (
                          <span className={`text-xs font-bold tabular-nums px-1.5 py-0.5 rounded-lg border ${grade.color}`}>{grade.text}</span>
                        ) : (
                          <span className="text-xs text-slate-500 tabular-nums">-</span>
                        )}
                      </div>
                    )}

                    {/* Move to another team menu */}
                    {!isPresentationMode && (
                      <div className="relative group/move">
                        <select
                          value=""
                          onChange={e => {
                            const dest = e.target.value === 'UNASSIGN' ? null : e.target.value;
                            onMoveStudent(student.id, dest);
                          }}
                          className="w-5 h-5 text-xs font-bold bg-transparent text-slate-600 hover:text-slate-900 cursor-pointer outline-none"
                          aria-label={`Moure ${student.name} a un altre equip`}
                          title="Moure alumne a un altre equip"
                        >
                          <option value="" disabled>⇄</option>
                          <option value="UNASSIGN">Treure de l'equip</option>
                          {allTeams
                            .filter(t => t.id !== team.id)
                            .map(t => (
                              <option key={t.id} value={t.id}>
                                Moure a: {t.name}
                              </option>
                            ))}
                        </select>
                      </div>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* Team Batch Evaluation Footer (Only when an activity is selected and not in presentation mode) */}
      {selectedActivity && !isPresentationMode && (
        <div className="mt-4 pt-3 border-t border-slate-200/80">
          <div className="flex items-center justify-between gap-2">
            <div className="truncate text-xs">
              <span className="text-xs text-slate-500 font-medium">Avaluar grup: </span>
              <strong className="text-slate-800 font-bold truncate">
                {selectedActivity.title}
              </strong>
            </div>

            {!canGrade ? (
              <span className="text-xs text-slate-500 text-right">
                {selectedActivity.evaluationType === 'RUBRIC' ? 'La rúbrica es fa alumne per alumne' : 'Es calcula sola'}
              </span>
            ) : (
            <div className="relative" ref={gradeRef}>
              <button
                type="button"
                disabled={team.members.length === 0}
                data-testid="team-grade-btn"
                onClick={() => setIsGradingPopoverOpen(!isGradingPopoverOpen)}
                className="btn btn-primary btn-sm"
                title="Posar la mateixa nota a tots els membres de l'equip"
              >
                Avaluar l'equip
              </button>

              {/* Group Grade Popover */}
              {isGradingPopoverOpen && (
                <div className="absolute right-0 bottom-full mb-2 z-30 w-56 bg-white rounded-2xl shadow-xl border border-slate-200 p-3 text-xs animate-fadeIn font-sans">
                  <div className="flex items-center justify-between pb-1.5 mb-2 border-b border-slate-100">
                    <span className="font-bold text-slate-800 text-xs">
                      Nota per a {team.name}
                    </span>
                    <button
                      type="button"
                      onClick={() => setIsGradingPopoverOpen(false)}
                      aria-label="Tancar"
                      className="text-slate-500 hover:text-slate-700"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <QuickGradeForm
                    key={selectedActivity.id}
                    activity={selectedActivity}
                    levels={levels}
                    who={`tots els membres de ${team.name}`}
                    busy={isSavingGrade}
                    onSave={handleGrade}
                  />
                  <p className="mt-1.5 text-xs text-slate-500">
                    {team.members.length === 1 ? 'Es posarà al seu membre.' : `Es posarà als ${team.members.length} membres.`} Es pot desfer.
                  </p>
                </div>
              )}
            </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
