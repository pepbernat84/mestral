/**
 * src/components/grading/final-grade/useOutdatedAdjustments.ts
 *
 * Notes finals ajustades pel docent on, després, el càlcul ha canviat.
 *
 * PER QUÈ: una nota ajustada ja no es mou quan se'n corregeix una d'una activitat. Sense
 * aquest avís, el docent posaria un 10 a la recuperació i no entendria per què la nota
 * final continua igual; o l'ajust, posat per pujar-la, ara la baixaria sense dir res.
 */

import { useRef } from 'react';
import { type Group, type Student, getGroupSubjects } from '../../../types/models';
import type { TermScorers } from '../../../services/calculations/group-scoring';
import { Term, TERM_LABEL, TERMS, splitTermArea } from '../../../services/calculations/term-area';
import { formatNota } from '../../../services/calculations/format';
import { useWatchedList } from '../../../hooks/useWatchedList';
import { useStudentNaming } from '../../common/StudentNaming';
import { useToast } from '../../common/Toast';

export interface OutdatedAdjustment { studentId: string; term: Term; area: string; score: number; calculated: number | null }

const TOAST_KEY = 'adjusted-outdated';

interface Options {
  group: Group;
  students: Student[];
  termScores: TermScorers;
  onShow: (outdated: OutdatedAdjustment[]) => void;
}

export function useOutdatedAdjustments({ group, students, termScores, onShow }: Options): OutdatedAdjustment[] {
  const { toast, clear } = useToast();
  const { display: nameOf } = useStudentNaming();
  const told = useRef<string[]>([]);
  const keyOf = (o: OutdatedAdjustment) => `${o.studentId}|${o.term}|${o.area}`;

  const compute = () => {
    const known = new Set<string>(getGroupSubjects(group).map(s => s.code));
    return students.flatMap(student => Object.keys(student.adjustedGrades ?? {}).flatMap((key): OutdatedAdjustment[] => {
      const { term, area } = splitTermArea(key);
      if (!TERMS.includes(term) || !known.has(area)) return []; // (una àrea pròpia que s'ha tret de la classe)
      const { scorer, activities } = termScores(term);
      const own = scorer.adjustment(student.id, activities, area);
      return own?.outdated ? [{ studentId: student.id, term, area, score: own.adjusted.score, calculated: own.calculated?.score ?? null }] : [];
    }));
  };

  return useWatchedList(compute, [group, students, termScores], (before, after) => {
    const still = new Set(after.map(keyOf));
    if (told.current.length > 0 && !told.current.some(k => still.has(k))) { clear(TOAST_KEY); told.current = []; }
    const known = new Set((before ?? after).map(keyOf));
    const news = after.filter(o => !known.has(keyOf(o)));
    if (news.length === 0) return;
    told.current = news.map(keyOf);
    const areaName = (code: string) => getGroupSubjects(group).find(s => s.code === code)?.shortLabel ?? code;
    const [first] = news;
    const student = students.find(s => s.id === first.studentId);
    toast({
      variant: 'warning',
      key: TOAST_KEY,
      durationMs: 12_000,
      title: news.length === 1 ? 'Nota ajustada: el càlcul ha canviat' : `${news.length} notes ajustades: el càlcul ha canviat`,
      description: news.length === 1
        ? `${student ? `${nameOf(student)} · ` : ''}${areaName(first.area)} (${TERM_LABEL[first.term]}): la tens a ${formatNota(first.score, 2)} i ara ${first.calculated === null ? 'el càlcul no en dona cap' : `el càlcul dona ${formatNota(first.calculated, 2)}`}.`
        : `${[...new Set(news.map(o => `${areaName(o.area)} (${TERM_LABEL[o.term]})`))].slice(0, 3).join(', ')}.`,
      action: { label: news.length === 1 ? 'Revisar-la' : 'Revisar-les', onClick: () => onShow(news) },
    });
  });
}
