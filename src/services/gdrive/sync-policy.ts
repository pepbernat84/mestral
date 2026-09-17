/**
 * src/services/gdrive/sync-policy.ts
 *
 * Decisions de privadesa de la sincronització: què puja al núvol i què no.
 * Lògica pura, sense IndexedDB ni Drive, per poder-la provar de manera aïllada.
 */

import { Group, Student } from '../../types/models';

/**
 * Les fotos de l'alumnat són el camp més sensible del model (imatges de menors)
 * i no fan cap falta per sincronitzar notes, així que no surten mai del dispositiu.
 *
 * Elimina la clau sencera en lloc de posar-la a undefined: la comparació d'entitats
 * del motor de fusió es fa amb JSON.stringify, i deixar-hi `avatarUrl: undefined`
 * generaria diferències falses entre la còpia local i la remota.
 */
export function withoutAvatar(student: Student): Student {
  if (!student.avatarUrl) return student;
  const { avatarUrl, ...rest } = student;
  return rest as Student;
}

/**
 * La sincronització al núvol és opt-in per grup.
 *
 * Els grups que ja tenen fitxer a Drive (`driveFileId`) es consideren activats:
 * les dades ja hi són i desactivar-los de cop trencaria la feina en marxa. Els
 * grups nous no pugen res fins que el docent ho autoritza explícitament.
 */
export function isCloudSyncEnabled(group: Group): boolean {
  if (typeof group.syncEnabled === 'boolean') return group.syncEnabled;
  return !!group.driveFileId;
}
