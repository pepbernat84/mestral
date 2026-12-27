/**
 * src/components/reports/StudentReportModal.tsx
 * Printable Student Evaluation Report Cards for Families (Individual or Whole Class in PDF)
 */

import { attendanceSummary, describeAttendance } from '../../services/attendance/attendance-summary';
import { isValidLogo } from '../../services/reports/school-logo';
import React, { useRef, useState } from 'react';
import { AutosaveTextarea, AutosaveTextareaHandle } from '../common/AutosaveTextarea';
import { PhrasePicker } from './PhrasePicker';
import { PhraseBankModal } from './PhraseBankModal';
import { appendPhrase } from '../../services/reports/comment-phrases';
import { ReportTerm, previousReportComment, reportCommentFor, withReportComment } from '../../services/reports/report-comments';
import { printCurrentPage } from '../../services/native/platform';
import { formatNota } from '../../services/calculations/format';
import { ModalOverlay } from '../common/ModalOverlay';
import { ModalHeader } from '../common/ModalHeader';
import { GroupScorer } from '../../services/calculations/group-scoring';
import { adjustedGradesOf } from '../../services/grades/adjusted-grades';
import { MestralLogo, Printer, FileText, ChevronDown } from '../icons/Icons';
import { Student, Activity, Grade, Group, SubjectType, CommentPhrase, getGroupSubjects, getActivityLevels, getStoredAppSettings, showsGlobalAverageInReport } from '../../types/models';
import { nativeDb, useNativeLiveQuery } from '../../db/native-db';
import { termForDate } from '../../services/academic-year';
import { StudentAvatar } from '../common/StudentAvatar';
import { activityAreas, isInArea } from '../../services/calculations/activity-areas';

