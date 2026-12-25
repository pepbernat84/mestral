import React, { useMemo, useState } from 'react';
import { RollCallScreen } from './RollCallScreen';
import { Student, Activity, GradeValue, Group, AttendanceGradeValue } from '../../types/models';
import { StudentAvatar } from '../common/StudentAvatar';
import { Calendar, Check } from '../icons/Icons';
import { EmptyState } from '../common/EmptyState';
import { formatDateCa } from '../../services/calculations/format';
import { AttendanceDay, attendanceDayId, attendanceDays, attendanceSummary, dayStatus, describeAttendance } from '../../services/attendance/attendance-summary';
import { createActivity, saveGrade } from '../../db/operations';
import { termForDate } from '../../services/academic-year';
import { todayISO } from '../../services/students/observations';
import { useToast } from '../common/Toast';

import { useStudentNaming } from '../common/StudentNaming';
interface AttendanceViewProps {
  students: Student[];
  activities: Activity[];
  group: Group;
  resolveGradeValue: (studentId: string, activityId: string) => GradeValue | null | undefined;
  userEmail?: string;
}

export const AttendanceView: React.FC<AttendanceViewProps> = ({
  students,
  activities,
  group,
  resolveGradeValue,
  userEmail,
}) => {
  const { display: nameOf } = useStudentNaming();
  const { error: toastError } = useToast();

  /**
   * Un dia = una columna. Si un dia té dues llistes (creades a dos dispositius
   * abans de la v1.54), es veuen com una de sola i s'escriu a totes dues.
   */
  const days = useMemo(() => attendanceDays(activities).reverse(), [activities]);

  const todayDay = days.find(d => d.date === todayISO());
  const hasToday = !!todayDay;
  /** Al mòbil es veu una sola llista (la taula de dies no hi cap): per defecte, la més recent. */
  const [mobileDate, setMobileDate] = useState<string | null>(null);
  const mobileDay = days.find(d => d.date === mobileDate) ?? days[0];
  /** Pantalla completa per passar llista (d'avui). */
  const [rollOpen, setRollOpen] = useState(false);

  const STATUSES: { status: AttendanceGradeValue['status']; short: string; label: string; on: string }[] = [
    { status: 'PRESENT', short: '✓', label: 'Present', on: 'bg-white text-emerald-700 border border-emerald-300 shadow-sm' },
    { status: 'ABSENT', short: 'F', label: 'Falta', on: 'bg-rose-600 text-white shadow-sm' },
    { status: 'LATE', short: 'R', label: 'Retard', on: 'bg-amber-400 text-amber-950 shadow-sm' },
    { status: 'EXCUSED', short: 'J', label: 'Justificada', on: 'bg-sky-600 text-white shadow-sm' },
  ];
  /** Recompte de faltes i retards de cada alumne (totes les llistes). */
  const summaryOf = (studentId: string) => attendanceSummary(studentId, activities, resolveGradeValue);
  const statusOf = (studentId: string, day: AttendanceDay) => dayStatus(studentId, day, resolveGradeValue);

  const handleCreateToday = async () => {
    // Data local (toISOString és UTC: de nit podia caure al dia anterior).
    const todayKey = todayISO();
    if (days.some(d => d.date === todayKey)) {
      setRollOpen(true);
      return;
    }
    // L'assistència és una activitat amb pes 0: mai entra a la nota final ni a la graella.
    try {
      await createActivity(group.id, {
        title: `Assistència ${new Date().toLocaleDateString('ca-ES')}`,
        subject: 'ALTRES',
        date: todayKey,
        term: termForDate(todayKey),
        weight: 0,
        evaluationType: 'ATTENDANCE',
      }, attendanceDayId(group.id, todayKey)); // id del dia: dos dispositius no en fan dues
    } catch (err: any) {
      toastError('No s\'ha pogut crear la llista d\'avui', err?.message);
      return;
    }
    // Sense avís: la pantalla completa ja ho diu (i un avís hi quedaria a sota)
    setRollOpen(true);
  };

  /** Desa l'estat d'un alumne un dia (a totes les llistes del dia, si n'hi ha de duplicades). */
  const handleSetStatus = async (studentId: string, day: AttendanceDay, status: AttendanceGradeValue['status']) => {
    const val: AttendanceGradeValue = { type: 'ATTENDANCE', status };
    try {
      for (const list of day.lists) await saveGrade(studentId, list.id, group.id, val, undefined, userEmail);
    } catch (err: any) {
      toastError('L\'assistència NO s\'ha desat', `${err?.message ?? 'Error desconegut'}. Torna-ho a provar.`);
    }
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
          <div className="flex items-center gap-2 shrink-0">
            <span className="inline-flex items-center gap-1.5 text-sm font-medium text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg px-3 h-9" data-testid="attendance-today-done">
              <Check className="w-4 h-4" aria-hidden="true" /> Llista d'avui creada
            </span>
            <button type="button" onClick={() => setRollOpen(true)} className="btn btn-secondary">Pantalla completa</button>
          </div>
        ) : (
          <button onClick={handleCreateToday} className="btn btn-primary shrink-0">
            Passar llista avui
          </button>
        )}
      </div>

      {rollOpen && todayDay && (
        <RollCallScreen
          dateLabel={new Date().toLocaleDateString('ca-ES', { weekday: 'long', day: 'numeric', month: 'long' })}
          students={students}
          nameOf={nameOf}
          statusOf={id => statusOf(id, todayDay)}
          onSet={(id, status) => { handleSetStatus(id, todayDay, status); }}
          onClose={() => setRollOpen(false)}
        />
      )}

      {days.length === 0 ? (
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
              value={mobileDay?.date}
              onChange={e => setMobileDate(e.target.value)}
              className="flex-1 min-w-0 h-10 px-3 rounded-lg border border-slate-300 bg-white text-sm font-medium"
            >
              {days.map(d => <option key={d.date} value={d.date}>{formatDateCa(d.date) || d.primary.title}</option>)}
            </select>
          </label>
          <ul className="bg-white rounded-2xl border border-slate-200 divide-y divide-slate-100 overflow-hidden">
            {mobileDay && students.map(student => {
              const status = statusOf(student.id, mobileDay);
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
                        onClick={() => handleSetStatus(student.id, mobileDay, st.status)}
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
                {days.map(day => (
                  <th key={day.date} className="p-4 bg-slate-50 border-b border-slate-200 text-center font-semibold text-slate-700 whitespace-nowrap" title={day.primary.title}>
                    {formatDateCa(day.date) || day.primary.title}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {students.map(student => (
                <tr key={student.id} className="hover:bg-slate-50/50 transition group">
                  <td className="p-3 sticky left-0 bg-white z-10 border-r border-slate-100 shadow-[1px_0_0_0_rgb(var(--border-slate-100))] group-hover:bg-slate-50">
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
                  {days.map(act => {
                    const status = statusOf(student.id, act);
                    return (
                      <td key={act.date} className="p-2 align-middle text-center min-w-[170px] bg-white group-hover:bg-slate-50/50">
                        <div className="inline-flex bg-slate-100 rounded-xl p-1 gap-1 shadow-inner">
                          <button 
                            onClick={() => handleSetStatus(student.id, act, 'PRESENT')}
                            aria-pressed={status === 'PRESENT'}
                            aria-label={`Present: ${nameOf(student)}`}
                            className={`w-10 h-8 rounded-lg flex items-center justify-center font-bold text-xs transition cursor-pointer ${status === 'PRESENT' ? 'bg-white shadow-sm text-emerald-600 border border-emerald-200' : 'text-slate-500 hover:text-slate-600 hover:bg-slate-200'}`}
                            title="Present"
                          >✓</button>
                          <button 
                            onClick={() => handleSetStatus(student.id, act, 'ABSENT')}
                            aria-pressed={status === 'ABSENT'}
                            aria-label={`Falta: ${nameOf(student)}`}
                            className={`w-10 h-8 rounded-lg flex items-center justify-center font-bold text-xs transition cursor-pointer ${status === 'ABSENT' ? 'bg-rose-500 shadow-sm text-white' : 'text-slate-500 hover:text-slate-600 hover:bg-slate-200'}`}
                            title="Falta"
                          >F</button>
                          <button 
                            onClick={() => handleSetStatus(student.id, act, 'LATE')}
                            aria-pressed={status === 'LATE'}
                            aria-label={`Retard: ${nameOf(student)}`}
                            className={`w-10 h-8 rounded-lg flex items-center justify-center font-bold text-xs transition cursor-pointer ${status === 'LATE' ? 'bg-amber-400 shadow-sm text-amber-950' : 'text-slate-500 hover:text-slate-600 hover:bg-slate-200'}`}
                            title="Retard"
                          >R</button>
                          <button 
                            onClick={() => handleSetStatus(student.id, act, 'EXCUSED')}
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
