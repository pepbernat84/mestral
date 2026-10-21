/**
 * tests/report-comments.test.ts
 * Observació del butlletí per trimestre (abans una sola per a tot el curs).
 */
import { check } from './helpers';
import { reportCommentFor, previousReportComment, withReportComment } from '../src/services/reports/report-comments';

const legacy: { reportComment?: string; reportComments?: Record<string, string> } = { reportComment: 'Bon trimestre' };
check('l\'observació antiga compta com la del 1r trimestre (i no surt als altres)',
  reportCommentFor(legacy, 'T1') === 'Bon trimestre' && reportCommentFor(legacy, 'T2') === '' && reportCommentFor(legacy, 'ALL') === '');

const s2 = withReportComment(legacy, 'T2', 'Ha millorat la lectura');
check('escriure la del 2n no toca la del 1r',
  reportCommentFor(s2, 'T1') === 'Bon trimestre' && reportCommentFor(s2, 'T2') === 'Ha millorat la lectura');
check('mentre s\'escriu la del 2n es veu la del 1r', previousReportComment(s2, 'T2')?.text === 'Bon trimestre' && previousReportComment(s2, 'T1') === null);

const s1 = withReportComment(s2, 'T1', '');
check('esborrar la del 1r no torna a mostrar l\'antiga', reportCommentFor(s1, 'T1') === '');
