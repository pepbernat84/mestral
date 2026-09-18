/**
 * src/components/reports/StudentReportModal.tsx
 * Printable Student Evaluation Report Cards for Families (Individual or Whole Class in PDF)
 */

import React, { useState } from 'react';
import { formatNota } from '../../services/calculations/format';
import { ModalOverlay } from '../common/ModalOverlay';
import { scoreToQualitativeLevel } from '../../services/calculations/grade-normalization';
import { GroupScorer } from '../../services/calculations/group-scoring';
import { X, MestralLogo, Printer } from '../icons/Icons';
import { Student, Activity, Grade, Group, SubjectType, getGroupSubjects, getGroupQualitativeLevels, showsQualitativeLevels } from '../../types/models';
import { StudentAvatar } from '../common/StudentAvatar';

interface StudentReportModalProps {
  isOpen: boolean;
  onClose: () => void;
  group: Group;
  students: Student[];
  activities: Activity[];
  grades: Grade[];
  initialStudentId?: string | null;
  initialTerm?: 'ALL' | 'T1' | 'T2' | 'T3';
}

export const StudentReportModal: React.FC<StudentReportModalProps> = ({
  isOpen,
  onClose,
  group,
  students,
  activities,
  grades,
  initialStudentId = null,
  initialTerm = 'T1',
}) => {
  const [selectedStudentId, setSelectedStudentId] = useState<string>(initialStudentId || 'ALL');
  const [selectedTerm, setSelectedTerm] = useState<'ALL' | 'T1' | 'T2' | 'T3'>(initialTerm);
  const [selectedSubject, setSelectedSubject] = useState<string>('ALL');
  const [generalComment, setGeneralComment] = useState<string>(
    'Ha mostrat una actitud positiva i participativa durant aquest trimestre, assolint els objectius competencials programats.'
  );

  if (!isOpen) return null;

  const gradeMap = new Map<string, Grade>();
  grades.forEach(g => {
    if (!g.isDeleted) gradeMap.set(`${g.studentId}_${g.activityId}`, g);
  });

  // Filter activities
  const filteredActivities = activities.filter(a => {
    if (a.isDeleted) return false;
    if (selectedTerm !== 'ALL' && a.term !== selectedTerm) return false;
    if (selectedSubject !== 'ALL' && a.subject !== selectedSubject) return false;
    return true;
  });

  const getSubjectInfo = (subCode?: SubjectType) => {
    return getGroupSubjects(group).find(s => s.code === subCode) || {
      code: 'ALTRES',
      label: 'General / Altres',
      shortLabel: 'General',
      icon: 'folder',
      color: 'bg-slate-100 text-slate-700',
    };
  };

  // Font única del càlcul, compartida amb la graella: el butlletí mostra
  // exactament el que veu el docent al quadern.
  const scorer = new GroupScorer({
    group,
    activities,
    resolveGradeValue: (studentId, activityId) => gradeMap.get(`${studentId}_${activityId}`)?.value,
  });

  const evaluateStudentCalculation = (studentId: string, activity: Activity) =>
    scorer.evaluateCalculated(studentId, activity);

  const calculateStudentFinal = (studentId: string) => {
    const final = scorer.finalScore(studentId, filteredActivities);
    if (!final) return null;
    return {
      score: formatNota(final.score, 2),
      code: final.levelCode,
      label: final.levelLabel,
      color: final.color,
    };
  };

  const studentsToPrint = selectedStudentId === 'ALL'
    ? students
    : students.filter(s => s.id === selectedStudentId);

  const handlePrint = () => {
    window.print();
  };

  return (
    <ModalOverlay onClose={onClose} className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4 print:p-0 print:bg-white">
      <div className="bg-white rounded-3xl shadow-2xl max-w-5xl w-full h-[92vh] flex flex-col overflow-hidden border border-slate-200 print:h-auto print:border-none print:shadow-none print:max-w-none">
        {/* Header - Screen only */}
        <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between bg-slate-50 print:hidden">
          <div className="flex items-center space-x-3">
            <MestralLogo size={36} />
            <div>
              <h3 className="text-base font-bold text-slate-800">Generador de Butlletins d'Avaluació (PDF)</h3>
              <p className="text-[11px] text-slate-500 font-medium">Informes individuals per a reunions de tutoria i famílies</p>
            </div>
          </div>

          <div className="flex items-center space-x-3">
            <button
              type="button"
              onClick={handlePrint}
              className="px-4 py-2 bg-sky-600 hover:bg-sky-700 text-white font-bold text-xs rounded-xl shadow-md transition flex items-center space-x-1.5 cursor-pointer"
            >
              <Printer className="w-4 h-4" /><span>Imprimir / Desar en PDF</span>
            </button>
            <button aria-label="Tancar" onClick={onClose} className="p-1.5 text-slate-500 hover:text-slate-800 rounded-lg cursor-pointer">
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Filter Controls - Screen only */}
        <div className="p-4 border-b border-slate-100 bg-white grid grid-cols-1 sm:grid-cols-4 gap-3 text-xs print:hidden">
          <div>
            <label className="block font-bold text-slate-700 mb-1">Destinatari</label>
            <select
              value={selectedStudentId}
              onChange={e => setSelectedStudentId(e.target.value)}
              className="w-full px-3 py-1.5 border border-slate-300 rounded-xl font-bold bg-white outline-none"
            >
              <option value="ALL">Tota la classe ({students.length} butlletins)</option>
              {students.map(s => (
                <option key={s.id} value={s.id}>{s.fullName}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="block font-bold text-slate-700 mb-1">Trimestre</label>
            <select
              value={selectedTerm}
              onChange={e => setSelectedTerm(e.target.value as any)}
              className="w-full px-3 py-1.5 border border-slate-300 rounded-xl font-bold bg-white outline-none"
            >
              <option value="ALL">Tots els trimestres</option>
              <option value="T1">1r Trimestre (T1)</option>
              <option value="T2">2n Trimestre (T2)</option>
              <option value="T3">3r Trimestre (T3)</option>
            </select>
          </div>

          <div>
            <label className="block font-bold text-slate-700 mb-1">Filtrar per Matèria</label>
            <select
              value={selectedSubject}
              onChange={e => setSelectedSubject(e.target.value)}
              className="w-full px-3 py-1.5 border border-slate-300 rounded-xl font-medium bg-white outline-none"
            >
              <option value="ALL">Totes les matèries</option>
              {getGroupSubjects(group).map(sub => (
                <option key={sub.code} value={sub.code}>{sub.label}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="block font-bold text-slate-700 mb-1">Observació per defecte</label>
            <input
              type="text"
              value={generalComment}
              onChange={e => setGeneralComment(e.target.value)}
              className="w-full px-3 py-1.5 border border-slate-300 rounded-xl text-xs outline-none"
              placeholder="Comentari pedagògic de tutoria..."
            />
          </div>
        </div>

        {/* Printable Report Cards Content */}
        <div className="flex-1 overflow-y-auto p-6 sm:p-8 space-y-12 bg-slate-100/50 print:bg-white print:p-0 print:overflow-visible">
          {studentsToPrint.map((student, sIdx) => {
            const finalGrade = calculateStudentFinal(student.id);

            return (
              <div
                key={student.id}
                className="bg-white p-8 rounded-3xl border border-slate-200 shadow-sm max-w-3xl mx-auto space-y-6 print:border-none print:shadow-none print:p-6 print:rounded-none print:break-after-page print:break-inside-avoid"
                style={{
                  pageBreakAfter: sIdx < studentsToPrint.length - 1 ? 'always' : 'auto',
                  breakInside: 'avoid',
                  pageBreakInside: 'avoid',
                }}
              >
                {/* Official School Header */}
                <div className="flex items-center justify-between border-b-2 border-slate-900 pb-4">
                  <div className="flex items-center space-x-3.5">
                    <MestralLogo size={36} />
                    <div className="space-y-0.5">
                      <h2 className="text-base font-black text-slate-900 uppercase tracking-tight">
                        {group.reportHeader || "Informe d'Avaluació Competencial"}
                      </h2>
                      <p className="text-xs text-slate-600 font-medium">
                        {group.schoolName || 'Centre Escolar'} · {group.name} ({group.academicYear})
                      </p>
                    </div>
                  </div>

                  <div className="text-right">
                    <span className="px-3 py-1 rounded-full text-xs font-bold bg-sky-50 text-sky-900 border border-sky-200">
                      {selectedTerm === 'ALL' ? 'Avaluació Global' : `${selectedTerm} Trimestre`}
                    </span>
                  </div>
                </div>

                {/* Student Profile Card */}
                <div className="flex items-center space-x-4 p-4 rounded-2xl bg-slate-50 border border-slate-200/80">
                  <StudentAvatar student={student} size="lg" />
                  <div className="flex-1">
                    <h3 className="text-base font-black text-slate-900">{student.fullName}</h3>
                    <div className="flex items-center space-x-3 text-xs text-slate-500 font-mono mt-0.5">
                      {student.gestibId && <span>ID: {student.gestibId}</span>}
                      <span>·</span>
                      <span>Grup: {group.name}</span>
                    </div>
                  </div>

                  {finalGrade && (
                    <div className="text-right pl-4 border-l border-slate-200">
                      <div className="text-[11px] uppercase tracking-wider font-bold text-slate-500">Qualificació Final</div>
                      <div className="flex items-center space-x-2 justify-end mt-0.5">
                        <span className="text-lg font-black text-slate-900 font-mono">{finalGrade.score}</span>
                        {finalGrade.code && (
                          <span className={`px-2 py-0.5 rounded text-xs font-black border ${finalGrade.color}`}>
                            {finalGrade.code}
                          </span>
                        )}
                      </div>
                    </div>
                  )}
                </div>

                {/* Activities Breakdown Table */}
                <div className="space-y-2">
                  <h4 className="font-bold text-xs text-slate-800 uppercase tracking-wider">
                    Activitats i Tasques Avaluades ({filteredActivities.length})
                  </h4>

                  <div className="border border-slate-200 rounded-2xl overflow-hidden text-xs">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="bg-slate-100 text-slate-700 font-bold border-b border-slate-200">
                          <th className="p-2.5">Àrea / Matèria</th>
                          <th className="p-2.5">Tasca / Activitat</th>
                          <th className="p-2.5 text-center">Data</th>
                          <th className="p-2.5 text-center">Pes</th>
                          <th className="p-2.5 text-right">Qualificació</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {filteredActivities.length === 0 ? (
                          <tr>
                            <td colSpan={5} className="p-4 text-center text-slate-500">
                              No hi ha activitats registrades per a aquests criteris.
                            </td>
                          </tr>
                        ) : (
                          filteredActivities.map(act => {
                            const sub = getSubjectInfo(act.subject);
                            const grade = gradeMap.get(`${student.id}_${act.id}`);
                            const val = grade?.value;

                            return (
                              <tr key={act.id} className="hover:bg-slate-50/60">
                                <td className="p-2.5 font-semibold text-slate-700">
                                  <span className="inline-flex items-center space-x-1">
                                    <span>{sub.shortLabel}</span>
                                  </span>
                                </td>
                                <td className="p-2.5 font-bold text-slate-900">
                                  <div className="flex items-center space-x-1.5">
                                    <span>{act.title}</span>
                                    {act.evaluationType === 'CALCULATED' && (
                                      <span className="px-1.5 py-0.2 bg-cyan-100 text-cyan-800 border border-cyan-200 rounded font-mono font-black text-[11px]">
                                        calculada
                                      </span>
                                    )}
                                  </div>
                                </td>
                                <td className="p-2.5 text-center text-slate-500 text-[11px]">
                                  {act.date}
                                </td>
                                <td className="p-2.5 text-center text-slate-600 font-bold">
                                  x{(act.weight !== undefined && act.weight !== null) ? act.weight : 1}
                                </td>
                                <td className="p-2.5 text-right font-mono font-bold">
                                  {act.evaluationType === 'CALCULATED' ? (() => {
                                    const calc = evaluateStudentCalculation(student.id, act);
                                    const decimals = act.config?.calculatedConfig?.decimalPlaces ?? 2;
                                    if (calc.score === null) {
                                      return <span className="text-slate-500 font-mono">-</span>;
                                    }
                                    const levelBadge = showsQualitativeLevels(group)
                                      ? scoreToQualitativeLevel(calc.score, getGroupQualitativeLevels(group))
                                      : null;

                                    return (
                                      <div className="inline-flex items-center space-x-1.5 bg-cyan-50 text-cyan-950 px-2 py-0.5 rounded border border-cyan-200 font-mono">
                                        <span>{formatNota(calc.score, decimals)}</span>
                                        {levelBadge && (
                                          <span className={`px-1 py-0.2 rounded text-[11px] font-black border ${levelBadge.color || 'bg-slate-100 text-slate-800 border-slate-300'}`}>
                                            {levelBadge.code}
                                          </span>
                                        )}
                                      </div>
                                    );
                                  })() : (
                                    <>
                                      {val?.type === 'NUMERIC' && (
                                        <span className="text-blue-900 bg-blue-50 px-2 py-0.5 rounded border border-blue-200">
                                          {val.score} / {val.maxScore || 10}
                                        </span>
                                      )}
                                      {val?.type === 'QUALITATIVE' && (() => {
                                        const actLevels = act.config?.qualitativeConfig?.allowedLevels || getGroupQualitativeLevels(group);
                                        const matchedLvl = actLevels.find(l => l.code === val.level);
                                        return (
                                          <span className={`px-2 py-0.5 rounded text-[11px] font-black border ${matchedLvl?.color || 'bg-slate-100 text-slate-800 border-slate-300'}`}>
                                            {val.level} ({val.label || matchedLvl?.label || val.level})
                                          </span>
                                        );
                                      })()}
                                      {val?.type === 'RUBRIC' && (
                                        <span className="text-sky-900 bg-sky-50 px-2 py-0.5 rounded border border-sky-200">
                                          {val.percentage}% ({val.totalScore}/{val.maxTotalScore}p)
                                        </span>
                                      )}
                                      {!val && <span className="text-slate-400">-</span>}
                                    </>
                                  )}
                                </td>
                              </tr>
                            );
                          })
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* Teacher Pedagogical Comments */}
                <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-1.5">
                  <span className="block font-bold text-xs text-slate-800 uppercase tracking-wider">
                    Observacions Pedagògiques de la Tutoria
                  </span>
                  <p className="text-xs text-slate-700 leading-relaxed italic">
                    "{generalComment}"
                  </p>
                </div>

                {/* Signatures Block */}
                <div className="grid grid-cols-2 gap-8 pt-6 border-t border-slate-200 text-center text-xs">
                  <div className="space-y-8">
                    <span className="font-bold text-slate-700">Signatura del Tutor / Tutora</span>
                    <div className="border-b border-dashed border-slate-400 w-3/4 mx-auto"></div>
                  </div>
                  <div className="space-y-8">
                    <span className="font-bold text-slate-700">Signatura del Pare / Mare / Tutor Legal</span>
                    <div className="border-b border-dashed border-slate-400 w-3/4 mx-auto"></div>
                  </div>
                </div>

                {/* Footer Brand Note */}
                <div className="pt-2 text-center text-[11px] text-slate-600 font-semibold">
                  Document generat amb Mestral · Quadern Docent
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </ModalOverlay>
  );
};
