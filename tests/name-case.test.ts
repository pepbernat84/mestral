/**
 * tests/name-case.test.ts — noms del GestIB en majúscules, i espai per als adjunts.
 */
import { check, checkAsync } from './helpers';
import { withoutShouting } from '../src/services/students/name-case';
import { splitGestibFullName, parseGestibTextContent, importedFields } from '../src/services/gestib/native-parser';
import { isLow, SpaceGuard } from '../src/services/safety/storage-space';
import { normalizeName } from '../src/services/students/match-students';
import { Student } from '../src/types/models';

const tidy = (full: string) => { const s = splitGestibFullName(full); return (withoutShouting(s) ?? s).fullName; };
for (const [from, to] of [
  ['ALCOVER PONS, MARINA', 'Alcover Pons, Marina'],
  ['PONS COLL, MIQUEL ÀNGEL', 'Pons Coll, Miquel Àngel'],
  ['DE LA TORRE I MAS, MARIA DEL MAR', 'de la Torre i Mas, Maria del Mar'],
  ['MASCARÓ I SINTES, NÚRIA DE LES NEUS', 'Mascaró i Sintes, Núria de les Neus'],
  ["D'AGOSTÍ GIL·LA, D'ANGELO", "d'Agostí Gil·la, D'Angelo"],
  ["ROIG DE L'OLMO, PAU", "Roig de l'Olmo, Pau"],
  ['VIDAL-BARCELÓ, ANNA-MARIA', 'Vidal-Barceló, Anna-Maria'],
  ['EL KHALFI, MOHAMED', 'El Khalfi, Mohamed'],
  ['LA ROSA BEN AMAR, IU', 'La Rosa Ben Amar, Iu'],
  ['DA SILVA DOS SANTOS, JOÃO', 'da Silva dos Santos, João'],
  ["O'BRIEN MCDONALD, SEAN", "O'Brien McDonald, Sean"],
  ['VAN DER BERG, LUUK', 'van der Berg, Luuk'],
  ['LI, XIAOMING', 'Li, Xiaoming'],
  ['DO, ANNA', 'Do, Anna'],
  ['MUÑOZ ÇELIK, Mª JOSÉ', 'Muñoz Çelik, Mª José'],
  ['Pons Coll, AINA', 'Pons Coll, Aina'],
  ['PONS COLL, Aina', 'Pons Coll, Aina'],
  // El que ja està bé no es toca
  ['de la Torre Mas, Aina', 'de la Torre Mas, Aina'],
  ['Pons Coll, JM', 'Pons Coll, JM'],
  ['McDonald Pons, J. M.', 'McDonald Pons, J. M.'],
]) {
  check(`${from} → ${to}`, tidy(from) === to, tidy(from));
  check(`${from}: dues vegades és igual, i és el mateix nom`, tidy(tidy(from)) === to && normalizeName(tidy(from)) === normalizeName(from));
}
check('una fitxa antiga, amb només el nom complet', withoutShouting({ name: '', fullName: 'DE LEÓN ROS, AINA' } as Student)?.fullName === 'de León Ros, Aina');
check('sense segon llinatge no se n\'inventa cap', withoutShouting({ name: 'PAU', firstSurname: 'BERNAT', fullName: 'BERNAT, PAU' } as Student)?.secondSurname === undefined);

const existing = [{ id: 's1', name: 'MARINA', firstSurname: 'ALCOVER', secondSurname: 'PONS', fullName: 'ALCOVER PONS, MARINA' }] as Student[];
const [old, fresh] = parseGestibTextContent('ALCOVER PONS, MARINA\nMOLL ROS, AINA', existing);
check('en importar, els nous van amb minúscules', fresh.fullName === 'Moll Ros, Aina' && fresh.name === 'Aina' && fresh.wasShouting === true);
check('un alumne que ja hi era s\'aparella igual i conserva el seu nom', old.matchedStudentId === 's1' && !('fullName' in importedFields(existing[0], old)));

const MB = 1024 * 1024;
check('espai: s\'avisa per sota de 100 MB, i si no se sap no es diu res', isLow(99 * MB) && !isLow(101 * MB) && !isLow(null));
checkAsync('espai: si el navegador el diu, els adjunts no toquen els darrers 20 MB', async () => {
  const guard = new SpaceGuard(async () => 25 * MB, async () => true);
  return await guard.allows(5 * MB) && !await guard.allows(6 * MB) && (await guard.status()).low && (await guard.status()).free === 25 * MB;
});
checkAsync('espai: si el navegador sempre diu 10 GB, es comprova de veritat, i no a cada foto', async () => {
  let room = 100 * MB, probes = 0, t = 0;
  const guard = new SpaceGuard(async () => 10240 * MB, async b => { probes++; return b <= room; }, () => t);
  for (let i = 0; i < 30; i++) { if (!await guard.allows(MB / 2)) return false; room -= MB / 2; }
  const few = probes === 1;
  t += 10 * 60_000; await guard.allows(MB / 2);
  const again = probes === 2;
  room = 28 * MB; t += 10 * 60_000;
  const last = await guard.allows(5 * MB); room -= 5 * MB;
  const refused = !await guard.allows(5 * MB) && (await guard.status()).low;
  guard.released();
  return few && again && last && refused && !(await guard.status()).low;
});
