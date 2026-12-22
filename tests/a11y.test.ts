/**
 * tests/a11y.test.ts — mida de la lletra, «més contrast» i colors amb contrast suficient.
 */
import { readFileSync } from 'node:fs';
import { check } from './helpers';
import { CONTRAST_KEY, TEXT_SCALE, TEXT_SIZE_KEY, parseContrast, parseTextSize, resolveContrast } from '../src/services/a11y/display';

check('sense triar res (o amb un valor estrany), lletra normal', parseTextSize(null) === 'normal' && parseTextSize('enorme') === 'normal');
check('gran i molt gran es recorden', parseTextSize('large') === 'large' && parseTextSize('xlarge') === 'xlarge');
check('cada mida és més grossa que l\'anterior', TEXT_SCALE.normal === 1 && TEXT_SCALE.large > 1 && TEXT_SCALE.xlarge > TEXT_SCALE.large);

check('sense triar res, el contrast és el del dispositiu', parseContrast(null) === 'auto' && resolveContrast('auto', true) && !resolveContrast('auto', false));
check('el que es tria passa per davant del dispositiu', resolveContrast('more', false) && !resolveContrast('normal', true));

// index.html ho aplica abans de carregar l'app: mateixes claus i mateixos percentatges
const html = readFileSync('index.html', 'utf8');
check('index.html fa servir les mateixes claus', html.includes(`getItem('${TEXT_SIZE_KEY}')`) && html.includes(`getItem('${CONTRAST_KEY}')`));
check('index.html fa servir les mateixes mides', html.includes(`'${TEXT_SCALE.large * 100}%'`) && html.includes(`'${TEXT_SCALE.xlarge * 100}%'`));

// Contrast WCAG AA (4,5:1) dels dos colors que el motiu fa més foscos que els de Tailwind
const theme = readFileSync('tailwind.theme.js', 'utf8');
const hex = (name: string) => new RegExp(`const ${name} = '(#[0-9a-f]{6})'`).exec(theme)?.[1] ?? '#ffffff';
const lum = (h: string) => {
  const [r, g, b] = [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255).map(v => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const ratio = (a: string, b: string) => (Math.max(lum(a), lum(b)) + 0.05) / (Math.min(lum(a), lum(b)) + 0.05);
check('lletra blanca damunt el blau dels botons: 4,5 o més', ratio(hex('SKY_600'), '#ffffff') >= 4.5);
check('lletra grisa secundària damunt blanc, slate-100 i slate-200: 4,5 o més', ['#ffffff', '#f1f5f9', '#e2e8f0'].every(bg => ratio(hex('SLATE_500_TEXT'), bg) >= 4.5));
