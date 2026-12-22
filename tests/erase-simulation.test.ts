/**
 * tests/erase-simulation.test.ts — simulació de la sincronització amb alumnes
 * esborrats definitivament (vegeu sync-simulation.ts i src/services/safety/erase-student.ts).
 */
import { HOUR, campaign } from './sync-simulation';

// Esborrar definitivament un alumne mentre els altres dispositius el canvien sense connexió
campaign('simulació: un alumne esborrat definitivament no torna mai', 400, { devices: 3, steps: 90, skewMs: 3 * HOUR, loseBase: 0, erase: 0.03, startSynced: true });
campaign('simulació: esborrat definitiu amb reunions i rellotges fins a 2 dies mal posats', 300, { devices: 4, steps: 120, skewMs: 48 * HOUR, loseBase: 0, erase: 0.03, nested: true, startSynced: true });
campaign('simulació: esborrat definitiu perdent la referència', 300, { devices: 3, steps: 90, skewMs: 3 * HOUR, loseBase: 0.05, erase: 0.03 }, true);
// Icones i adjunts a les cel·les, des de diversos ordinadors alhora (i amb notes a les mateixes cel·les)
campaign('simulació: dos docents escriuen la programació i l\'horari alhora', 200, { devices: 3, steps: 100, skewMs: 3 * HOUR, loseBase: 0, planner: 0.3, startSynced: true });
campaign('simulació: icones i adjunts posats alhora a les mateixes cel·les (no se\'n perd cap)', 400, { devices: 3, steps: 120, skewMs: 3 * HOUR, loseBase: 0, cellExtras: 0.3, startSynced: true });
campaign('simulació: icones i adjunts amb rellotges fins a 2 dies mal posats i alumnes esborrats', 300, { devices: 4, steps: 120, skewMs: 48 * HOUR, loseBase: 0, cellExtras: 0.3, erase: 0.02, startSynced: true });
campaign('simulació: icones i adjunts perdent la referència, tots acaben igual', 300, { devices: 3, steps: 90, skewMs: 3 * HOUR, loseBase: 0.05, cellExtras: 0.3 }, true);
