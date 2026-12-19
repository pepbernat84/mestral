/**
 * tests/student-support.test.ts — alumnat NESE, ACS i PI.
 */
import { check } from './helpers';
import { describeSupport, hasAcs, hasPi, isNese, normalizeSupport, supportBadge } from '../src/services/students/student-support';

const st = (support?: object) => ({ support }) as any;
check('sense marques no és NESE', !isNese(st()) && !isNese(st({})) && !isNese(st({ profiles: [] })));
check('amb perfil, ACS o PI sí', isNese(st({ profiles: ['TDAH'] })) && isNese(st({ acsAreas: ['MATES'] })) && isNese(st({ piAreas: ['ANGLES'] })));
check('ACS i PI per àrea', hasAcs(st({ acsAreas: ['MATES'] }), 'MATES') && !hasAcs(st({ acsAreas: ['MATES'] }), 'CATALA') && hasPi(st({ piAreas: ['ANGLES'] }), 'ANGLES'));
check('text', describeSupport(st({ profiles: ['NEE'], acsAreas: ['MATES', 'CATALA'], piAreas: ['ANGLES'] }), c => ({ MATES: 'Mates', CATALA: 'Català', ANGLES: 'Anglès' } as any)[c]) === 'NEE · ACS: Mates, Català · PI: Anglès');
check('marca curta: ACS primer, després PI, després el perfil', supportBadge(st({ profiles: ['AC'], piAreas: ['X'] })) === 'PI' && supportBadge(st({ profiles: ['AC'] })) === 'AC' && supportBadge(st()) === null);
check('desar: res marcat → sense camp', normalizeSupport({ profiles: [], acsAreas: [], note: '  ' }) === undefined);
check('desar: sense duplicats', normalizeSupport({ acsAreas: ['MATES', 'MATES'] })!.acsAreas!.join() === 'MATES');
