/**
 * src/components/grading/inspector/StudentInspectorDrawer.tsx
 * Executive Side Inspector Drawer for Mestral.
 * Slides over from the right showing complete student profile, attainment badge,
 * subject breakdown, recent activity scores, and live autosaving pedagogical notes.
 */

import { studentIcons } from '../../../services/grades/grade-icons';
import { GradeIconChip, useGradeIcons } from '../GradeIcon';
import type { RiskReason } from '../../../services/students/student-risk';
import { attendanceSummary } from '../../../services/attendance/attendance-summary';
import React, { useEffect, useMemo, useState } from 'react';
import { formatNota, formatDateCa } from '../../../services/calculations/format';
import { isPass } from '../../../services/calculations/round';
import { ModalOverlay } from '../../common/ModalOverlay';
import { ModalHeader } from '../../common/ModalHeader';
import { Student, Group, Activity, Grade, getGroupSubjects } from '../../../types/models';
import { StudentAvatar } from '../../common/StudentAvatar';
import { FileText, Award, BookOpen, AlertTriangle, PenLine } from '../../icons/Icons';
import { AttachmentsSection } from '../../attachments/AttachmentsSection';
import { AttachmentViewer } from '../../attachments/AttachmentViewer';
import { attachmentsOf } from '../../../services/attachments/attachments';
import type { AttachmentMeta } from '../../../types/models';
import { FamilyMeetingsSection } from './FamilyMeetingsSection';
import { isInArea, areaWeight } from '../../../services/calculations/activity-areas';
import type { GroupScorer } from '../../../services/calculations/group-scoring';
import { Term, TERM_LABEL } from '../../../services/calculations/term-area';
import { AdjustedMark } from '../final-grade/AdjustedMark';

import { useStudentNaming } from '../../common/StudentNaming';
import { StudentObservationsPanel } from '../../observations/StudentObservations';
import { SupportBadge } from '../../students/SupportBadge';
import { StudentSupportSection } from '../../students/StudentSupportSection';
import { appliesTo } from '../../../services/activities/activity-students';
export interface StudentInspectorDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  student: Student | null;
  group: Group;
  activities: Activity[];
  grades: Grade[];
  getStudentScore: (studentId: string) => { score: number; levelCode: string; levelLabel: string; color: string } | null;
  getNormalizedScore: (val: any, activity?: Activity) => number | null;
  onOpenReport?: (studentId: string) => void;
  /** Avisos de l'alumne (student-risk.ts), calculats a la graella. */
  risks?: RiskReason[];
  /** El càlcul de la graella: columnes calculades, categories i llindars del grup. */
  scorer?: GroupScorer;
  /** Trimestre que es mira a la graella: el del rendiment per àrees, com la nota final de dalt. */
  term: Term;
  /** Correu del docent (autor de les observacions). */
  userEmail?: string;
}

/** Color de la barra d'una àrea segons el nivell (el mateix que la graella). */
function barColorOf(levelCode: string | undefined, score: number): string {
  switch (levelCode) {
    case 'AE': return 'bg-emerald-500';
    case 'AN': return 'bg-sky-500';
    case 'AS': return 'bg-[#fbbf24]'; // amber-400, també en mode fosc
    case 'NA': return 'bg-rose-500';
    default: return isPass(score) ? 'bg-sky-500' : 'bg-rose-500';
  }
}

