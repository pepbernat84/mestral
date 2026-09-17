/**
 * src/services/calculations/activity-codes.ts
 *
 * Font única dels codis d'activitat (A1, A2, A3...) que les fórmules de les
 * columnes calculades utilitzen com a variables.
 *
 * PER QUÈ EXISTEIX AQUEST FITXER:
 * Abans els codis es generaven per POSICIÓ (`A${idx + 1}`) a quatre llocs
 * independents. Això volia dir que afegir una activitat amb data anterior, o
 * esborrar-ne una, renumerava totes les activitats i canviava en silenci el que
 * calculava cada fórmula ja desada. A més, els generadors no coincidien entre
 * ells: l'editor d'activitats excloïa l'activitat actual de la numeració, de
 * manera que el xip "A2" del constructor de fórmules inseria una variable que a
 * la graella apuntava a una altra activitat.
 *
 * Ara el codi s'assigna una sola vegada, es desa a `Activity.code` i no canvia
 * mai més. Els codis de les activitats esborrades queden reservats per sempre,
 * perquè cap fórmula antiga acabi apuntant a una activitat nova.
 */

import { Activity } from '../../types/models';

/** Ordre determinista i idèntic a tots els dispositius (mateix resultat a cada equip). */
function sortForCoding(activities: Activity[]): Activity[] {
  return [...activities].sort(
    (a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id)
  );
}

/**
 * Retorna el mapa `activity.id -> codi` de les activitats actives.
 * Respecta els codis ja desats i només n'inventa per a les que encara no en tenen.
 */
export function resolveActivityCodes(activities: Activity[]): Map<string, string> {
  const map = new Map<string, string>();
  const used = new Set<string>();

  // 1. Reservam TOTS els codis ja desats, també els de les activitats esborrades:
  //    una fórmula antiga encara els pot referenciar i no s'han de reciclar mai.
  for (const act of activities) {
    if (act.code) used.add(act.code);
  }

  // 2. Les activitats actives amb codi desat el conserven tal qual.
  const claimed = new Set<string>();
  for (const act of activities) {
    if (act.code && !act.isDeleted && !claimed.has(act.code)) {
      map.set(act.id, act.code);
      claimed.add(act.code);
    }
  }

  // 3. La resta reben el primer codi lliure, en ordre determinista.
  let next = 1;
  for (const act of sortForCoding(activities.filter(a => !a.isDeleted && !map.has(a.id)))) {
    while (used.has(`A${next}`)) next++;
    const code = `A${next}`;
    map.set(act.id, code);
    used.add(code);
  }

  return map;
}

/** El següent codi lliure per a una activitat nova d'aquest grup. */
export function nextActivityCode(existingActivities: Activity[]): string {
  const used = new Set<string>();
  for (const act of existingActivities) {
    if (act.code) used.add(act.code);
  }
  // Les activitats sense codi encara ocuparan els seus en la propera migració.
  for (const code of resolveActivityCodes(existingActivities).values()) {
    used.add(code);
  }

  let next = 1;
  while (used.has(`A${next}`)) next++;
  return `A${next}`;
}

/**
 * Retorna NOMÉS les activitats a les quals cal escriure un codi per primera vegada.
 * Serveix per a la migració única de dades ja existents.
 */
export function activitiesNeedingCode(activities: Activity[]): Activity[] {
  const codes = resolveActivityCodes(activities);
  return activities
    .filter(act => !act.code && codes.has(act.id))
    .map(act => ({ ...act, code: codes.get(act.id)! }));
}
