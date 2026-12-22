/**
 * tests/grade-icons.test.ts — icones de seguiment d'una cel·la.
 */
import { check } from './helpers';
import { GRADE_ICONS, describeIcons, groupIcons, iconCountsByActivity, iconInfo, iconLabelProblem, iconsOf, studentIcons, textGlyph, withIconDef, withIcons } from '../src/services/grades/grade-icons';
import { gradeSchema, groupSchema } from '../src/services/backup/backup-schema';
import { mergeClass, type ClassState } from '../src/services/gdrive/class-merge';
import { summariseFields } from '../src/services/gdrive/conflict-restore';

const T0 = '2026-11-01T08:00:00.000Z', T1 = '2026-11-02T08:00:00.000Z', T2 = '2026-11-03T08:00:00.000Z';
const g = (over: object = {}, at = T0) => ({ id: 's1__a1', groupId: 'g', studentId: 's1', activityId: 'a1', value: null, createdAt: T0, updatedAt: at, isDeleted: false, ...over }) as any;

check('surten en ordre, i les que no es coneixen no peten', iconsOf(g({ icons: { DONE: true, HOMEWORK: true, FUTURA: true, LATE: false } })).join() === 'HOMEWORK,DONE');
check('posar i treure; sense cap, el camp desapareix', JSON.stringify(withIcons({ FUTURA: true }, { LATE: true })) === '{"FUTURA":true,"LATE":true}' && withIcons({ LATE: true }, { LATE: false }) === undefined);
check('codis únics i amb nom', new Set(GRADE_ICONS.map(i => i.code)).size === GRADE_ICONS.length && describeIcons(['HOMEWORK', 'DONE']) === 'Deures no fets, Lliurat');
check('l\'esquema del fitxer les conserva', (gradeSchema.parse(g({ icons: { LATE: true } })) as any).icons.LATE === true);

const grades = [g({ icons: { HOMEWORK: true, LATE: true } }), g({ id: 'x', studentId: 's2', icons: { HOMEWORK: true } }), g({ id: 'y', activityId: 'a2', icons: { HOMEWORK: true } }), g({ id: 'z', studentId: 's3', icons: { HOMEWORK: true } }), g({ id: 'w', studentId: 's2', activityId: 'a2', icons: { HOMEWORK: true }, isDeleted: true })];
const counts = iconCountsByActivity(grades, new Set(['s1', 's2']));
check('recompte per columna (sense alumnes trets ni notes esborrades)', JSON.stringify(counts.get('a1')) === '[{"code":"HOMEWORK","count":2},{"code":"LATE","count":1}]' && counts.get('a2')![0].count === 1);
const mine = studentIcons('s1', grades, [{ id: 'a1', title: 'A', date: '2026-10-01' }, { id: 'a2', title: 'B', date: '2026-11-01' }] as any);
check('recompte per alumne, la més nova primer', mine[0].code === 'HOMEWORK' && mine[0].activities.map(a => a.title).join() === 'B,A' && mine[1].activities.length === 1);
check('activitats esborrades fora', studentIcons('s1', grades, []).length === 0);
check('registre de conflictes: es diuen pel nom', summariseFields(g({ icons: { LATE: true } }), ['icons']).includes('Entregat tard'));

// Dos docents alhora
const cls = (grade?: any): ClassState => ({ group: { id: 'g', name: '5è', createdAt: T0, updatedAt: T0 } as any, students: [], activities: [], grades: grade ? [grade] : [] });
for (const flip of [false, true]) {
  const run = (a: any, b: any, base: any) => { const r = flip ? mergeClass(cls(b), cls(a), T0, cls(base)) : mergeClass(cls(a), cls(b), T0, cls(base)); return { grade: r.state.grades[0] as any, conflicts: r.conflicts.length }; };
  const who = flip ? '(a l\'inrevés)' : '';
  const both = run(g({ icons: { HOMEWORK: true } }, T1), g({ icons: { LATE: true } }, T2), g());
  check(`icones diferents a la mateixa cel·la: totes dues ${who}`, iconsOf(both.grade).join() === 'HOMEWORK,LATE' && both.conflicts === 0);
  const swap = run(g({}, T1), g({ icons: { HOMEWORK: true, LATE: true } }, T2), g({ icons: { HOMEWORK: true } }));
  check(`un treu la darrera icona i l'altre n'afegeix una: no torna la que s'ha tret ${who}`, iconsOf(swap.grade).join() === 'LATE' && swap.conflicts === 0);
  const value = { type: 'NUMERIC', score: 7 };
  const fresh = run(g({ value }, T1), g({ icons: { HOMEWORK: true } }, T2), undefined);
  check(`cel·la nova: un hi posa la nota i l'altre una icona, no es perd res ${who}`, fresh.grade.value?.score === 7 && iconsOf(fresh.grade).length === 1 && fresh.conflicts === 0);
  const clash = run(g({ value }, T1), g({ value: { type: 'NUMERIC', score: 4 } }, T2), undefined);
  check(`cel·la nova: dues notes diferents segueixen sent un conflicte ${who}`, clash.grade.value.score === 4 && clash.conflicts === 1);
}

