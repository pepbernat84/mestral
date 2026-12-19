/**
 * src/services/attendance/attendance-summary.ts
 *
 * Recompte de l'assistència d'un alumne (lògica pura): faltes, de les quals
 * justificades, i retards, sobre els dies que s'ha passat llista.
 *
 * Cada llista d'assistència és una activitat de tipus ATTENDANCE (pes 0) i la
 * nota de cada alumne és el seu estat. Un alumne sense nota en una llista hi
 * era (la llista es crea amb tothom present i només es marquen les excepcions).
 *
 * «Justificada» (EXCUSED) és una falta justificada: compta com a falta, i es diu
 * quantes ho són. Abans l'assistència es passava però no se'n treia res.
 */

import type { Activity, AttendanceGradeValue, GradeValue } from '../../types/models';

export interface AttendanceSummary {
  /** Dies (llistes) que compten. */
  days: number;
  /** Faltes, justificades incloses. */
  absences: number;
  /** De les faltes, quantes són justificades. */
  excused: number;
  lates: number;
  /** Les dates de cada falta i retard (aaaa-mm-dd), per a la fitxa. */
  absenceDates: string[];
  lateDates: string[];
}

export type TermFilter = 'ALL' | 'T1' | 'T2' | 'T3';

/** Les llistes d'assistència (no esborrades), del trimestre si se'n tria un, de més antiga a més recent. */
export function attendanceLists(activities: Activity[], term: TermFilter = 'ALL'): Activity[] {
  return activities
    .filter(a => !a.isDeleted && a.evaluationType === 'ATTENDANCE' && (term === 'ALL' || a.term === term))
    .sort((a, b) => (a.date || '').localeCompare(b.date || ''));
}

export function attendanceStatus(value: GradeValue | null | undefined): AttendanceGradeValue['status'] {
  return value?.type === 'ATTENDANCE' && value.status ? value.status : 'PRESENT';
}

/**
 * Id de la llista d'un dia: el mateix a tots els dispositius. Si dos
 * dispositius passen llista el mateix dia abans de sincronitzar, creen LA
 * MATEIXA llista (la sincronització la fusiona) i no dues.
 */
export function attendanceDayId(groupId: string, date: string): string {
  return `att-${groupId}-${date.slice(0, 10)}`;
}

/** Un dia de llista: normalment una sola llista; més d'una si se n'havien duplicat (versions anteriors). */
export interface AttendanceDay {
  date: string;
  /** La que es mostra i on s'escriu primer (la d'id del dia, o la més antiga). */
  primary: Activity;
  lists: Activity[];
}

/** Les llistes agrupades per dia, de més antic a més recent. */
export function attendanceDays(activities: Activity[], term: TermFilter = 'ALL'): AttendanceDay[] {
  const byDate = new Map<string, Activity[]>();
  for (const list of attendanceLists(activities, term)) {
    const date = (list.date || '').slice(0, 10);
    byDate.set(date, [...(byDate.get(date) ?? []), list]);
  }
  return [...byDate.entries()].map(([date, lists]) => {
    const sorted = [...lists].sort((a, b) =>
      Number(b.id === attendanceDayId(a.groupId, date)) - Number(a.id === attendanceDayId(a.groupId, date))
      || (a.createdAt || '').localeCompare(b.createdAt || ''));
    return { date, primary: sorted[0], lists: sorted };
  });
}

/** Gravetat per triar l'estat d'un dia amb llistes duplicades: la justificada corregeix la falta. */
const SEVERITY: Record<AttendanceGradeValue['status'], number> = { PRESENT: 0, LATE: 1, ABSENT: 2, EXCUSED: 3 };

/** Estat d'un alumne un dia (si hi ha llistes duplicades, el més greu). */
export function dayStatus(
  studentId: string,
  day: Pick<AttendanceDay, 'lists'>,
  resolveGradeValue: (studentId: string, activityId: string) => GradeValue | null | undefined
): AttendanceGradeValue['status'] {
  let status: AttendanceGradeValue['status'] = 'PRESENT';
  for (const list of day.lists) {
    const st = attendanceStatus(resolveGradeValue(studentId, list.id));
    if (SEVERITY[st] > SEVERITY[status]) status = st;
  }
  return status;
}

/** Toc: falta ↔ present. Toc llarg: retard ↔ present. */
export function nextStatus(current: AttendanceGradeValue['status'], gesture: 'tap' | 'long'): AttendanceGradeValue['status'] {
  if (gesture === 'long') return current === 'LATE' ? 'PRESENT' : 'LATE';
  return current === 'PRESENT' ? 'ABSENT' : 'PRESENT';
}

export function attendanceSummary(
  studentId: string,
  activities: Activity[],
  resolveGradeValue: (studentId: string, activityId: string) => GradeValue | null | undefined,
  term: TermFilter = 'ALL'
): AttendanceSummary {
  // Per dies: dues llistes del mateix dia (duplicades) compten com un sol dia
  const days = attendanceDays(activities, term);
  const out: AttendanceSummary = { days: days.length, absences: 0, excused: 0, lates: 0, absenceDates: [], lateDates: [] };
  for (const day of days) {
    const list = day.primary;
    const status = dayStatus(studentId, day, resolveGradeValue);
    if (status === 'ABSENT' || status === 'EXCUSED') {
      out.absences++;
      if (status === 'EXCUSED') out.excused++;
      out.absenceDates.push(list.date);
    } else if (status === 'LATE') {
      out.lates++;
      out.lateDates.push(list.date);
    }
  }
  return out;
}

/** «3 faltes (1 justificada) · 2 retards», o «Cap falta ni retard». */
export function describeAttendance(s: AttendanceSummary): string {
  if (s.days === 0) return 'Sense llistes d\'assistència';
  const parts: string[] = [];
  if (s.absences > 0) {
    const just = s.excused > 0 ? ` (${s.excused} ${s.excused === 1 ? 'justificada' : 'justificades'})` : '';
    parts.push(`${s.absences} ${s.absences === 1 ? 'falta' : 'faltes'}${just}`);
  }
  if (s.lates > 0) parts.push(`${s.lates} ${s.lates === 1 ? 'retard' : 'retards'}`);
  return parts.length ? parts.join(' · ') : 'Cap falta ni retard';
}
