/**
 * tests/app-settings.test.ts — configuració desada en versions anteriors, i colors i recompte dels nivells.
 */
import { check } from './helpers';
import { DEFAULT_QUALITATIVE_LEVELS, readAppSettings } from '../src/types/models';
import { countByLevel, levelTone } from '../src/services/grades/level-tones';

const autumn = new Date(2027, 9, 1); // octubre de 2027: curs 2027-2028
{
  const old = readAppSettings({ teacherName: 'Maria', teacherEmail: 'x', defaultSchoolName: 'Centre Escolar', defaultAcademicYear: '2026-2027' } as any, autumn);
  check('el curs desat no es queda enrere en començar-ne un de nou', old.defaultAcademicYear === '2027-2028', old.defaultAcademicYear);
  check('«Centre Escolar» era un exemple, no un centre', old.defaultSchoolName === '');
  check('el nom del docent es conserva i el camp retirat no', old.teacherName === 'Maria' && !('teacherEmail' in old));
  check('un curs posterior (preparar el que ve) es respecta', readAppSettings({ defaultAcademicYear: '2028-2029' }, autumn).defaultAcademicYear === '2028-2029');
  check('un curs escrit d\'una altra manera també', readAppSettings({ defaultAcademicYear: '27/28' }, autumn).defaultAcademicYear === '27/28');
  check('sense res desat, els valors per defecte', readAppSettings({}, autumn).gridDensity === 'comfortable');
}
{
  check('colors dels nivells de sempre', DEFAULT_QUALITATIVE_LEVELS.map(l => levelTone(l).bar).join() === 'bg-emerald-500,bg-sky-500,bg-[#fbbf24],bg-rose-500');
  check('un color escrit sol, o que no es coneix', levelTone({ color: 'emerald' }).bar === 'bg-emerald-500' && levelTone({ color: '#123456' }).bar === 'bg-slate-400' && levelTone({ color: undefined as any }).bar === 'bg-slate-400');
  const abc = ['A', 'B', 'C'].map(code => ({ ...DEFAULT_QUALITATIVE_LEVELS[0], code }));
  check('recompte per nivell; el que no és a l\'escala, a l\'últim', JSON.stringify([...countByLevel(abc, ['A', 'A', 'B', 'XX'])]) === '[["A",2],["B",1],["C",1]]');
  check('sense nivells no falla', countByLevel([], ['A']).size === 0);
}