export const StudentInspectorDrawer: React.FC<StudentInspectorDrawerProps> = ({
  isOpen,
  onClose,
  student,
  group,
  activities,
  grades,
  getStudentScore,
  getNormalizedScore,
  onOpenReport,
  risks,
  scorer,
  term,
  userEmail,
}) => {
  // L'assistència té la seva vista: no és una activitat avaluable.
  const gradable = useMemo(
    () => activities.filter(a => !a.isDeleted && a.evaluationType !== 'ATTENDANCE'),
    [activities]
  );
  const scoreOf = (act: Activity): number | null =>
    scorer && student ? scorer.normalizedScore(student.id, act) : getNormalizedScore(studentGradeMap.get(act.id)?.value, act);
  const { display: nameOf } = useStudentNaming();
  // Handle escape key to close
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);


  // Build grade map for quick lookup
  const studentGradeMap = useMemo(() => {
    const map = new Map<string, Grade>();
    if (!student) return map;
    grades.forEach(g => {
      if (!g.isDeleted && g.studentId === student.id) {
        map.set(g.activityId, g);
      }
    });
    return map;
  }, [student?.id, grades]);

  // Final attainment score
  const finalScore = useMemo(() => {
    if (!student) return null;
    return getStudentScore(student.id);
  }, [student?.id, getStudentScore]);

  // Subject breakdown
  const subjectAverages = useMemo(() => {
    if (!student) return [];
    const subjects = getGroupSubjects(group);

    return subjects.map(sub => {
      const subActivities = gradable.filter(a => (term === 'ALL' || a.term === term) && isInArea(a, sub.code) && appliesTo(a, student.id));
      if (scorer) {
        const area = scorer.areaScore(student.id, subActivities, sub.code);
        return {
          subject: sub,
          average: area?.score ?? null,
          tone: area,
          adjusted: scorer.adjustment(student.id, subActivities, sub.code),
          activityCount: subActivities.length,
          gradedCount: subActivities.filter(a => scorer.normalizedScore(student.id, a) !== null).length,
        };
      }
      let totalWeight = 0;
      let weightedSum = 0;
      let gradedCount = 0;

      subActivities.forEach(act => {
        const grade = studentGradeMap.get(act.id);
        const normScore = getNormalizedScore(grade?.value, act);
        const w = areaWeight(act, sub.code);

        if (normScore !== null) {
          weightedSum += normScore * w;
          totalWeight += w;
          gradedCount++;
        }
      });

      const avg = (gradedCount > 0 && totalWeight > 0) ? (weightedSum / totalWeight) : null;

      return {
        subject: sub,
        average: avg,
        tone: avg !== null ? { score: avg, levelCode: '', levelLabel: '', color: '' } : null,
        adjusted: null,
        activityCount: subActivities.length,
        gradedCount,
      };
    }).filter(s => s.activityCount > 0 || (!!scorer && !!student && !!scorer.receivedFor(student.id, s.subject.code)));
  }, [student, group, gradable, studentGradeMap, getNormalizedScore, scorer, term]);

  // Recent activities list
  const recentActivities = useMemo(() => {
    if (!student) return [];
    const sorted = gradable.filter(a => appliesTo(a, student.id)).sort((a, b) => b.date.localeCompare(a.date));
    return sorted.slice(0, 6).map(act => {
      const grade = studentGradeMap.get(act.id);
      const normScore = scoreOf(act);
      return {
        activity: act,
        grade,
        normScore,
      };
    });
  }, [student, gradable, studentGradeMap, getNormalizedScore, scorer]); // eslint-disable-line react-hooks/exhaustive-deps

  // Observacions de les notes («ha fet la prova amb més temps»…), de la més nova a la més antiga
  const gradeNotes = useMemo(() => {
    if (!student) return [];
    return gradable
      .map(activity => ({ activity, note: studentGradeMap.get(activity.id)?.feedback?.trim() ?? '' }))
      .filter(x => x.note)
      .sort((a, b) => b.activity.date.localeCompare(a.activity.date));
  }, [student, gradable, studentGradeMap]);

  // Icones de seguiment de tot el curs, amb les activitats on les té
  const [viewing, setViewing] = useState<{ activityId: string; file: AttachmentMeta } | null>(null);
  const gradeFiles = useMemo(() => activities
    .filter(a => !a.isDeleted)
    .flatMap(activity => attachmentsOf(studentGradeMap.get(activity.id)).map(file => ({ activity, file })))
    .sort((a, b) => b.activity.date.localeCompare(a.activity.date)), [activities, studentGradeMap]);
  const iconSet = useGradeIcons();
  const icons = useMemo(() => (student ? studentIcons(student.id, grades, activities, iconSet) : []), [student, grades, activities, iconSet]);

  if (!isOpen || !student) return null;

  return (
    <ModalOverlay onClose={onClose} className="fixed inset-0 z-50 overflow-hidden">
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs transition-opacity animate-in fade-in duration-200"
        onClick={onClose}
      />

      {/* Drawer Panel */}
      <div className="fixed inset-y-0 right-0 w-full sm:w-[430px] bg-white shadow-2xl border-l border-slate-200 flex flex-col z-50 animate-in slide-in-from-right duration-300">
      <div className="safe-top-band sm:hidden" />
        {/* Drawer Header */}
        <ModalHeader title="Fitxa de l'alumne" titleId="inspector-title" onClose={onClose} />

        {/* Student Profile Overview Card */}
        <div className="p-5 border-b border-slate-100 bg-gradient-to-b from-white to-slate-50/50">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center space-x-3.5">
              <StudentAvatar student={student} size="lg" editable className="ring-3 ring-sky-500/20 shadow-sm" />
              <div>
                <h3 className="text-base font-bold text-slate-900 leading-tight">
                  {nameOf(student)}
                </h3>
                <div className="flex items-center gap-2 mt-1">
                  <SupportBadge student={student} areaLabel={code => getGroupSubjects(group).find(s => s.code === code)?.label ?? code} />
                  {student.gestibId && (
                    <span className="text-xs tabular-nums text-slate-600 bg-slate-100 px-2 py-0.5 rounded-md font-semibold border border-slate-200">
                      {student.gestibId}
                    </span>
                  )}
                  <span className="text-xs font-semibold text-slate-600">
                    {group.name} ({group.academicYear})
                  </span>
                </div>
              </div>
            </div>

            {/* Final Attainment Badge */}
            {finalScore ? (
              <div className="flex flex-col items-end shrink-0">
                <span className={`px-2.5 py-1 rounded-xl text-xs font-bold border shadow-2xs ${finalScore.color}`}>
                  {finalScore.levelCode ? `${finalScore.levelCode} · ` : ''}{formatNota(finalScore.score, 2)}
                </span>
                {finalScore.levelLabel && (
                  <span className="text-xs text-slate-600 font-bold mt-1">
                    {finalScore.levelLabel}
                  </span>
                )}
              </div>
            ) : (
              <span className="text-xs font-semibold text-slate-600 bg-slate-100 px-2 py-1 rounded-lg border border-slate-200">
                Pendent de notes
              </span>
            )}
          </div>
        </div>

        {/* Scrollable Content Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-6">
          {/* Avís: per què necessita atenció */}
          {risks && risks.length > 0 && (
            <div role="note" data-testid="inspector-risks" className="flex items-start gap-2.5 p-3 rounded-xl border border-amber-300 bg-amber-50 text-amber-950">
              <AlertTriangle className="w-4 h-4 mt-0.5 text-amber-600 shrink-0" aria-hidden="true" />
              <div className="text-sm">
                <p className="font-semibold">Necessita atenció</p>
                <ul className="mt-0.5 text-xs space-y-0.5">
                  {risks.map((r, i) => <li key={i}>{r.text}</li>)}
                </ul>
              </div>
            </div>
          )}

          {/* Secció 1: Rendiment per Matèries / Àrees */}
          <div>
            <div className="flex items-center justify-between mb-3">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-600 flex items-center gap-1.5">
                <BookOpen size={14} className="text-sky-600" />
                <span>Rendiment per àrees · {TERM_LABEL[term]}</span>
              </h4>
              <span className="text-xs text-slate-600 font-semibold">
                {subjectAverages.length} àrees avaluades
              </span>
            </div>

            {subjectAverages.length === 0 ? (
              <div className="p-4 bg-slate-50 rounded-2xl border border-dashed border-slate-200 text-center text-xs text-slate-600 font-medium">
                No hi ha activitats qualificades per matèries en aquest grup.
              </div>
            ) : (
              <div className="space-y-2.5">
                {subjectAverages.map(({ subject, average, tone, adjusted, gradedCount, activityCount }) => {
                  const percent = average !== null ? Math.min(100, Math.max(0, (average / 10) * 100)) : 0;
                  const barColor = average === null ? 'bg-slate-200' : barColorOf(tone?.levelCode, average);

                  return (
                    <div key={subject.code} className="p-2.5 bg-slate-50/80 rounded-xl border border-slate-200/70">
                      <div className="flex items-center justify-between text-xs font-bold mb-1">
                        <span className="flex items-center gap-1.5 text-slate-800">
                          <span>{subject.shortLabel}</span>
                        </span>
                        <span className="flex items-center gap-1 tabular-nums text-slate-700">
                          {adjusted && <AdjustedMark outdated={adjusted.outdated} />}
                          {average !== null ? `${formatNota(average, 2)} / 10` : '—'}
                        </span>
                      </div>
                      <div className="h-2 w-full bg-slate-200/80 rounded-full overflow-hidden">
                        <div
                          style={{ width: `${percent}%` }}
                          className={`h-full ${barColor} transition-all duration-300 rounded-full`}
                        />
                      </div>
                      <div className="mt-1 flex items-center justify-between text-xs text-slate-600 font-medium">
                        <span>{gradedCount} de {activityCount} tasques{adjusted?.calculated ? ` · el càlcul dona ${formatNota(adjusted.calculated.score, 2)}` : ''}</span>
                        <span>
                          {average === null ? 'Pendent' : tone?.levelLabel || (isPass(average) ? 'Aprovat' : 'Suspès')}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Assistència: recompte del curs (abans es passava llista però no se'n treia res) */}
          {(() => {
            const sum = attendanceSummary(student.id, activities, (_s, aid) => studentGradeMap.get(aid)?.value);
            if (sum.days === 0) return null;
            const dates = (list: string[]) => list.map(d => formatDateCa(d, true)).join(', ');
            return (
              <div data-testid="inspector-attendance">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-600 mb-2">Assistència</h4>
                <div className="p-3 rounded-xl border border-slate-200 bg-slate-50/80 space-y-1">
                  <div className="flex items-center gap-4 text-sm">
                    <span><strong className={`tabular-nums ${sum.absences ? 'text-rose-700' : 'text-slate-900'}`}>{sum.absences}</strong> {sum.absences === 1 ? 'falta' : 'faltes'}{sum.excused > 0 && <span className="text-slate-600"> ({sum.excused} {sum.excused === 1 ? 'justificada' : 'justificades'})</span>}</span>
                    <span><strong className={`tabular-nums ${sum.lates ? 'text-amber-700' : 'text-slate-900'}`}>{sum.lates}</strong> {sum.lates === 1 ? 'retard' : 'retards'}</span>
                    <span className="ml-auto text-xs text-slate-600">de {sum.days} {sum.days === 1 ? 'dia' : 'dies'}</span>
                  </div>
                  {sum.absenceDates.length > 0 && <p className="text-xs text-slate-600">Faltes: {dates(sum.absenceDates)}</p>}
                  {sum.lateDates.length > 0 && <p className="text-xs text-slate-600">Retards: {dates(sum.lateDates)}</p>}
                </div>
              </div>
            );
          })()}

          {icons.length > 0 && (
            <div data-testid="inspector-icons">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-600 mb-2">Icones</h4>
              <ul className="space-y-2">
                {icons.map(({ code, activities: where }) => (
                  <li key={code}>
                    <GradeIconChip code={code} count={where.length} />
                    <p className="text-xs text-slate-600 mt-0.5">{where.map(a => `${a.title} (${formatDateCa(a.date, true)})`).join(', ')}</p>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {gradeNotes.length > 0 && (
            <div data-testid="inspector-grade-notes">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-600 flex items-center gap-1.5 mb-2">
                <PenLine size={14} className="text-amber-600" />
                <span>Observacions de les notes</span>
              </h4>
              <ul className="space-y-1.5">
                {gradeNotes.map(({ activity, note }) => (
                  <li key={activity.id} className="text-xs bg-amber-50/60 border border-amber-200 rounded-lg px-2.5 py-1.5">
                    <span className="font-semibold text-slate-900">{activity.title}</span>
                    <span className="text-slate-500"> · {formatDateCa(activity.date, true)}</span>
                    <p className="text-slate-800 mt-0.5">{note}</p>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* Secció 2: Darreres Qualificacions */}
          <div>
            <div className="flex items-center justify-between mb-3">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-600 flex items-center gap-1.5">
                <Award size={14} className="text-sky-700" />
                <span>Darreres activitats</span>
              </h4>
              <span className="text-xs text-slate-600 font-semibold">
                Últimes {recentActivities.length}
              </span>
            </div>

            <div className="space-y-2">
              {recentActivities.map(({ activity, normScore }) => {
                return (
                  <div
                    key={activity.id}
                    className="flex items-center justify-between p-2.5 bg-white rounded-xl border border-slate-200/80 shadow-2xs hover:border-slate-300 transition"
                  >
                    <div className="min-w-0 pr-2">
                      <div className="text-xs font-bold text-slate-900 truncate" title={activity.title}>
                        {activity.title}
                      </div>
                      <div className="flex items-center gap-2 mt-0.5 text-xs text-slate-600 font-medium">
                        <span>{activity.term}</span>
                        <span>·</span>
                        <span>{formatDateCa(activity.date, true)}</span>
                        <span>·</span>
                        <span>x{activity.weight ?? 1}</span>
                      </div>
                    </div>

                    <div className="shrink-0 text-right">
                      {normScore !== null ? (
                        <span className={`px-2 py-0.5 rounded-lg text-xs tabular-nums font-bold border ${
                          scorer ? scorer.scoreTone(normScore).color : isPass(normScore) ? 'bg-slate-100 text-slate-800 border-slate-300' : 'bg-rose-50 text-rose-800 border-rose-200'
                        }`}>
                          {formatNota(normScore, 2)}
                        </span>
                      ) : (
                        <span className="text-xs text-slate-600 tabular-nums">—</span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Secció 3: Observacions amb data i etiqueta */}
          <StudentObservationsPanel student={student} userEmail={userEmail} />

          {/* Secció 4: Entrevistes amb la família */}
          <StudentSupportSection student={student} areas={getGroupSubjects(group)} />

          <FamilyMeetingsSection student={student} />

          {/* Secció 5: fotos i PDF de l'alumne, i els de les seves notes */}
          <div className="space-y-3">
            <AttachmentsSection owner={{ groupId: group.id, studentId: student.id }} items={student.attachments} group={group} userEmail={userEmail} />
            {gradeFiles.length > 0 && (
              <div data-testid="inspector-grade-files">
                <p className="text-xs font-semibold text-slate-700 mb-1">A les notes</p>
                <ul className="space-y-1">
                  {gradeFiles.map(({ activity, file }) => (
                    <li key={file.id}>
                      <button type="button" onClick={() => setViewing({ activityId: activity.id, file })} className="text-left text-xs text-sky-800 hover:underline">{file.name}</button>
                      <span className="text-xs text-slate-600"> · {activity.title}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
          {viewing && <AttachmentViewer meta={viewing.file} owner={{ groupId: group.id, studentId: student.id, activityId: viewing.activityId }} userEmail={userEmail} onClose={() => setViewing(null)} />}
        </div>

        {/* Drawer Footer Actions */}
        <div className="p-4 border-t border-slate-200/80 bg-slate-50/80 flex items-center justify-between gap-3">
          {onOpenReport && (
            <button
              type="button"
              onClick={() => {
                onOpenReport(student.id);
                onClose();
              }}
              className="flex-1 flex items-center justify-center space-x-1.5 px-3.5 py-2.5 bg-sky-600 hover:bg-sky-700 active:scale-98 text-white rounded-xl text-xs font-bold shadow-xs transition cursor-pointer"
            >
              <FileText size={14} />
              <span>Butlletí per a la família</span>
            </button>
          )}

          <button
            type="button"
            onClick={onClose}
            className="btn btn-secondary btn-sm"
          >
            Tancar
          </button>
        </div>
      </div>
    </ModalOverlay>
  );
};
