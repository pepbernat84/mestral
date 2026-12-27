/**
 * src/components/gestib/useGestibChanges.ts
 *
 * Notes que ja s'havien passat al GestIB i després han canviat.
 *
 * Es miren un moment després de cada canvi (posar notes no ho ha d'esperar). Quan en surt
 * una en una àrea on tot estava al dia, s'avisa un sol cop: corregir un examen de tota la
 * classe no ha de fer sortir vint avisos. Mentre no es resolguin, el recompte queda al
 * botó «Passar al GestIB».
 */

import { useEffect, useRef } from 'react';
import type { Group, Student } from '../../types/models';
import { Term, TERM_LABEL, termAreaKey } from '../../services/calculations/term-area';
import { GestibChange, GestibTransfer, OldProgress, describeChange, marksFromOldProgress, newChanges, oldProgress } from '../../services/gestib/gestib-transfer';
import { adoptGestibMarks } from '../../db/operations';
import { useWatchedList } from '../../hooks/useWatchedList';
import { useToast } from '../common/Toast';
import { useStudentNaming } from '../common/StudentNaming';

/** Per on s'obre el recorregut (sense àrea: la primera on hi ha res a fer). */
export interface TransferStart { term: Term; area?: string; studentId?: string }

const TOAST_KEY = 'gestib-changed';

interface Options {
  group: Group;
  students: Student[];
  transfer: GestibTransfer;
  /** El recorregut és obert: allà ja es veuen els canvis. */
  isOpen: boolean;
  onShow: (start: TransferStart) => void;
}

export function useGestibChanges({ group, students, transfer, isOpen, onShow }: Options): GestibChange[] {
  const { toast, clear } = useToast();
  const { display: nameOf } = useStudentNaming();
  /** Els «trimestre|àrea» de què parla l'avís que es va mostrar. */
  const told = useRef<string[]>([]);

  const changes = useWatchedList(() => transfer.changes(students), [transfer, students], (before, after) => {
    // «Desfer», o ja s'ha canviat al GestIB: el que deia l'avís ja no és cert
    const still = new Set(after.map(c => termAreaKey(c.term, c.area)));
    if (told.current.length > 0 && !told.current.some(k => still.has(k))) { clear(TOAST_KEY); told.current = []; }
    // (el que ja havia canviat en obrir la classe es veu al botó)
    const news = before && !isOpen ? newChanges(before, after) : [];
    if (news.length === 0) return;
    const places = [...new Map(news.map(c => [termAreaKey(c.term, c.area), `${transfer.areaName(c.area)} (${TERM_LABEL[c.term]})`]))];
    const [first] = news;
    const student = students.find(s => s.id === first.studentId);
    told.current = places.map(([key]) => key);
    toast({
      variant: 'warning',
      key: TOAST_KEY,
      durationMs: 12_000,
      title: news.length === 1 ? 'Aquesta nota ja era al GestIB' : `${news.length} notes que ja eren al GestIB han canviat`,
      description: news.length === 1
        ? `${student ? `${nameOf(student)} · ` : ''}${places[0][1]}: ${describeChange(first)}.`
        : `${places.slice(0, 3).map(([, label]) => label).join(', ')}${places.length > 3 ? ` i ${places.length - 3} més` : ''}.`,
      action: { label: 'Veure-ho', onClick: () => onShow({ term: first.term, area: first.area, ...(news.length === 1 ? { studentId: first.studentId } : {}) }) },
    });
  });

  // Amb el recorregut obert, l'avís hi faria nosa a sobre
  useEffect(() => { if (isOpen) clear(TOAST_KEY); }, [isOpen, clear]);

  // El «fet» d'abans de la v1.71, que només era en aquest navegador, passa a les fitxes un sol cop
  useEffect(() => {
    let progress: OldProgress[] = [];
    try { progress = oldProgress(group.id, localStorage); } catch { return; }
    if (progress.length === 0) return;
    adoptGestibMarks(marksFromOldProgress(progress, transfer, students))
      .then(() => { for (const p of progress) localStorage.removeItem(p.storageKey); })
      .catch(err => console.warn('[GestIB] No s\'ha pogut recuperar el progrés d\'abans:', err));
  }, [group.id]); // eslint-disable-line react-hooks/exhaustive-deps

  return changes;
}
