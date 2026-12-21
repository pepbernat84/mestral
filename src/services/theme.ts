/**
 * src/services/theme.ts
 *
 * Mode clar, fosc o el del dispositiu. És una preferència d'aquest navegador.
 * Els colors són a tailwind.theme.js. index.html aplica el mode abans de pintar res (un
 * script petit amb la mateixa regla) perquè en obrir no hi hagi una ullada blanca.
 */

export type ThemeChoice = 'light' | 'dark' | 'auto';
export const THEME_KEY = 'mestral_theme';

/** Sense haver triat res, clar: ningú no s'ha de trobar l'app canviada. */
export function parseTheme(raw: string | null | undefined): ThemeChoice {
  return raw === 'dark' || raw === 'auto' ? raw : 'light';
}

export const resolveTheme = (choice: ThemeChoice, systemDark: boolean): 'light' | 'dark' =>
  choice === 'auto' ? (systemDark ? 'dark' : 'light') : choice;

export function storedTheme(): ThemeChoice {
  try { return parseTheme(localStorage.getItem(THEME_KEY)); } catch { return 'light'; }
}

const systemQuery = () => (typeof window.matchMedia === 'function' ? window.matchMedia('(prefers-color-scheme: dark)') : null);

function apply(choice: ThemeChoice): void {
  document.documentElement.dataset.theme = resolveTheme(choice, !!systemQuery()?.matches);
}

export function setTheme(choice: ThemeChoice): void {
  try { localStorage.setItem(THEME_KEY, choice); } catch { /* només aquesta sessió */ }
  apply(choice);
}

/** Aplica el mode i l'actualitza si canvia el del dispositiu o es tria en una altra pestanya. */
export function initTheme(): void {
  apply(storedTheme());
  systemQuery()?.addEventListener?.('change', () => { if (storedTheme() === 'auto') apply('auto'); });
  window.addEventListener('storage', e => { if (e.key === THEME_KEY) apply(storedTheme()); });
}
