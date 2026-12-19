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

export function attendanceSummary(
  studentId: string,
  activities: Activity[],
  resolveGradeValue: (studentId: string, activityId: string) => GradeValue | null | undefined,
  term: TermFilter = 'ALL'
): AttendanceSummary {
  const lists = attendanceLists(activities, term);
  const out: AttendanceSummary = { days: lists.length, absences: 0, excused: 0, lates: 0, absenceDates: [], lateDates: [] };
  for (const list of lists) {
    const status = attendanceStatus(resolveGradeValue(studentId, list.id));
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
