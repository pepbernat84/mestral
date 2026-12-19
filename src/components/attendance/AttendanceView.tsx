import React, { useMemo, useState } from 'react';
import { Student, Activity, GradeValue, Group, AttendanceGradeValue } from '../../types/models';
import { StudentAvatar } from '../common/StudentAvatar';
import { Calendar, Check } from '../icons/Icons';
import { EmptyState } from '../common/EmptyState';
import { formatDateCa } from '../../services/calculations/format';
import { attendanceSummary, describeAttendance } from '../../services/attendance/attendance-summary';
import { createActivity, saveGrade } from '../../db/operations';
import { useToast } from '../common/Toast';

import { useStudentNaming } from '../common/StudentNaming';
interface AttendanceViewProps {
  students: Student[];
  activities: Activity[];
  group: Group;
  resolveGradeValue: (studentId: string, activityId: string) => GradeValue | null | undefined;
}

export const AttendanceView: React.FC<AttendanceViewProps> = ({
  students,
  activities,
  group,
  resolveGradeValue,
}) => {
  const { display: nameOf } = useStudentNaming();
  const { success, info } = useToast();

  const attendanceActivities = useMemo(() => {
    return activities
      .filter(a => a.evaluationType === 'ATTENDANCE')
      .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  }, [activities]);

  const localKey = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const hasToday = attendanceActivities.some(a => a.date?.slice(0, 10) === localKey(new Date()));
  /** Al mòbil es veu una sola llista (la taula de dies no hi cap): per defecte, la més recent. */
  const [mobileListId, setMobileListId] = useState<string | null>(null);
  const mobileList = attendanceActivities.find(a => a.id === mobileListId) ?? attendanceActivities[0];

  const STATUSES: { status: AttendanceGradeValue['status']; short: string; label: string; on: string }[] = [
    { status: 'PRESENT', short: '✓', label: 'Present', on: 'bg-white text-emerald-700 border border-emerald-300 shadow-sm' },
    { status: 'ABSENT', short: 'F', label: 'Falta', on: 'bg-rose-600 text-white shadow-sm' },
    { status: 'LATE', short: 'R', label: 'Retard', on: 'bg-amber-400 text-amber-950 shadow-sm' },
    { status: 'EXCUSED', short: 'J', label: 'Justificada', on: 'bg-sky-600 text-white shadow-sm' },
  ];
  /** Recompte de faltes i retards de cada alumne (totes les llistes). */
  const summaryOf = (studentId: string) => attendanceSummary(studentId, activities, resolveGradeValue);
  const statusOf = (studentId: string, activityId: string) =>
    ((resolveGradeValue(studentId, activityId) as AttendanceGradeValue | undefined)?.status) || 'PRESENT';

  const handleCreateToday = async () => {
    const today = new Date();
    const todayStr = today.toLocaleDateString('ca-ES');
    // Data local (toISOString és UTC: de nit podia caure al dia anterior).
    const todayKey = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
    if (attendanceActivities.some(a => a.date?.slice(0, 10) === todayKey)) {
      info('Ja tens la llista d\'avui', 'Marca-hi les faltes i els retards a la primera columna.');
      return;
    }
    const term: Activity['term'] = today.getMonth() >= 8 || today.getMonth() === 0 ? 'T1' : today.getMonth() <= 3 ? 'T2' : 'T3';
    // L'assistència és una activitat amb pes 0: mai entra a la nota final ni a la graella.
    await createActivity(group.id, {
      title: `Assistència ${todayStr}`,
      subject: 'ALTRES',
      date: todayKey,
      term,
      weight: 0,
      evaluationType: 'ATTENDANCE',
    });
    success('Llista creada', `S'ha creat el control d'assistència per avui.`);
  };

  const handleSetStatus = async (studentId: string, activityId: string, status: AttendanceGradeValue['status']) => {
    const val: AttendanceGradeValue = { type: 'ATTENDANCE', status };
    await saveGrade(studentId, activityId, group.id, val);
  };

  return (
    <div className="space-y-4 max-w-5xl mx-auto pb-12 pt-2">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between bg-white p-4 sm:p-5 rounded-2xl border border-slate-200 shadow-2xs gap-3">
        <div className="flex items-start gap-3">
          <span className="flex items-center justify-center w-10 h-10 rounded-xl bg-sky-50 text-sky-700 shrink-0" aria-hidden="true">
            <Calendar className="w-5 h-5" />
          </span>
          <div>
            <h2 className="text-slate-900 font-semibold text-lg leading-tight">Assistència</h2>
            <p className="text-slate-600 text-sm leading-relaxed max-w-xl mt-0.5">
              Per defecte tothom hi és: marca només les faltes, els retards i les justificades.
            </p>
          </div>
        </div>
        {/* Un cop passada la llista d'avui, el botó deixa de cridar l'atenció (abans semblava que encara calia fer-ho) */}
        {hasToday ? (
          <span className="inline-flex items-center gap-1.5 text-sm font-medium text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg px-3 h-9 shrink-0" data-testid="attendance-today-done">
            <Check className="w-4 h-4" aria-hidden="true" /> Llista d'avui creada
          </span>
        ) : (
          <button onClick={handleCreateToday} className="btn btn-primary shrink-0">
            Passar llista avui
          </button>
        )}
      </div>

      {attendanceActivities.length === 0 ? (
        <EmptyState
          icon={<Calendar className="w-7 h-7" />}
          title="Encara no has passat llista"
          description="Crea la llista d'avui: tothom hi surt com a present i només cal marcar qui falta o arriba tard."
          primaryAction={{ label: 'Passar llista avui', onClick: handleCreateToday }}
        />
      ) : (
        <>
        {/* Mòbil: una sola llista, amb botons grans (abans la taula es tallava i la «J» no es veia) */}
        <div className="sm:hidden space-y-2" data-testid="attendance-mobile">
          <label className="flex items-center gap-2 text-sm text-slate-700">
            <span className="shrink-0">Llista del</span>
            <select
              value={mobileList?.id}
              onChange={e => setMobileListId(e.target.value)}
              className="flex-1 min-w-0 h-10 px-3 rounded-lg border border-slate-300 bg-white text-sm font-medium"
            >
              {attendanceActivities.map(a => <option key={a.id} value={a.id}>{formatDateCa(a.date) || a.title}</option>)}
            </select>
          </label>
          <ul className="bg-white rounded-2xl border border-slate-200 divide-y divide-slate-100 overflow-hidden">
            {mobileList && students.map(student => {
              const status = statusOf(student.id, mobileList.id);
              return (
                <li key={student.id} className="p-3 space-y-2">
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="font-semibold text-slate-900 text-sm">{nameOf(student)}</span>
                    <span className="text-xs text-slate-600 text-right">{describeAttendance(summaryOf(student.id))}</span>
                  </div>
                  <div className="grid grid-cols-4 gap-1.5" role="group" aria-label={`Assistència de ${nameOf(student)}`}>
                    {STATUSES.map(st => (
                      <button
                        key={st.status}
                        type="button"
                        onClick={() => handleSetStatus(student.id, mobileList.id, st.status)}
                        aria-pressed={status === st.status}
                        className={`h-11 rounded-lg text-xs font-semibold transition ${status === st.status ? st.on : 'bg-slate-100 text-slate-600'}`}
                      >
                        {st.label}
                      </button>
                    ))}
                  </div>
                </li>
              );
            })}
          </ul>
        </div>

        <div className="hidden sm:block bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden overflow-x-auto relative z-0">
          <table className="w-full text-left border-collapse min-w-max">
            <thead>
              <tr>
                <th className="p-4 bg-slate-50 border-b border-slate-200 font-bold text-slate-700 rounded-tl-2xl min-w-[200px] sticky left-0 z-20 shadow-[1px_0_0_0_#e2e8f0]">Alumne</th>
                <th className="p-4 bg-slate-50 border-b border-slate-200 font-semibold text-slate-700 whitespace-nowrap" title="Faltes (justificades incloses) i retards de totes les llistes">Total</th>
                {attendanceActivities.map(act => (
                  <th key={act.id} className="p-4 bg-slate-50 border-b border-slate-200 text-center font-semibold text-slate-700 whitespace-nowrap" title={act.title}>
                    {formatDateCa(act.date) || act.title}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {students.map(student => (
                <tr key={student.id} className="hover:bg-slate-50/50 transition group">
                  <td className="p-3 sticky left-0 bg-white z-10 border-r border-slate-100 shadow-[1px_0_0_0_#f1f5f9] group-hover:bg-slate-50">
                    <div className="flex items-center space-x-3">
                      <StudentAvatar student={student} size="sm" />
                      <div>
                        <div className="font-bold text-slate-800 text-sm leading-tight">{nameOf(student)}</div>
                      </div>
                    </div>
                  </td>
                  <td className="p-3 text-xs text-slate-700 whitespace-nowrap" data-testid="attendance-total">
                    {(() => {
                      const sum = summaryOf(student.id);
                      return (
                        <span className="tabular-nums" title={describeAttendance(sum)}>
                          <span className={sum.absences > 0 ? 'font-semibold text-rose-700' : ''}>F {sum.absences}</span>
                          {sum.excused > 0 && <span className="text-slate-500"> ({sum.excused} J)</span>}
                          <span className="text-slate-300 mx-1.5" aria-hidden="true">·</span>
                          <span className={sum.lates > 0 ? 'font-semibold text-amber-700' : ''}>R {sum.lates}</span>
                        </span>
                      );
                    })()}
                  </td>
                  {attendanceActivities.map(act => {
                    const grade = resolveGradeValue(student.id, act.id) as AttendanceGradeValue | undefined;
                    const status = grade?.status || 'PRESENT'; // default
                    
                    return (
                      <td key={act.id} className="p-2 align-middle text-center min-w-[170px] bg-white group-hover:bg-slate-50/50">
                        <div className="inline-flex bg-slate-100 rounded-xl p-1 gap-1 shadow-inner">
                          <button 
                            onClick={() => handleSetStatus(student.id, act.id, 'PRESENT')}
                            aria-pressed={status === 'PRESENT'}
                            aria-label={`Present: ${nameOf(student)}`}
                            className={`w-10 h-8 rounded-lg flex items-center justify-center font-bold text-xs transition cursor-pointer ${status === 'PRESENT' ? 'bg-white shadow-sm text-emerald-600 border border-emerald-200' : 'text-slate-500 hover:text-slate-600 hover:bg-slate-200'}`}
                            title="Present"
                          >✓</button>
                          <button 
                            onClick={() => handleSetStatus(student.id, act.id, 'ABSENT')}
                            aria-pressed={status === 'ABSENT'}
                            aria-label={`Falta: ${nameOf(student)}`}
                            className={`w-10 h-8 rounded-lg flex items-center justify-center font-bold text-xs transition cursor-pointer ${status === 'ABSENT' ? 'bg-rose-500 shadow-sm text-white' : 'text-slate-500 hover:text-slate-600 hover:bg-slate-200'}`}
                            title="Falta"
                          >F</button>
                          <button 
                            onClick={() => handleSetStatus(student.id, act.id, 'LATE')}
                            aria-pressed={status === 'LATE'}
                            aria-label={`Retard: ${nameOf(student)}`}
                            className={`w-10 h-8 rounded-lg flex items-center justify-center font-bold text-xs transition cursor-pointer ${status === 'LATE' ? 'bg-amber-400 shadow-sm text-amber-950' : 'text-slate-500 hover:text-slate-600 hover:bg-slate-200'}`}
                            title="Retard"
                          >R</button>
                          <button 
                            onClick={() => handleSetStatus(student.id, act.id, 'EXCUSED')}
                            aria-pressed={status === 'EXCUSED'}
                            aria-label={`Justificada: ${nameOf(student)}`}
                            className={`w-10 h-8 rounded-lg flex items-center justify-center font-bold text-xs transition cursor-pointer ${status === 'EXCUSED' ? 'bg-sky-400 shadow-sm text-sky-950' : 'text-slate-500 hover:text-slate-600 hover:bg-slate-200'}`}
                            title="Justificada"
                          >J</button>
                        </div>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        </>
      )}
    </div>
  );
};
