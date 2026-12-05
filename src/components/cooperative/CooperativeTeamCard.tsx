/**
 * src/components/cooperative/CooperativeTeamCard.tsx
 * Interactive card component for an individual cooperative team with member management,
 * role assignments, and batch group grading.
 */

import React, { useState } from 'react';
import { requestConfirm } from '../common/ConfirmDialog';
import {
  Student,
  Activity,
  GradeValue,
  CooperativeTeam,
  CooperativeRole,
  DEFAULT_COOPERATIVE_ROLES,
  DEFAULT_QUALITATIVE_LEVELS,
  QualitativeLevelOption,
} from '../../types/models';
import {
  getTeamColorPalette,
  TEAM_COLOR_PALETTES,
  getRoleOption,
} from '../../services/cooperative/cooperative-generator';
import { StudentAvatar } from '../common/StudentAvatar';
import { Check, Edit, Trash2, X, KeyIcon } from '../icons/Icons';

interface CooperativeTeamCardProps {
  team: CooperativeTeam;
  allTeams: CooperativeTeam[];
  studentsMap: Map<string, Student>;
  selectedActivity?: Activity;
  resolveGradeValue?: (studentId: string, activityId: string) => GradeValue | null | undefined;
  onUpdateTeam: (updated: CooperativeTeam) => void;
  onDeleteTeam: (teamId: string) => void;
  onMoveStudent: (studentId: string, fromTeamId: string, toTeamId: string | null) => void;
  onChangeRole: (teamId: string, studentId: string, newRole?: CooperativeRole) => void;
  onSaveGroupGrade: (teamId: string, activityId: string, val: GradeValue | null) => Promise<void>;
  isPresentationMode?: boolean;
}

