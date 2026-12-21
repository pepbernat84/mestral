/**
 * tests/sync-simulation.test.ts — campanyes de la simulació (vegeu sync-simulation.ts).
 */
import { HOUR, campaign } from './sync-simulation';

campaign('simulació: dos dispositius, rellotges bé', 400, { devices: 2, steps: 60, skewMs: 0, loseBase: 0 });
campaign('simulació: tres dispositius, rellotges bé', 400, { devices: 3, steps: 90, skewMs: 0, loseBase: 0 });
campaign('simulació: quatre dispositius amb rellotges fins a 3 hores mal posats', 400, { devices: 4, steps: 120, skewMs: 3 * HOUR, loseBase: 0 });
campaign('simulació: rellotges fins a 2 dies mal posats', 200, { devices: 3, steps: 90, skewMs: 48 * HOUR, loseBase: 0 });
// Sense la referència de la darrera sincronització (dispositiu nou, dades del navegador
// netejades a mitges): no es pot saber qui ha canviat què, però tots han d'acabar igual
campaign('simulació: perdent la referència de la darrera sincronització, tots acaben igual', 300, { devices: 3, steps: 90, skewMs: 3 * HOUR, loseBase: 0.05 }, true);
// Reunions amb famílies i observacions per trimestre: dos docents que n'apunten alhora al mateix alumne
campaign('simulació: reunions i observacions del mateix alumne des de diversos ordinadors (cap reunió es perd)', 300, { devices: 3, steps: 90, skewMs: 3 * HOUR, loseBase: 0, nested: true, startSynced: true }, false);
