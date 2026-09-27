/**
 * tests/photo-matching.test.ts
 * Fotos de l'alumnat des del PDF del GestIB: aparellar foto i etiqueta, i alumne.
 * Noms inventats: mai no s'hi posen dades reals.
 */
import { check } from './helpers';
import { pairPhotoLabels, parseLabel, matchPhotosToStudents, TextPiece, Box } from '../src/services/gestib/photo-matching';
import { Student } from '../src/types/models';

// Graella com la del GestIB: fotos de 90×120 punts i l'etiqueta a sota
const photo = (col: number, row: number): Box => ({ x0: 19 + col * 96, y0: 174 + row * 177, x1: 109 + col * 96, y1: 294 + row * 177 });
const t = (str: string, x: number, y: number, width = 60): TextPiece => ({ str, x, y, width });

const logo: Box = { x0: 18, y0: 43, x1: 172, y1: 110 };
const images = [logo, photo(0, 0), photo(1, 0), photo(2, 0)];
const texts = [
  t('Escola de Proves', 254, 130, 104),                   // títol sota el logotip
  t('1-Ferrer Vidal, Aina', 28, 306, 72), t('Exp.: 1234', 50, 326, 28),
  t('2-Mas', 124, 306, 20), t(' Coll, Biel', 146, 306, 40), t('Exp.: 5678', 146, 326, 28),
  t('3-Sureda , Maria del', 214, 306, 84), t('Mar', 246, 320, 20), t('Exp.: 9012', 242, 341, 28),
];
const labels = pairPhotoLabels(images, texts);
check('el logotip del centre no compta com a foto', labels.length === 3);
check('cada foto va amb la seva etiqueta', labels.map(l => l.name).join(' | ') === 'Ferrer Vidal, Aina | Mas Coll, Biel | Sureda, Maria del Mar');
check("es llegeix el número d'expedient i el de llista", labels[0].exp === '1234' && labels[2].exp === '9012' && labels[1].listNumber === 2);

check('una etiqueta sense «NN-» no és de foto', parseLabel(['Escola de Proves']) === null);
check('expedient enganxat i espais de més', JSON.stringify(parseLabel(['07-Pou  Riera ,Joan', 'Exp.:0042'])) === JSON.stringify({ listNumber: 7, name: 'Pou Riera, Joan', exp: '0042' }));

// Alumnes de la classe
const st = (id: string, fullName: string, gestibId?: string): Student =>
  ({ id, groupId: 'G', fullName, name: fullName.split(', ')[1] ?? '', firstSurname: fullName.split(' ')[0], gestibId, createdAt: '', updatedAt: '' } as Student);

const students = [
  st('biel', 'Mas Coll, Biel', '5678'),        // per expedient
  st('aina', 'Ferrer Vidal, Aina'),            // pel nom exacte
  st('maria', 'Suredà, Maria del Mar'),         // accent diferent: igual pel nom
  st('pere', 'Gomila Pons, Pere'),              // sense foto al PDF
];
const m = matchPhotosToStudents(labels, students);
check("s'assigna per expedient", m[1].studentId === 'biel' && m[1].kind === 'exp');
check("s'assigna pel nom exacte", m[0].studentId === 'aina' && m[0].kind === 'name');
check('els accents no importen', m[2].studentId === 'maria' && m[2].kind === 'name');

// Nom semblant: sense el segon cognom
const m2 = matchPhotosToStudents([{ box: logo, name: 'Ferrer Vidal, Aina' }], [st('a', 'Ferrer, Aina')]);
check('sense el segon cognom es proposa, però per revisar', m2[0].studentId === 'a' && m2[0].kind === 'approx');

// Cap coincidència
const m3 = matchPhotosToStudents([{ box: logo, name: 'Serra Font, Joan' }], [st('a', 'Ferrer Vidal, Aina')]);
check('un nom diferent no s\'assigna', m3[0].studentId === null);

// Un alumne no pot rebre dues fotos
const m4 = matchPhotosToStudents(
  [{ box: logo, name: 'Ferrer Vidal, Aina' }, { box: logo, name: 'Ferrer Vidal, Aina' }],
  [st('a', 'Ferrer Vidal, Aina')]
);
check('un alumne només rep una foto', m4.filter(x => x.studentId === 'a').length === 1);

// Dos alumnes igual de semblants: no s'endevina
const m5 = matchPhotosToStudents([{ box: logo, name: 'Mas, Joan' }], [st('a', 'Mas Coll, Joan'), st('b', 'Mas Pons, Joan')]);
check('si dos alumnes són igual de semblants, no se n\'escull cap', m5[0].studentId === null);
