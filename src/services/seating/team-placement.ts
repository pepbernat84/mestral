/**
 * src/services/seating/team-placement.ts
 *
 * Col·locació d'equips cooperatius al plànol d'aula i reubicació d'alumnes en
 * canviar de plantilla. Lògica pura (claus de taula «fila_columna»), sense
 * IndexedDB ni React, per poder-la provar.
 *
 * PER QUÈ EXISTEIX AQUEST FITXER:
 *  - «Enviar equips al plànol» omplia les taules actives en ordre de lectura,
 *    fila per fila: un equip de 4 quedava en fila índia en lloc d'una illa.
 *  - Canviar de plantilla («Files» → «Illes de 4») descartava en silenci els
 *    alumnes que seien en taules que la plantilla nova no tenia.
 */

export type DeskKey = string;

function parse(key: DeskKey): { r: number; c: number } {
  const [r, c] = key.split('_').map(Number);
  return { r, c };
}

/**
 * Agrupa les taules actives en illes: taules que es toquen (mateixa fila i
 * columna veïna, o mateixa columna i fila veïna). Les illes es retornen
 * ordenades per posició (de dalt a baix, d'esquerra a dreta) i cada illa amb
 * les taules en ordre de lectura.
 */
export function clusterDesks(activeDesks: DeskKey[]): DeskKey[][] {
  const active = new Set(activeDesks);
  const seen = new Set<DeskKey>();
  const clusters: DeskKey[][] = [];

  const sorted = [...activeDesks].sort((a, b) => {
    const pa = parse(a), pb = parse(b);
    return pa.r - pb.r || pa.c - pb.c;
  });

  for (const start of sorted) {
    if (seen.has(start)) continue;
    const cluster: DeskKey[] = [];
    const queue = [start];
    seen.add(start);
    while (queue.length) {
      const key = queue.shift()!;
      cluster.push(key);
      const { r, c } = parse(key);
      for (const n of [`${r}_${c + 1}`, `${r}_${c - 1}`, `${r + 1}_${c}`, `${r - 1}_${c}`]) {
        if (active.has(n) && !seen.has(n)) {
          seen.add(n);
          queue.push(n);
        }
      }
    }
    cluster.sort((a, b) => {
      const pa = parse(a), pb = parse(b);
      return pa.r - pb.r || pa.c - pb.c;
    });
    clusters.push(cluster);
  }
  return clusters;
}

export interface TeamForPlacement {
  id: string;
  memberIds: string[];
}

/**
 * Assigna cada equip a una illa amb prou taules lliures (l'illa més petita
 * que hi càpiga, per no gastar les grans amb equips petits). Si cap illa no
 * és prou gran (p. ex. plànol en files), l'equip es reparteix per les taules
 * lliures més properes entre elles. Els alumnes que ja seien i no són de cap
 * equip conserven la taula.
 */
export function placeTeamsOnDesks(
  activeDesks: DeskKey[],
  currentAssignments: Record<DeskKey, string>,
  teams: TeamForPlacement[]
): Record<DeskKey, string> {
  const teamMembers = new Set(teams.flatMap(t => t.memberIds));
  // Els membres d'equip s'aixequen de la taula; la resta es queda.
  const assignments: Record<DeskKey, string> = {};
  for (const [desk, studentId] of Object.entries(currentAssignments)) {
    if (activeDesks.includes(desk) && !teamMembers.has(studentId)) assignments[desk] = studentId;
  }

  const clusters = clusterDesks(activeDesks).map(c => c.filter(d => !assignments[d]));
  const bySize = [...teams].sort((a, b) => b.memberIds.length - a.memberIds.length);

  for (const team of bySize) {
    const need = team.memberIds.length;
    if (need === 0) continue;
    // Illa més petita on càpiga l'equip sencer.
    let best = -1;
    for (let i = 0; i < clusters.length; i++) {
      const free = clusters[i].length;
      if (free >= need && (best === -1 || free < clusters[best].length)) best = i;
    }
    if (best !== -1) {
      const desks = clusters[best].splice(0, need);
      desks.forEach((d, i) => { assignments[d] = team.memberIds[i]; });
      continue;
    }
    // Sense illa prou gran: taules lliures en ordre de lectura, les més properes possibles.
    const free = clusters.flat().sort((a, b) => {
      const pa = parse(a), pb = parse(b);
      return pa.r - pb.r || pa.c - pb.c;
    });
    const desks = free.slice(0, need);
    desks.forEach((d, i) => { assignments[d] = team.memberIds[i]; });
    for (const cluster of clusters) {
      for (const d of desks) {
        const idx = cluster.indexOf(d);
        if (idx !== -1) cluster.splice(idx, 1);
      }
    }
  }

  return assignments;
}

/**
 * En canviar de plantilla, conserva qui pot quedar-se a la seva taula i
 * reubica la resta a les primeres taules lliures de la plantilla nova.
 * Retorna també qui no ha cabut (perquè la interfície ho digui).
 */
export function reseatOnTemplateChange(
  newActiveDesks: DeskKey[],
  currentAssignments: Record<DeskKey, string>
): { assignments: Record<DeskKey, string>; unseated: string[] } {
  const active = new Set(newActiveDesks);
  const assignments: Record<DeskKey, string> = {};
  const displaced: string[] = [];

  for (const [desk, studentId] of Object.entries(currentAssignments)) {
    if (active.has(desk)) assignments[desk] = studentId;
    else displaced.push(studentId);
  }

  const free = newActiveDesks.filter(d => !assignments[d]);
  const unseated: string[] = [];
  displaced.forEach((studentId, i) => {
    if (i < free.length) assignments[free[i]] = studentId;
    else unseated.push(studentId);
  });

  return { assignments, unseated };
}