// Icones pròpies
const own = { id: 'c1', label: 'Agenda sense signar', glyph: 'text:📒', color: 'violet' };
const set = groupIcons({ gradeIcons: [own, { id: 'LATE', label: 'Tard', glyph: 'flag', color: 'red' }, { id: 'DISRUPT', label: 'Ha destorbat', glyph: 'exclamation', color: 'red', hidden: true }] });
check('les pròpies van darrere de les set', set.length === GRADE_ICONS.length + 1 && set[7].code === 'c1' && set[7].glyph === 'text:📒' && !set[7].builtin);
check('es pot canviar una de les de sempre, sense moure-la', set[2].code === 'LATE' && set[2].label === 'Tard' && set[2].glyph === 'flag');
check('una d\'amagada continua sortint on és posada', set[3].hidden && iconsOf(g({ icons: { DISRUPT: true, c1: true } }), set).join() === 'DISRUPT,c1');
check('valors estranys del fitxer: dibuix i color de reserva', (() => { const x = groupIcons({ gradeIcons: [{ id: 'z', label: 3, glyph: 'futur', color: 'xx' } as any, null as any] }).at(-1)!; return x.label === 'Icona' && x.glyph === 'star' && x.color === 'slate'; })());
check('sense icones pròpies, les set', groupIcons({}).length === 7 && groupIcons(null).length === 7);
check('lletra o emoji: dos caràcters com a màxim, un emoji compost és un', textGlyph(' abc ') === 'text:ab' && textGlyph('👩‍🏫') === 'text:👩‍🏫' && textGlyph('  ') === null);
check('noms: buit, repetit i d\'amagada', !!iconLabelProblem(' ', null, set) && !!iconLabelProblem('tard', null, set) && iconLabelProblem('Tard', 'LATE', set) === null && iconLabelProblem('ha destorbat', null, set)!.includes('amagada'));
check('afegir i canviar', withIconDef([own], { ...own, label: 'B' }).length === 1 && withIconDef([own], { ...own, id: 'c2' }).length === 2);
check('codi desconegut: no peta', iconInfo('no-hi-es', set).label === 'Icona');
check('recomptes amb icones pròpies', iconCountsByActivity([g({ icons: { c1: true } })], new Set(['s1']), set).get('a1')![0].code === 'c1');
check('registre de conflictes: compta les pròpies', summariseFields(g({ icons: { LATE: true, c1: true } }), ['icons']).includes('Entregat tard, 1 de pròpia'));
check('l\'esquema conserva les icones de la classe', (groupSchema.parse({ id: 'g', name: '5è', academicYear: '2026-2027', createdAt: T0, updatedAt: T0, gradeIcons: [own] }) as any).gradeIcons[0].glyph === 'text:📒');
{
  const grp = (gradeIcons: any[] | undefined, at: string): ClassState => ({ ...cls(), group: { id: 'g', name: '5è', createdAt: T0, updatedAt: at, ...(gradeIcons ? { gradeIcons } : {}) } as any });
  const r = mergeClass(grp([own], T1), grp([{ ...own, id: 'c2', label: 'Altra' }], T2), T0, grp([], T0));
  check('dos docents afegeixen una icona alhora: totes dues', r.state.group.gradeIcons!.length === 2 && r.conflicts.length === 0);
}