import { useStudentNaming } from '../common/StudentNaming';
import { gradeMark, markLabel } from '../../services/grades/grade-marks';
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
  initialTerm = termForDate(),
}) => {
  const { display: nameOf } = useStudentNaming();
  /** Nom del docent (signatura) i del centre, si la classe no en té (Configuració de l'app). */
  const [appSettings] = useState(getStoredAppSettings);
  const [selectedStudentId, setSelectedStudentId] = useState<string>(initialStudentId || 'ALL');
  const [selectedTerm, setSelectedTerm] = useState<'ALL' | 'T1' | 'T2' | 'T3'>(initialTerm);
  const [selectedSubject, setSelectedSubject] = useState<string>('ALL');
  const [generalComment, setGeneralComment] = useState<string>('');
  // El butlletí per a famílies porta la nota per àrea; el detall d'activitats
  // (amb dates i fórmules) és opcional, per a la reunió amb la família.
  const [includeDetail, setIncludeDetail] = useState(false);
  // Les observacions de les notes («ha copiat», «prova adaptada»…) poden ser
  // notes internes del docent:
  // només surten al butlletí si es demana expressament.
  const [includeFeedback, setIncludeFeedback] = useState(false);
  /** Recompte de faltes i retards del trimestre (només surt si s'ha passat llista). */
  const [includeAttendance, setIncludeAttendance] = useState(true);
  // Es desa mentre s'escriu i en tancar (AutosaveTextarea): abans, tancar amb Esc
  // perdia l'observació. Es llegeix l'alumne de la base de dades en el moment de
  // desar per no trepitjar cap altre camp que hagi canviat mentrestant.
  // Banc de frases per als comentaris (el del docent, no de la classe)
  const phrases = useNativeLiveQuery(async () => {
    const list = await nativeDb.getAll<CommentPhrase>('comment_phrases');
    return list.filter(p => !p.isDeleted);
  }, []) ?? [];
  const [isPhraseBankOpen, setIsPhraseBankOpen] = useState(false);
  /** Al mòbil, les opcions del butlletí plegades (abans de qualsevol `return`: ordre dels hooks). */
  const [optionsOpen, setOptionsOpen] = useState(false);
  const commentRefs = useRef<Record<string, AutosaveTextareaHandle | null>>({});

  const saveReportComment = async (studentId: string, term: ReportTerm, text: string) => {
    await nativeDb.update<Student>('students', studentId, current =>
      reportCommentFor(current, term) === text.trim() ? null : withReportComment(current, term, text.trim()));
  };

  if (!isOpen) return null;

  const gradeMap = new Map<string, Grade>();
  grades.forEach(g => {
    if (!g.isDeleted) gradeMap.set(`${g.studentId}_${g.activityId}`, g);
  });

  // Filter activities
  const filteredActivities = activities.filter(a => {
    if (a.isDeleted) return false;
    if (selectedTerm !== 'ALL' && a.term !== selectedTerm) return false;
    if (selectedSubject !== 'ALL' && !isInArea(a, selectedSubject)) return false;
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
    term: selectedTerm,
    adjusted: adjustedGradesOf(students),
    resolveGradeValue: (studentId, activityId) => gradeMap.get(`${studentId}_${activityId}`)?.value,
  });

  const evaluateStudentCalculation = (studentId: string, activity: Activity) =>
    scorer.evaluateCalculated(studentId, activity);

  const calculateStudentFinal = (studentId: string) => {
    // Butlletí d'una sola àrea: la nota d'aquella àrea (abans hi entraven les notes
    // rebudes d'especialistes d'altres àrees)
    const final = selectedSubject === 'ALL'
      ? scorer.finalScore(studentId, filteredActivities)
      : scorer.areaScore(studentId, filteredActivities, selectedSubject);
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

  const termLabel = { ALL: 'Curs complet', T1: '1r trimestre', T2: '2n trimestre', T3: '3r trimestre' }[selectedTerm];

  /** Nota final de cada àrea amb activitats avaluables al filtre (la que va al GestIB). */
  const subjectFinals = (studentId: string) => {
    const evaluable = filteredActivities.filter(a => a.evaluationType !== 'ATTENDANCE');
    // També les àrees amb nota rebuda d'un especialista (sense activitats aquí)
    const received = scorer.receivedAreas().filter(a => selectedSubject === 'ALL' || a === selectedSubject);
    const present = new Set([...evaluable.flatMap(a => activityAreas(a)), ...received]);
    return getGroupSubjects(group)
      .filter(sub => present.has(sub.code))
      .map(sub => ({ subject: sub, final: scorer.areaScore(studentId, evaluable, sub.code) }));
  };

  const formatDate = (iso: string) => {
    const d = new Date(iso);
    return isNaN(d.getTime()) ? iso : d.toLocaleDateString('ca-ES', { day: '2-digit', month: '2-digit', year: 'numeric' });
  };

  const handlePrint = () => {
    printCurrentPage().catch(err => console.error('[Butlletins] Error en imprimir:', err));
  };

  return (
    <ModalOverlay onClose={onClose} className="print-report fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4 print:static print:block print:p-0 print:bg-white print:backdrop-blur-none">
      <div className="bg-white rounded-2xl shadow-2xl max-w-5xl w-full h-[92vh] flex flex-col overflow-hidden border border-slate-200 print:block print:h-auto print:overflow-visible print:rounded-none print:border-none print:shadow-none print:max-w-none">
        {/* Header - Screen only */}
        <ModalHeader
          className="print:hidden"
          icon={FileText}
          title="Butlletins per a famílies"
          subtitle="Nota per àrea i observació de la tutoria. Imprimeix o desa en PDF."
          onClose={onClose}
          actions={
            <button type="button" onClick={handlePrint} className="btn btn-primary btn-sm mr-1">
              <Printer className="w-4 h-4" /><span className="hidden sm:inline">Imprimir o desar en PDF</span><span className="sm:hidden">Imprimir</span>
            </button>
          }
        />

        {/* Filter Controls - Screen only */}
        {/* Al mòbil, les opcions plegades: abans ocupaven mitja pantalla i la vista prèvia quedava en una franja */}
        <button
          type="button"
          onClick={() => setOptionsOpen(v => !v)}
          aria-expanded={optionsOpen}
          className="sm:hidden flex items-center justify-between w-full px-4 h-11 border-b border-slate-100 bg-white text-sm font-medium text-slate-800 print:hidden"
        >
          <span>Opcions del butlletí</span>
          <ChevronDown className={`w-4 h-4 text-slate-500 transition-transform ${optionsOpen ? 'rotate-180' : ''}`} aria-hidden="true" />
        </button>
        <div className={`${optionsOpen ? 'grid' : 'hidden'} sm:grid p-4 border-b border-slate-100 bg-white grid-cols-1 sm:grid-cols-4 gap-3 text-xs print:hidden`}>
          <div>
            <label className="block font-bold text-slate-700 mb-1">Destinatari</label>
            <select
              value={selectedStudentId}
              onChange={e => setSelectedStudentId(e.target.value)}
              className="w-full px-3 py-1.5 border border-slate-300 rounded-xl font-bold bg-white outline-none"
            >
              <option value="ALL">Tota la classe ({students.length} butlletins)</option>
              {students.map(s => (
                <option key={s.id} value={s.id}>{nameOf(s)}</option>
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
            <label className="block font-bold text-slate-700 mb-1">Matèria</label>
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
            <label className="block font-bold text-slate-700 mb-1">Observació comuna (si un alumne no en té de pròpia)</label>
            <input
              type="text"
              value={generalComment}
              onChange={e => setGeneralComment(e.target.value)}
              className="w-full px-3 py-1.5 border border-slate-300 rounded-xl text-xs outline-none"
              placeholder="Ex: Bon trimestre. Cal continuar amb l'hàbit de lectura diària."
            />
            <label className="mt-2 flex items-center gap-2 text-xs text-slate-600 cursor-pointer">
              <input type="checkbox" checked={includeDetail} onChange={e => setIncludeDetail(e.target.checked)} />
              Incloure el detall d'activitats
            </label>
            <label className="mt-1 flex items-center gap-2 text-xs text-slate-600 cursor-pointer">
              <input type="checkbox" checked={includeFeedback} onChange={e => setIncludeFeedback(e.target.checked)} />
              Incloure les observacions de les notes
            </label>
            <label className="mt-1 flex items-center gap-2 text-xs text-slate-600 cursor-pointer">
              <input type="checkbox" checked={includeAttendance} onChange={e => setIncludeAttendance(e.target.checked)} />
              Incloure l'assistència (faltes i retards)
            </label>
          </div>
        </div>

        {/* Printable Report Cards Content */}
        <div className="flex-1 overflow-y-auto p-6 sm:p-8 space-y-12 bg-slate-100/50 print:bg-white print:p-0 print:overflow-visible print:space-y-0">
          {studentsToPrint.map((student, sIdx) => {
            const finalGrade = calculateStudentFinal(student.id);
            const bySubject = subjectFinals(student.id);

            return (
              <div
                key={student.id}
                data-theme="light"
                className="report-sheet bg-white p-4 sm:p-8 rounded-2xl border border-slate-200 shadow-sm max-w-3xl mx-auto space-y-6 print:border-none print:shadow-none print:p-6 print:rounded-none print:break-after-page print:break-inside-avoid print:max-w-none print:flex print:flex-col print:space-y-0 print:gap-5 print:min-h-[268mm] print:text-[10.5pt]"
                style={{
                  pageBreakAfter: sIdx < studentsToPrint.length - 1 ? 'always' : 'auto',
                  breakInside: 'avoid',
                  pageBreakInside: 'avoid',
                }}
              >
                {/* Capçalera del centre */}
                <div className="flex items-center justify-between border-b-2 border-slate-900 pb-4">
                  <div className="flex items-center space-x-3.5">
                    {/* El logotip del centre, si en té (Ajustos de la classe); si no, el de Mestral */}
                    {isValidLogo(group.schoolLogo)
                      ? <img src={group.schoolLogo} alt={group.schoolName ? `Logotip de ${group.schoolName}` : 'Logotip del centre'} data-testid="report-school-logo" className="h-12 w-auto max-w-[10rem] object-contain print:h-[16mm] print:max-w-[45mm]" />
                      : <MestralLogo size={36} />}
                    <div className="space-y-0.5">
                      <h2 className="text-base font-bold text-slate-900 tracking-tight">
                        {group.reportHeader || 'Butlletí de notes'}
                      </h2>
                      <p className="text-xs text-slate-600">
                        {[group.schoolName || appSettings.defaultSchoolName, group.name, `Curs ${group.academicYear}`].filter(Boolean).join(' · ')}
                      </p>
                    </div>
                  </div>
                  <div className="text-right text-xs font-semibold text-slate-700">
                    {termLabel}
                  </div>
                </div>

                {/* Alumne */}
                <div className="flex items-center space-x-4 p-4 rounded-2xl bg-slate-50 border border-slate-200/80 print:p-0 print:bg-transparent print:border-0 print:rounded-none print:space-x-0">
                  <span className="print:hidden"><StudentAvatar student={student} size="lg" /></span>
                  <div className="flex-1">
                    <h3 className="text-base font-bold text-slate-900 print:text-[14pt]">{nameOf(student)}</h3>
                    <p className="text-xs text-slate-500 mt-0.5">{group.name}</p>
                  </div>
                  {finalGrade && selectedSubject === 'ALL' && bySubject.length > 1 && showsGlobalAverageInReport(group) && (
                    <div className="text-right pl-4 border-l border-slate-200 print:border-slate-400">
                      <div className="text-xs uppercase tracking-wider font-medium text-slate-500">Mitjana global</div>
                      <div className="text-lg font-bold text-slate-900 tabular-nums mt-0.5">{finalGrade.score}</div>
                    </div>
                  )}
                </div>

                {/* Notes per àrea: el que la família necessita */}
                <div className="space-y-2">
                  <h4 className="font-semibold text-xs text-slate-800 uppercase tracking-wider">Qualificacions per àrea</h4>
                  <div className="border border-slate-200 rounded-2xl overflow-hidden text-xs print:text-[10pt] print:rounded-none print:border-slate-400">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="bg-slate-100 text-slate-700 font-semibold border-b border-slate-200 print:bg-transparent print:text-slate-900 print:border-slate-400">
                          <th className="p-2.5">Àrea</th>
                          <th className="p-2.5 text-right">Qualificació</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 print:divide-slate-300">
                        {bySubject.length === 0 ? (
                          <tr><td colSpan={2} className="p-4 text-center text-slate-500">Sense qualificacions en aquest període.</td></tr>
                        ) : (
                          bySubject.map(({ subject: sub, final }) => (
                            <tr key={sub.code}>
                              <td className="p-2.5 font-medium text-slate-800">{sub.label}</td>
                              <td className="p-2.5 text-right">
                                {final ? (
                                  <span className="inline-flex items-center gap-2">
                                    <span className="font-semibold tabular-nums">{formatNota(final.score, 2)}</span>
                                    {final.levelCode && (
                                      <span className={`px-2 py-0.5 rounded text-xs font-bold border ${final.color} print:bg-transparent print:border-0 print:px-0 print:text-slate-900 print:text-[10pt]`}>
                                        {final.levelCode} · {final.levelLabel}
                                      </span>
                                    )}
                                  </span>
                                ) : (
                                  <span className="text-slate-500">Sense nota</span>
                                )}
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* Assistència del període: només si s'ha passat llista */}
                {includeAttendance && (() => {
                  const sum = attendanceSummary(student.id, activities, (sid, aid) => gradeMap.get(`${sid}_${aid}`)?.value, selectedTerm);
                  if (sum.days === 0) return null;
                  return (
                    <div className="text-xs print:text-[10pt] text-slate-800" data-testid="report-attendance">
                      <span className="font-semibold uppercase tracking-wider text-slate-800">Assistència</span>
                      <span className="ml-2">{describeAttendance(sum)}</span>
                      <span className="text-slate-500"> · {sum.days} {sum.days === 1 ? 'dia registrat' : 'dies registrats'}</span>
                    </div>
                  );
                })()}

                {/* Detall d'activitats (opcional) */}
                {includeDetail && (
                  <div className="space-y-2">
                    <h4 className="font-semibold text-xs text-slate-800 uppercase tracking-wider">Detall d'activitats</h4>
                    <div className="border border-slate-200 rounded-2xl overflow-hidden text-xs print:text-[10pt] print:rounded-none print:border-slate-400">
                      <table className="w-full text-left border-collapse">
                        <thead>
                          <tr className="bg-slate-100 text-slate-700 font-semibold border-b border-slate-200 print:bg-transparent print:text-slate-900 print:border-slate-400">
                            <th className="p-2.5">Àrea</th>
                            <th className="p-2.5">Activitat</th>
                            <th className="p-2.5 text-center">Data</th>
                            <th className="p-2.5 text-right">Qualificació</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 print:divide-slate-300">
                          {filteredActivities
                            .filter(act => act.evaluationType !== 'ATTENDANCE')
                            .map(act => {
                              const sub = getSubjectInfo(act.subject);
                              const gradeRec = gradeMap.get(`${student.id}_${act.id}`);
                              const val = gradeRec?.value;
                              const note = includeFeedback ? gradeRec?.feedback?.trim() : undefined;
                              const calc = act.evaluationType === 'CALCULATED' ? evaluateStudentCalculation(student.id, act) : null;
                              // Activitats sense nota: no surten al butlletí (un guió no diu res a la família).
                              if (!val && (calc === null || calc.score === null)) return null;
                              return (
                                <React.Fragment key={act.id}>
                                <tr>
                                  <td className="p-2.5 text-slate-700">{sub.shortLabel}</td>
                                  <td className="p-2.5 font-medium text-slate-900">{act.title}</td>
                                  <td className="p-2.5 text-center text-slate-500">{formatDate(act.date)}</td>
                                  <td className="p-2.5 text-right font-semibold tabular-nums">
                                    {calc ? formatNota(calc.score, act.config?.calculatedConfig?.decimalPlaces ?? 2) : null}
                                    {gradeMark(val) && markLabel(gradeMark(val)!)}
                                    {val?.type === 'NUMERIC' && !gradeMark(val) && formatNota(val.score, 2)}
                                    {val?.type === 'QUALITATIVE' && !gradeMark(val) && (() => {
                                      const actLevels = getActivityLevels(act, group);
                                      const matched = actLevels.find(l => l.code === val.level);
                                      const name = val.label || matched?.label || '';
                                      // Escales pròpies (Sí / No / A vegades): només el nom
                                      return ['AE', 'AN', 'AS', 'NA'].includes(val.level) ? `${val.level} · ${name}` : (name || val.level);
                                    })()}
                                    {val?.type === 'RUBRIC' && `${formatNota(val.maxTotalScore > 0 ? (val.totalScore / val.maxTotalScore) * 10 : val.percentage / 10, 2)} (${Math.round(val.percentage)} %)`}
                                  </td>
                                </tr>
                                {note && (
                                  // Sense la línia divisòria: l'observació és de l'activitat de dalt
                                  <tr style={{ borderTopWidth: 0 }}>
                                    <td />
                                    <td colSpan={3} className="px-2.5 pb-2.5 pt-0 text-slate-600 italic whitespace-pre-line">{note}</td>
                                  </tr>
                                )}
                                </React.Fragment>
                              );
                            })}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}

                {/* Observacions de les notes sense el detall: una llista curta */}
                {includeFeedback && !includeDetail && (() => {
                  const notes = filteredActivities
                    .filter(act => act.evaluationType !== 'ATTENDANCE')
                    .map(act => ({ act, note: gradeMap.get(`${student.id}_${act.id}`)?.feedback?.trim() }))
                    .filter((x): x is { act: Activity; note: string } => !!x.note);
                  if (notes.length === 0) return null;
                  return (
                    <div className="space-y-1.5" data-testid="report-grade-notes">
                      <h4 className="font-semibold text-xs text-slate-800 uppercase tracking-wider">Observacions de les activitats</h4>
                      <ul className="text-xs print:text-[10pt] text-slate-800 space-y-1">
                        {notes.map(({ act, note }) => (
                          <li key={act.id}><span className="font-medium">{act.title}</span> ({formatDate(act.date)}): <span className="italic text-slate-600">{note}</span></li>
                        ))}
                      </ul>
                    </div>
                  );
                })()}

                {/* Observació de la tutoria: pròpia de l'alumne, editable en pantalla */}
                <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-1.5 print:bg-transparent print:rounded-none print:border-slate-400 print:min-h-[30mm]">
                  <span className="block font-semibold text-xs text-slate-800 uppercase tracking-wider">
                    Observacions de la tutoria
                  </span>
                  <AutosaveTextarea
                    key={`${student.id}-${selectedTerm}`}
                    ref={h => { commentRefs.current[student.id] = h; }}
                    className="print:hidden w-full text-xs text-slate-700 leading-relaxed bg-white border border-slate-200 rounded-xl p-2.5 outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-sky-500"
                    rows={3}
                    value={reportCommentFor(student, selectedTerm)}
                    onSave={text => saveReportComment(student.id, selectedTerm, text)}
                    placeholder={generalComment || `Escriu l'observació d'aquest alumne/a per al ${termLabel.toLowerCase()} (si es deixa buit, s'usa l'observació comuna).`}
                    aria-label={`Observació per a ${nameOf(student)} (${termLabel})`}
                  />
                  <PhrasePicker
                    phrases={phrases}
                    firstName={student.name}
                    context={{
                      levelByArea: Object.fromEntries(bySubject.filter(x => x.final?.levelCode).map(x => [x.subject.code, x.final!.levelCode])),
                      overallLevel: finalGrade?.code ?? undefined,
                    }}
                    onPick={text => commentRefs.current[student.id]?.update(current => appendPhrase(current, text))}
                    onManage={() => setIsPhraseBankOpen(true)}
                  />
                  {(() => {
                    const prev = previousReportComment(student, selectedTerm);
                    return prev ? (
                      <p className="print:hidden text-xs text-slate-500 leading-relaxed">
                        <span className="font-semibold">{prev.term === 'T1' ? '1r' : prev.term === 'T2' ? '2n' : '3r'} trimestre:</span> {prev.text}
                      </p>
                    ) : null;
                  })()}
                  <p className="hidden print:block text-xs text-slate-800 leading-relaxed print:text-[10.5pt] whitespace-pre-line">
                    {reportCommentFor(student, selectedTerm) || generalComment || '—'}
                  </p>
                </div>

                {/* Signatures Block */}
                <div className="grid grid-cols-2 gap-8 pt-6 border-t border-slate-200 text-center text-xs print:!mt-auto print:border-0 print:text-[9.5pt]">
                  <div className="space-y-8 print:space-y-16">
                    <span className="font-bold text-slate-700">Signatura del Tutor / Tutora</span>
                    <div className="border-b border-dashed border-slate-400 w-3/4 mx-auto print:border-solid print:border-slate-500"></div>
                    {appSettings.teacherName.trim() && <p className="!mt-1 text-slate-700">{appSettings.teacherName.trim()}</p>}
                  </div>
                  <div className="space-y-8 print:space-y-16">
                    <span className="font-bold text-slate-700">Signatura del Pare / Mare / Tutor Legal</span>
                    <div className="border-b border-dashed border-slate-400 w-3/4 mx-auto print:border-solid print:border-slate-500"></div>
                  </div>
                </div>

                {/* Footer Brand Note */}
                <div className="pt-2 text-center text-xs text-slate-600 font-semibold print:font-normal print:text-[8pt] print:text-slate-500">
                  Document generat amb Mestral · Quadern Docent
                </div>
              </div>
            );
          })}
        </div>
      </div>
      <PhraseBankModal
        isOpen={isPhraseBankOpen}
        onClose={() => setIsPhraseBankOpen(false)}
        phrases={phrases}
        subjects={getGroupSubjects(group)}
      />
    </ModalOverlay>
  );
};
