/**
 * tests/noise.test.ts — sonòmetre de l'aula.
 */
import { check } from './helpers';
import { ALERT_AFTER_MS, initialNoise, rmsOf, rmsToLevel, smoothLevel, trackNoise, zoneOf } from '../src/services/classroom/noise';

check('silenci i valors estranys: 0', rmsToLevel(0) === 0 && rmsToLevel(NaN) === 0 && rmsToLevel(-1) === 0 && rmsToLevel(0.0001) === 0);
check('de −60 dB a −10 dB, de 0 a 100', Math.round(rmsToLevel(0.001)) === 0 && Math.round(rmsToLevel(0.01)) === 40 && Math.round(rmsToLevel(0.1)) === 80 && rmsToLevel(1) === 100);
check('més volum, més nivell', rmsToLevel(0.05) > rmsToLevel(0.02));
check('volum d\'un senyal', rmsOf([]) === 0 && Math.abs(rmsOf([0.5, -0.5, 0.5, -0.5]) - 0.5) < 1e-9);
check('puja de pressa i baixa a poc a poc', smoothLevel(0, 100) === 50 && smoothLevel(100, 0) === 92);
check('zones', zoneOf(10, 60) === 'OK' && zoneOf(50, 60) === 'NEAR' && zoneOf(60, 60) === 'OVER');
{
  let s = initialNoise;
  s = trackNoise(s, 80, 60, 0);
  s = trackNoise(s, 80, 60, ALERT_AFTER_MS - 1);
  check('un pic curt no compta', s.alerts === 0);
  s = trackNoise(s, 80, 60, ALERT_AFTER_MS);
  s = trackNoise(s, 90, 60, ALERT_AFTER_MS + 5000);
  check('un excés llarg compta una sola vegada', s.alerts === 1);
  s = trackNoise(s, 20, 60, 10_000);
  s = trackNoise(s, 80, 60, 11_000);
  s = trackNoise(s, 80, 60, 11_000 + ALERT_AFTER_MS);
  check('després de baixar, torna a comptar', s.alerts === 2);
  check('per sota del límit, l\'estat no canvia (sense pintar de més)', trackNoise(initialNoise, 10, 60, 5) === initialNoise);
}
