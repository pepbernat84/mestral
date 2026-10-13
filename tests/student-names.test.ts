/**
 * tests/student-names.test.ts
 * Format del nom de l'alumnat i ordre de la llista (ajustos de la classe).
 */
import { check } from './helpers';
import { formatStudentName, studentNamingFor, studentNameParts } from '../src/services/students/student-names';
import { columnColor, COLUMN_COLORS } from '../src/services/activities/column-colors';
import { Student } from '../src/types/models';

const st = (id: string, name: string, s1: string, s2?: string): Student =>
  ({ id, groupId: 'G', name, firstSurname: s1, secondSurname: s2, fullName: `${[s1, s2].filter(Boolean).join(' ')}, ${name}`, createdAt: '', updatedAt: '' } as Student);

const aina = st('1', 'Aina', 'Ferrer', 'Vidal');
const biel = st('2', 'Biel', 'Alemany', 'Pons');
const zoe = st('3', 'Àngela', 'Mas', 'Coll');
const list = [aina, biel, zoe];

check('per defecte: «Llinatges, Nom» (com al GestIB)', formatStudentName(aina) === 'Ferrer Vidal, Aina' && studentNamingFor(null).display(aina) === 'Ferrer Vidal, Aina');
check('«Nom Llinatges»', formatStudentName(aina, 'NAME_FIRST') === 'Aina Ferrer Vidal');
check('per defecte s\'ordena per llinatges', studentNamingFor(undefined).sort(list).map(s => s.id).join() === '2,1,3');
check('per nom (els accents no compten: Àngela abans que Biel)', studentNamingFor({ studentSortBy: 'NAME' }).sort(list).map(s => s.id).join() === '1,3,2');
check('format i ordre són independents', (() => {
  const n = studentNamingFor({ studentNameFormat: 'NAME_FIRST', studentSortBy: 'SURNAME' });
  return n.sort(list).map(n.display).join(' | ') === 'Biel Alemany Pons | Aina Ferrer Vidal | Àngela Mas Coll';
})());

// Alumnes sense els camps separats (només «Llinatges, Nom»)
const onlyFull = { id: '9', groupId: 'G', name: '', firstSurname: '', fullName: 'Pou Riera, Joan', createdAt: '', updatedAt: '' } as Student;
check('si només hi ha «Llinatges, Nom», es parteix bé', JSON.stringify(studentNameParts(onlyFull)) === JSON.stringify({ surnames: 'Pou Riera', name: 'Joan' }) && formatStudentName(onlyFull, 'NAME_FIRST') === 'Joan Pou Riera');
const noComma = { id: '8', groupId: 'G', name: '', firstSurname: '', fullName: 'Joan', createdAt: '', updatedAt: '' } as Student;
check('un nom sense llinatges es mostra tal qual', formatStudentName(noComma, 'NAME_FIRST') === 'Joan' && formatStudentName(noComma) === 'Joan');
check("l'ordre no modifica la llista original", list.map(s => s.id).join() === '1,2,3');
check('un valor desconegut (versió futura) fa servir el per defecte', studentNamingFor({ studentNameFormat: 'XYZ' as any, studentSortBy: 'ABC' as any }).display(aina) === 'Ferrer Vidal, Aina');

// Colors de columna
check('colors de columna: claus úniques i totes amb classes', new Set(COLUMN_COLORS.map(c => c.key)).size === COLUMN_COLORS.length && COLUMN_COLORS.every(c => c.header && c.cell && c.solidCell));
check('un color desconegut o buit no pinta res', columnColor('xyz') === undefined && columnColor(undefined) === undefined && columnColor('teal')?.label === 'Turquesa');
check('els colors desats amb versions anteriors es continuen reconeixent',
  ['sky', 'teal', 'emerald', 'lime', 'amber', 'orange', 'rose', 'pink', 'violet', 'slate'].every(k => columnColor(k) !== undefined) && COLUMN_COLORS.length >= 19);
