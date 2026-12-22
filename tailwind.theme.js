/**
 * tailwind.theme.js — mode fosc.
 *
 * Els components fan servir les classes de sempre (bg-white, text-slate-700,
 * border-sky-200…) i no saben res del mode fosc. Aquí cada color depèn de PER A QUÈ es
 * fa servir i passa per una variable CSS:
 *   - fons clars (blanc, 50-400)     → en fosc, superfícies fosques del mateix to
 *   - lletra fosca (500-950)         → en fosc, lletra clara del mateix to
 *   - vores clares (100-400)         → en fosc, vores fosques
 * La resta (botons bg-sky-600, lletra blanca, barra lateral) és igual en tots dos modes.
 *
 * Per a un blanc que ho ha de ser sempre (transparències damunt la barra
 * lateral): `bg-pure/10`. Un tros que s'ha de veure sempre clar, com el
 * butlletí: `data-theme="light"`. En imprimir, tot és clar.
 *
 * `data-contrast="more"` a l'arrel (src/services/a11y/display.ts) hi afegeix més contrast.
 */
import base from 'tailwindcss/colors.js';
import plugin from 'tailwindcss/plugin.js';

// Dos tons una mica més foscos que els de Tailwind perquè la lletra arribi al contrast
// 4,5:1 (WCAG AA): blanc damunt bg-sky-600 (botons) i text-slate-500 damunt slate-100/200.
const SKY_600 = '#0274b0';
const SLATE_500_TEXT = '#586880';
const colors = { ...base, sky: { ...base.sky, 600: SKY_600 } };

const GREYS = ['slate', 'stone'];
const HUES = ['red', 'orange', 'amber', 'yellow', 'lime', 'green', 'emerald', 'teal', 'cyan', 'sky', 'blue', 'indigo', 'violet', 'purple', 'fuchsia', 'pink', 'rose'];
const SURFACE = '#162033';

const rgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
const mix = (a, b, t) => rgb(a).map((x, i) => Math.round(x + (rgb(b)[i] - x) * t));
const triplet = v => (Array.isArray(v) ? v : rgb(v)).join(' ');

const GREY_BG = { 50: '#1b2739', 100: '#233146', 200: '#2f3f56', 300: '#42536c' };
const GREY_TEXT = { 500: '#9aa9bd', 600: '#b0bdce', 700: '#cbd5e1', 800: '#e2e8f0', 900: '#f1f5f9', 950: '#f8fafc' };
const GREY_BORDER = { 100: '#263449', 200: '#314159', 300: '#465873', 400: '#64748b' };

const light = {};
const dark = {};
// «Més contrast» (Configuració > Aspecte): lletra secundària i vores més marcades
const moreLight = {};
const moreDark = {};
const more = (use, name, shade, lightValue, darkValue) => {
  moreLight[`--${use}-${name}-${shade}`] = triplet(lightValue);
  moreDark[`--${use}-${name}-${shade}`] = triplet(darkValue);
};
const out = { bg: {}, text: {}, border: {} };
const add = (use, name, shade, lightValue, darkValue) => {
  const key = `--${use}-${name}${shade ? `-${shade}` : ''}`;
  light[key] = triplet(lightValue);
  dark[key] = triplet(darkValue);
  const value = `rgb(var(${key}) / <alpha-value>)`;
  if (shade) (out[use][name] ??= {})[shade] = value;
  else out[use][name] = value;
};

add('bg', 'white', null, '#ffffff', SURFACE);
for (const g of GREYS) {
  for (const s of Object.keys(GREY_BG)) add('bg', g, s, colors[g][s], GREY_BG[s]);
  for (const s of Object.keys(GREY_TEXT)) add('text', g, s, g === 'slate' && s === '500' ? SLATE_500_TEXT : colors[g][s], GREY_TEXT[s]);
  for (const s of Object.keys(GREY_BORDER)) add('border', g, s, colors[g][s], GREY_BORDER[s]);
}
for (const h of HUES) {
  const c = colors[h];
  for (const [s, t] of [[50, 0.13], [100, 0.22], [200, 0.34], [300, 0.46], [400, 0.58]]) add('bg', h, s, c[s], mix(SURFACE, c[600], t));
  for (const [s, to] of [[500, 400], [600, 400], [700, 300], [800, 200], [900, 200], [950, 100]]) add('text', h, s, c[s], c[to]);
  for (const [s, t] of [[100, 0.3], [200, 0.42], [300, 0.6], [400, 0.75]]) add('border', h, s, c[s], mix(SURFACE, c[600], t));
}
for (const g of GREYS) {
  const c = colors[g];
  for (const [s, l, d] of [[500, c[700], '#cbd5e1'], [600, c[800], '#e2e8f0'], [700, c[900], '#f1f5f9'], [800, c[950], '#f8fafc']]) more('text', g, s, l, d);
  for (const [s, l, d] of [[100, c[300], '#465873'], [200, c[400], '#64748b'], [300, c[500], '#8494ab'], [400, c[600], '#a3b1c4']]) more('border', g, s, l, d);
}
for (const h of HUES) {
  const c = colors[h];
  for (const [s, l, d] of [[500, c[800], c[300]], [600, c[800], c[300]], [700, c[900], c[200]], [800, c[950], c[100]]]) more('text', h, s, l, d);
  for (const [s, l, d] of [[100, c[300], mix(SURFACE, c[500], 0.6)], [200, c[400], mix(SURFACE, c[500], 0.75)], [300, c[500], c[500]], [400, c[600], c[400]]]) more('border', h, s, l, d);
}
add('text', 'navy', 900, '#0c2440', '#dbeafe');
// Vora per defecte (la de `border` sense color)
add('border', 'DEFAULT', null, colors.gray[200], GREY_BORDER[200]);

export const themeColors = {
  colors: { pure: '#ffffff', sky: colors.sky },
  backgroundColor: out.bg,
  gradientColorStops: out.bg,
  textColor: out.text,
  borderColor: out.border,
  divideColor: out.border,
};

export const themePlugin = plugin(({ addBase }) => {
  addBase({
    ':root, [data-theme="light"]': light,
    // Només en pantalla: el que s'imprimeix (butlletins, plànol) és sempre clar
    '@media screen': {
      ':root[data-theme="dark"]': dark,
      ':root[data-contrast="more"]:not([data-theme="dark"])': moreLight,
      ':root[data-theme="dark"][data-contrast="more"]': moreDark,
    },
  });
});
