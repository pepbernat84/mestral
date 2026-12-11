import React, { useMemo } from 'react';
import { Student, Activity, GradeValue, Group, AttendanceGradeValue } from '../../types/models';
import { StudentAvatar } from '../common/StudentAvatar';
import { Calendar } from '../icons/Icons';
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
      <div className="flex flex-col sm:flex-row sm:items-center justify-between bg-sky-50 p-5 rounded-3xl border border-sky-200/70 shadow-sm gap-4">
        <div className="flex items-start gap-4">
          <Calendar className="w-7 h-7 mt-1 text-sky-700" />
          <div>
            <h2 className="text-sky-950 font-bold text-lg mb-1">Control d'Assistència</h2>
            <p className="text-sky-900 text-sm leading-relaxed max-w-xl">
              Crea una llista d'assistència per avui. Per defecte tothom hi és. Clica el botó de falta o retard per a qui correspongui.
            </p>
          </div>
        </div>
        <button
          onClick={handleCreateToday}
          className="bg-sky-600 hover:bg-sky-700 text-white font-bold py-3 px-6 rounded-2xl shadow-md transition shrink-0 cursor-pointer"
        >
          + Passar Llista Avui
        </button>
      </div>

      {attendanceActivities.length === 0 ? (
        <div className="text-center py-12 bg-white rounded-3xl border border-slate-200 shadow-sm">
          <p className="text-slate-500 font-medium">Encara no hi ha cap registre d'assistència.</p>
        </div>
      ) : (
        <div className="bg-white rounded-3xl border border-slate-200 shadow-sm overflow-hidden overflow-x-auto relative z-0">
          <table className="w-full text-left border-collapse min-w-max">
            <thead>
              <tr>
                <th className="p-4 bg-slate-50 border-b border-slate-200 font-bold text-slate-700 rounded-tl-3xl min-w-[200px] sticky left-0 z-20 shadow-[1px_0_0_0_#e2e8f0]">Alumne</th>
                {attendanceActivities.map(act => (
                  <th key={act.id} className="p-4 bg-slate-50 border-b border-slate-200 text-center font-bold text-slate-700 whitespace-nowrap">
                    {act.title}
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
                  {attendanceActivities.map(act => {
                    const grade = resolveGradeValue(student.id, act.id) as AttendanceGradeValue | undefined;
                    const status = grade?.status || 'PRESENT'; // default
                    
                    return (
                      <td key={act.id} className="p-2 align-middle text-center min-w-[170px] bg-white group-hover:bg-slate-50/50">
                        <div className="inline-flex bg-slate-100 rounded-xl p-1 gap-1 shadow-inner">
                          <button 
                            onClick={() => handleSetStatus(student.id, act.id, 'PRESENT')}
                            className={`w-10 h-8 rounded-lg flex items-center justify-center font-bold text-xs transition cursor-pointer ${status === 'PRESENT' ? 'bg-white shadow-sm text-emerald-600 border border-emerald-200' : 'text-slate-500 hover:text-slate-600 hover:bg-slate-200'}`}
                            title="Present"
                          >✓</button>
                          <button 
                            onClick={() => handleSetStatus(student.id, act.id, 'ABSENT')}
                            className={`w-10 h-8 rounded-lg flex items-center justify-center font-bold text-xs transition cursor-pointer ${status === 'ABSENT' ? 'bg-rose-500 shadow-sm text-white' : 'text-slate-500 hover:text-slate-600 hover:bg-slate-200'}`}
                            title="Falta"
                          >F</button>
                          <button 
                            onClick={() => handleSetStatus(student.id, act.id, 'LATE')}
                            className={`w-10 h-8 rounded-lg flex items-center justify-center font-bold text-xs transition cursor-pointer ${status === 'LATE' ? 'bg-amber-400 shadow-sm text-amber-950' : 'text-slate-500 hover:text-slate-600 hover:bg-slate-200'}`}
                            title="Retard"
                          >R</button>
                          <button 
                            onClick={() => handleSetStatus(student.id, act.id, 'EXCUSED')}
                            className={`w-10 h-8 rounded-lg flex items-center justify-center font-bold text-xs transition cursor-pointer ${status === 'EXCUSED' ? 'bg-sky-400 shadow-sm text-sky-950' : 'text-slate-500 hover:text-slate-600 hover:bg-slate-200'}`}
                            title="Justificat"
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
      )}
    </div>
  );
};
