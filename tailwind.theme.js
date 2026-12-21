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
 */
import colors from 'tailwindcss/colors.js';
import plugin from 'tailwindcss/plugin.js';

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
  for (const s of Object.keys(GREY_TEXT)) add('text', g, s, colors[g][s], GREY_TEXT[s]);
  for (const s of Object.keys(GREY_BORDER)) add('border', g, s, colors[g][s], GREY_BORDER[s]);
}
for (const h of HUES) {
  const c = colors[h];
  for (const [s, t] of [[50, 0.13], [100, 0.22], [200, 0.34], [300, 0.46], [400, 0.58]]) add('bg', h, s, c[s], mix(SURFACE, c[600], t));
  for (const [s, to] of [[500, 400], [600, 400], [700, 300], [800, 200], [900, 200], [950, 100]]) add('text', h, s, c[s], c[to]);
  for (const [s, t] of [[100, 0.3], [200, 0.42], [300, 0.6], [400, 0.75]]) add('border', h, s, c[s], mix(SURFACE, c[600], t));
}
add('text', 'navy', 900, '#0c2440', '#dbeafe');
// Vora per defecte (la de `border` sense color)
add('border', 'DEFAULT', null, colors.gray[200], GREY_BORDER[200]);

export const themeColors = {
  colors: { pure: '#ffffff' },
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
    '@media screen': { ':root[data-theme="dark"]': dark },
  });
});