export const CooperativeTeamCard: React.FC<CooperativeTeamCardProps> = ({
  team,
  allTeams,
  studentsMap,
  selectedActivity,
  resolveGradeValue,
  onUpdateTeam,
  onDeleteTeam,
  onMoveStudent,
  onChangeRole,
  onSaveGroupGrade,
  isPresentationMode = false,
}) => {
  const [isEditingName, setIsEditingName] = useState(false);
  const [teamName, setTeamName] = useState(team.name);
  const [isColorMenuOpen, setIsColorMenuOpen] = useState(false);
  const [isGradingPopoverOpen, setIsGradingPopoverOpen] = useState(false);
  const [numericScore, setNumericScore] = useState('');
  const [isSavingGrade, setIsSavingGrade] = useState(false);
  const [gradeSuccessMessage, setGradeSuccessMessage] = useState(false);

  const palette = getTeamColorPalette(team.color);

  const handleSaveName = () => {
    const clean = teamName.trim() || team.name;
    onUpdateTeam({ ...team, name: clean });
    setIsEditingName(false);
  };

  const handleApplyNumericGrade = async () => {
    if (!selectedActivity) return;
    const num = parseFloat(numericScore.replace(',', '.'));
    if (isNaN(num)) return;

    setIsSavingGrade(true);
    await onSaveGroupGrade(team.id, selectedActivity.id, {
      type: 'NUMERIC',
      score: num,
      maxScore: selectedActivity.config?.numericConfig?.maxScore || 10,
    });
    setIsSavingGrade(false);
    setIsGradingPopoverOpen(false);
    setGradeSuccessMessage(true);
    setTimeout(() => setGradeSuccessMessage(false), 3000);
  };

  const handleApplyQualitativeGrade = async (level: string) => {
    if (!selectedActivity) return;
    setIsSavingGrade(true);
    await onSaveGroupGrade(team.id, selectedActivity.id, {
      type: 'QUALITATIVE',
      level,
    });
    setIsSavingGrade(false);
    setIsGradingPopoverOpen(false);
    setGradeSuccessMessage(true);
    setTimeout(() => setGradeSuccessMessage(false), 3000);
  };

  return (
    <div
      data-testid="cooperative-team-card"
      className={`rounded-3xl border-2 transition-all flex flex-col justify-between overflow-hidden shadow-xs hover:shadow-md ${
        palette.border
      } ${palette.bgLight} ${isPresentationMode ? 'p-5 scale-105' : 'p-4'}`}
    >
      {/* Team Header */}
      <div>
        <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-200/80">
          <div className="flex items-center space-x-2 flex-1 min-w-0">
            {/* Color indicator / picker button */}
            {!isPresentationMode ? (
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setIsColorMenuOpen(!isColorMenuOpen)}
                  className={`w-5 h-5 rounded-full shadow-2xs border border-white/60 cursor-pointer ${palette.headerBg}`}
                  title="Canviar color de l'equip"
                />
                {isColorMenuOpen && (
                  <div className="absolute top-full mt-1.5 left-0 z-20 bg-white p-2 rounded-2xl shadow-xl border border-slate-200 grid grid-cols-4 gap-1.5 w-36">
                    {TEAM_COLOR_PALETTES.map(p => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => {
                          onUpdateTeam({ ...team, color: p.id });
                          setIsColorMenuOpen(false);
                        }}
                        className={`w-6 h-6 rounded-full border border-white/50 cursor-pointer ${p.headerBg} hover:scale-110 transition`}
                        title={p.name}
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
                  onKeyDown={e => e.key === 'Enter' && handleSaveName()}
                  className="px-2 py-1 text-xs font-black rounded-lg border border-sky-500 bg-white text-slate-800 outline-none w-full"
                  autoFocus
                />
                <button
                  type="button"
                  onClick={handleSaveName}
                  className="p-1 text-emerald-600 hover:bg-emerald-50 rounded-md"
                >
                  <Check className="w-3.5 h-3.5" />
                </button>
              </div>
            ) : (
              <div className="flex items-center space-x-1.5 min-w-0 flex-1">
                <h3
                  className={`font-black tracking-tight truncate ${
                    isPresentationMode ? 'text-lg text-slate-900' : 'text-sm text-slate-800'
                  }`}
                  title={team.name}
                >
                  {team.name}
                </h3>
                {!isPresentationMode && (
                  <button
                    type="button"
                    onClick={() => setIsEditingName(true)}
                    className="opacity-0 group-hover:opacity-100 hover:opacity-100 p-0.5 text-slate-500 hover:text-slate-700 transition"
                    title="Canviar el nom de l'equip"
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
              className={`px-2 py-0.5 rounded-full text-[11px] font-bold border ${palette.badge}`}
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
                title="Eliminar equip"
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
              const gradeVal = selectedActivity && resolveGradeValue ? resolveGradeValue(student.id, selectedActivity.id) : null;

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
                      <div className="text-[11px] text-slate-500 truncate">
                        {student.secondSurname || ''}
                      </div>
                    </div>
                  </div>

                  {/* Center/Right: Cooperative Role Badge */}
                  <div className="flex items-center space-x-1.5 shrink-0">
                    {!isPresentationMode ? (
                      <select
                        value={member.role || ''}
                        onChange={e => onChangeRole(team.id, student.id, e.target.value as CooperativeRole)}
                        className="text-[11px] font-bold bg-slate-50 hover:bg-slate-100 text-slate-700 border border-slate-200 rounded-xl px-2 py-1 outline-none cursor-pointer max-w-[125px] truncate transition"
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
                        {gradeVal?.type === 'NUMERIC' && (
                          <span className="text-xs font-bold font-mono text-blue-900 bg-blue-50 px-1.5 py-0.5 rounded-lg border border-blue-200">
                            {gradeVal.score}
                          </span>
                        )}
                        {gradeVal?.type === 'QUALITATIVE' && (() => {
                          const lvl = DEFAULT_QUALITATIVE_LEVELS.find(l => l.code === gradeVal.level);
                          return (
                            <span className={`text-xs font-black px-1.5 py-0.5 rounded-lg border ${lvl?.color || 'bg-slate-50 text-slate-800 border-slate-200'}`}>
                              {gradeVal.level}
                            </span>
                          );
                        })()}
                        {!gradeVal && (
                          <span className="text-[11px] text-slate-400 font-mono">-</span>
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
                            onMoveStudent(student.id, team.id, dest);
                          }}
                          className="w-5 h-5 opacity-40 hover:opacity-100 text-[11px] font-bold bg-transparent text-slate-500 cursor-pointer outline-none"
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
              <span className="text-[11px] text-slate-500 font-medium">Avaluar grup: </span>
              <strong className="text-slate-800 font-bold truncate">
                {selectedActivity.title}
              </strong>
            </div>

            <div className="relative">
              <button
                type="button"
                data-testid="team-grade-btn"
                onClick={() => setIsGradingPopoverOpen(!isGradingPopoverOpen)}
                className="flex items-center space-x-1 px-2.5 py-1.5 bg-sky-600 hover:bg-sky-700 text-white rounded-xl text-xs font-bold shadow-xs transition cursor-pointer active:scale-95 touch-manipulation"
                title="Posa una qualificació a tot l'equip que s'aplicarà a cadascun dels seus membres"
              >
                <span>⭐ Avaluar Equip</span>
              </button>

              {/* Group Grade Popover */}
              {isGradingPopoverOpen && (
                <div className="absolute right-0 bottom-full mb-2 z-30 w-56 bg-white rounded-2xl shadow-xl border border-slate-200 p-3 text-xs animate-fadeIn font-sans">
                  <div className="flex items-center justify-between pb-1.5 mb-2 border-b border-slate-100">
                    <span className="font-bold text-slate-800 text-[11px]">
                      Nota per a {team.name}
                    </span>
                    <button
                      type="button"
                      onClick={() => setIsGradingPopoverOpen(false)}
                      className="text-slate-500 hover:text-slate-700"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {selectedActivity.evaluationType === 'QUALITATIVE' ? (
                    <div className="grid grid-cols-2 gap-1.5">
                      {(selectedActivity.config?.qualitativeConfig?.allowedLevels || DEFAULT_QUALITATIVE_LEVELS).map((lvl: QualitativeLevelOption) => (
                        <button
                          key={lvl.code}
                          type="button"
                          onClick={() => handleApplyQualitativeGrade(lvl.code)}
                          disabled={isSavingGrade}
                          className={`py-2 px-1 rounded-xl text-xs font-black border transition cursor-pointer text-center ${lvl.color}`}
                        >
                          {lvl.shortLabel}
                        </button>
                      ))}
                    </div>
                  ) : (
                    <div className="space-y-2">
                      <div className="flex items-center space-x-1.5">
                        <input
                          type="number"
                          step="any"
                          min="0"
                          max={selectedActivity.config?.numericConfig?.maxScore || 10}
                          value={numericScore}
                          onChange={e => setNumericScore(e.target.value)}
                          placeholder="Ex: 8.5"
                          className="flex-1 px-3 py-1.5 text-xs font-bold border border-slate-300 rounded-xl outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-sky-500 transition"
                          autoFocus
                        />
                        <button
                          type="button"
                          onClick={handleApplyNumericGrade}
                          disabled={isSavingGrade}
                          className="px-3 py-1.5 bg-sky-600 hover:bg-sky-700 text-white font-bold rounded-xl shadow-xs transition cursor-pointer"
                        >
                          {isSavingGrade ? '...' : 'Desar'}
                        </button>
                      </div>
                      <p className="text-[11px] text-slate-500 italic">
                        La nota s'assignarà als {team.members.length} membres de l'equip.
                      </p>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>

          {gradeSuccessMessage && (
            <div className="mt-1.5 text-[11px] text-emerald-700 font-bold flex items-center space-x-1 animate-fadeIn">
              <Check className="w-3.5 h-3.5 text-emerald-600" />
              <span>Nota d'equip assignada a tots els membres!</span>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
