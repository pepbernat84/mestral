/**
 * tests/theme.test.ts — mode clar i fosc.
 */
import { readFileSync } from 'node:fs';
import { check } from './helpers';
import { THEME_KEY, parseTheme, resolveTheme } from '../src/services/theme';

check('sense triar res (o amb un valor estrany), clar', parseTheme(null) === 'light' && parseTheme('blau') === 'light');
check('fosc i «com el dispositiu» es recorden', parseTheme('dark') === 'dark' && parseTheme('auto') === 'auto');
check('«com el dispositiu» segueix el sistema; clar i fosc, no', resolveTheme('auto', true) === 'dark' && resolveTheme('auto', false) === 'light' && resolveTheme('light', true) === 'light' && resolveTheme('dark', false) === 'dark');
// index.html aplica el mode abans de carregar l'app: ha de fer servir la mateixa clau
check('index.html i theme.ts fan servir la mateixa clau', readFileSync('index.html', 'utf8').includes(`getItem('${THEME_KEY}')`));
