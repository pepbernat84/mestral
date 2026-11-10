/**
 * src/services/gdrive/synchronizer.ts
 * LWW-CRDT 2-Way Synchronization Engine using Native IndexedDB
 */

import { nativeDb, SYNC_WRITE } from '../../db/native-db';
import { Group, Student, Activity, Grade, GradeValue, BaseEntity } from '../../types/models';
import { SyncPayload, SyncResult, SyncConflict, DriveFileInfo } from '../../types/sync';
import { GoogleDriveClient } from './client';
import { readRemoteForSync } from './remote-read';
import { GoogleAuthService } from './auth';
import { appendConflicts, ConflictEntityType } from './conflict-log';
import { mergeEntities, MergeOutcome } from './merge-entities';
import { withoutAvatar, isCloudSyncEnabled } from './sync-policy';
import { dedupeGradesByCell } from './grade-dedupe';
import { validateSyncPayload } from '../backup/backup-schema';
import { checkLocalClass, foreignClassReason } from './class-validation';
import { normalizeActivityRubric } from '../rubrics/rubric-normalize';
import {
  groupIdOfPayload, isClassFileName, mergedFileName, planDuplicates, readFileGroups, readSharedFileIds,
  rememberSharedFile, trashedSharedToRestore, writeFileGroups,
} from './drive-duplicates';
import { SyncNotice, emitSyncNotice } from './sync-notices';
import { ensureBeforeSyncSnapshot, ensureDailySnapshot } from '../safety/class-snapshots';
import { localDay } from '../safety/snapshot-plan';
import { DeviceMap, getDeviceId, mergePresence, presenceKey, silentCotutors, thisDeviceLabel } from './device-presence';
import { APP_VERSION } from '../../version';

/** Text curt i llegible del valor d'una nota, per al registre de conflictes. */
function formatGradeValue(value: GradeValue | null | undefined): string {
  if (!value) return 'Sense nota';
  switch (value.type) {
    case 'NUMERIC':     return String(value.score).replace('.', ',');
    case 'QUALITATIVE': return value.label || value.level;
    case 'RUBRIC':      return `${Math.round(value.percentage)}% (rúbrica)`;
    case 'CALCULATED':  return String(value.score).replace('.', ',');
    default:            return '—';
  }
}

function summariseEntity(entityType: ConflictEntityType, item: BaseEntity): string {
  switch (entityType) {
    case 'grade':    return formatGradeValue((item as Grade).value);
    case 'activity': return (item as Activity).title;
    case 'student':  return (item as Student).fullName;
    default:         return (item as Group).name;
  }
}

function describeEntity(
  entityType: ConflictEntityType,
  item: BaseEntity,
  studentNameById: Map<string, string>,
  activityTitleById: Map<string, string>
): string {
  switch (entityType) {
    case 'grade': {
      const grade = item as Grade;
      const student = studentNameById.get(grade.studentId) || 'Alumne desconegut';
      const activity = activityTitleById.get(grade.activityId) || 'Activitat desconeguda';
      return `${student} · ${activity}`;
    }
    case 'activity': return `Activitat: ${(item as Activity).title}`;
    case 'student':  return `Alumne: ${(item as Student).fullName}`;
    default:         return `Grup: ${(item as Group).name}`;
  }
}

const DEVICE_ID = 'device_' + (typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID().substring(0, 8) : Math.random().toString(36).substring(2, 9));

const MAX_SYNC_ATTEMPTS = 3;

export class SyncEngine {
  /**
   * Performs a 2-way sync of a single class/group with Google Drive
   */
  public static async syncGroup(groupId: string): Promise<SyncResult> {
    const user = GoogleAuthService.getStoredUser();
    const userEmail = user?.email || 'mestre@educaib.eu';

    // 1. Fetch local group and all related entities from NativeDB
    const localGroup = await nativeDb.get<Group>('groups', groupId);
    if (!localGroup) {
      throw new Error(`Group ${groupId} not found in local database.`);
    }

    // Xarxa de seguretat: cap dada puja al núvol sense consentiment del docent.
    if (!isCloudSyncEnabled(localGroup)) {
      throw new Error(
        `La sincronització al núvol no està activada per al grup "${localGroup.name}". ` +
        `Activa-la des de la barra lateral si vols desar aquesta classe a Google Drive.`
      );
    }

    const storedStudents = await nativeDb.queryByIndex<Student>('students', 'groupId', groupId);
    const storedActivities = await nativeDb.queryByIndex<Activity>('activities', 'groupId', groupId);
    const storedGrades = await nativeDb.queryByIndex<Grade>('grades', 'groupId', groupId);

    // Les fotos es queden aquí. Es comparen i es pugen llistes sense foto perquè
    // la fusió sigui simètrica i no generi conflictes falsos.
    const avatarById = new Map<string, string>();
    storedStudents.forEach(s => { if (s.avatarUrl) avatarById.set(s.id, s.avatarUrl); });

    // El que es vol pujar ha de passar el mateix esquema amb què es llegeix
    // (class-validation.ts): si no, el fitxer quedaria il·legible per a tothom.
    // Les dades en surten normalitzades igual que les de Drive (rúbriques,
    // nombres no finits...), perquè la fusió les vegi iguals.
    const localCheck = checkLocalClass({
      group: localGroup,
      students: storedStudents.map(withoutAvatar),
      activities: storedActivities.map(normalizeActivityRubric),
      grades: storedGrades,
    });
    if (!localCheck.ok) {
      throw new Error(
        `Hi ha dades de «${localGroup.name}» que no es poden desar a Google Drive: ${localCheck.message}. ` +
        "No s'ha pujat res per no deixar il·legible el fitxer de la classe; la teva feina continua en aquest dispositiu. " +
        "Corregeix aquesta dada i es tornarà a provar."
      );
    }
    const localStudentsForSync = localCheck.students;
    const localActivities = localCheck.activities;
    const localGrades = localCheck.grades;

    // 2. Ensure Google Drive app folder exists
    const appFolderId = await GoogleDriveClient.getOrCreateAppFolder();

    const sanitizedGroupName = localGroup.name.replace(/[^a-zA-Z0-9àèéíòóúÀÈÉÍÒÓÚçÇ·_-]/g, '_');
    const fileName = `Notes_${sanitizedGroupName}_${localGroup.academicYear}.json`;

    // Quin fitxer és el d'aquesta classe, i si n'hi ha de duplicats (drive-duplicates.ts).
    // Abans: si la classe no en tenia cap d'apuntat, se cercava pel NOM del fitxer, i si
    // el seu no es podia llegir se'n creava un de nou; dos ordinadors podien acabar
    // sincronitzant la mateixa classe amb fitxers diferents sense saber-ho.
    const classFiles = await resolveClassFiles(appFolderId, groupId, localGroup.driveFileId);
    let driveFileId = classFiles.canonicalId;
    // Es fusionen totes; a la paperera només hi van les que no comparteix ningú
    const duplicateFiles = [...classFiles.extras, ...classFiles.mergeOnly];
    // Avisos per al docent (sync-notices.ts): es mostren quan la sincronització acaba bé
    const notices: SyncNotice[] = [];
    const knownFileId = localGroup.driveFileId;
    if (classFiles.restored) {
      notices.push({ kind: 'SHARED_FILE_RESTORED', groupId, groupName: localGroup.name });
    } else if (classFiles.rejoinedShared) {
      notices.push({ kind: 'SHARED_FILE_REJOINED', groupId, groupName: localGroup.name });
    } else {
      if (knownFileId && driveFileId && driveFileId !== knownFileId && !duplicateFiles.some(d => d.id === knownFileId)) {
        notices.push({ kind: 'FILE_ADOPTED', groupId, groupName: localGroup.name });
      }
      if (classFiles.extras.length > 0) {
        notices.push({ kind: 'DUPLICATES_MERGED', groupId, groupName: localGroup.name, count: classFiles.extras.length });
      }
    }

    let mergedStudentsResult!: MergeOutcome<Student>;
    let mergedActivitiesResult!: MergeOutcome<Activity>;
    let mergedGradesResult!: MergeOutcome<Grade>;
    let mergedGroup: Group = { ...localGroup };
    /** Registre de qui hi desa (device-presence.ts) de cada còpia que es fusiona. */
    let presenceMaps: { devices?: DeviceMap; since?: string }[] = [];

    // 3-4. Baixar, fusionar i comprovar que ningú no ha escrit mentrestant.
    //
    // Abans es pujava el resultat sense mirar si el fitxer havia canviat des que
    // el vam llegir: dos co-tutors sincronitzant alhora feien que el segon
    // sobreescrivís el fitxer sencer del primer. Ara es torna a comprovar la
    // versió just abans d'escriure i, si ha canviat, es refà la fusió amb les
    // dades noves en lloc de trepitjar-les.
    for (let attempt = 1; ; attempt++) {
      const versionAtRead = driveFileId ? await GoogleDriveClient.getFileVersion(driveFileId) : null;

      // Si el fitxer no es pot llegir, NO s'escriu res (vegeu remote-read.ts).
      // Només un 404 explícit de Drive autoritza crear-ne un de nou.
      const remoteRead = await readRemoteForSync(driveFileId, id =>
        GoogleDriveClient.readJsonFile<SyncPayload>(id)
      );
      if (driveFileId && !remoteRead.driveFileId && readSharedFileIds().has(driveFileId)) {
        // Classe que ens va compartir un altre docent: una còpia nova seria només
        // nostra i ja no veuríem mai els seus canvis (ni ells els nostres)
        throw new Error(
          `No es pot obrir a Google Drive el fitxer compartit de «${localGroup.name}»: potser qui te la va compartir ` +
          "l'ha esborrat o t'ha tret l'accés. No s'ha desat res al núvol per no separar-vos en dues còpies; " +
          "la teva feina continua en aquest dispositiu. Demana-li que te la torni a compartir i obre " +
          "«Classes al Drive» → «Triar la classe al Drive»."
        );
      }
      if (driveFileId && !remoteRead.driveFileId) {
        // La classe ja tenia fitxer i ha desaparegut (i no se n'ha trobat cap altra
        // còpia, ni per la marca de la classe). Abans se'n creava un de nou en
        // silenci: si l'original tornava (paperera, un altre dispositiu), la feina
        // quedava separada en dos fitxers. Ara s'atura i decideix el docent.
        throw new Error(
          `No s'ha trobat a Google Drive el fitxer de «${localGroup.name}». No s'ha creat cap fitxer nou per no ` +
          "separar la feina en dues còpies; la teva feina continua en aquest dispositiu. Si l'has esborrat sense voler, " +
          "treu-lo de la paperera de Drive. Si vols començar un fitxer nou: «Ajustos de la Classe» → «Seguretat i " +
          "sincronització» → «Crear un fitxer nou a Drive»."
        );
      }
      driveFileId = remoteRead.driveFileId;

      // El que arriba de Drive pot venir d'un altre docent o haver estat alterat:
      // es valida amb el mateix esquema que les còpies abans de tocar IndexedDB.
      let remotePayload: SyncPayload | null = null;
      if (remoteRead.payload) {
        const validation = validateSyncPayload(remoteRead.payload);
        if (!validation.success) {
          throw new Error(
            "El fitxer d'aquesta classe a Google Drive té un format que Mestral no reconeix, " +
            "així que no s'ha fusionat ni sobreescrit. Els teus canvis segueixen desats en " +
            `aquest dispositiu. (${validation.errors.slice(0, 3).join(' · ')})`
          );
        }
        // L'esquema és més permissiu que el tipus (camps opcionals com createdAt):
        // el motor de fusió ja tracta aquests casos com les còpies restaurades.
        remotePayload = validation.data as unknown as SyncPayload;
        // Un enllaç equivocat a un altre fitxer barrejaria dues classes en una
        const foreign = foreignClassReason(remotePayload, groupId);
        if (foreign) {
          throw new Error(
            `El fitxer de Google Drive enllaçat amb «${localGroup.name}» no és d'aquesta classe (${foreign}). ` +
            "No s'ha fusionat ni sobreescrit res; la teva feina continua en aquest dispositiu. " +
            "Tria el fitxer correcte a «Classes al Drive» → «Triar la classe al Drive»."
          );
        }
      }
      presenceMaps = [remotePayload, ...duplicateFiles.map(d => d.payload)].map(p => ({ devices: p?.devices, since: p?.devicesSince }));

      // Fitxers duplicats de la mateixa classe: el seu contingut s'hi afegeix com si
      // fos del fitxer bo (guanya la versió més recent de cada element)
      for (const extra of duplicateFiles) {
        const e = extra.payload.entities;
        if (!remotePayload) {
          remotePayload = extra.payload;
          continue;
        }
        const r = remotePayload.entities;
        remotePayload = {
          ...remotePayload,
          entities: {
            group: new Date(e.group.updatedAt).getTime() > new Date(r.group.updatedAt).getTime() ? e.group : r.group,
            students: mergeEntities('student', r.students, e.students).merged,
            activities: mergeEntities('activity', r.activities, e.activities).merged,
            grades: mergeEntities('grade', r.grades, e.grades).merged,
          },
        };
      }

      const remoteStudentsRaw = remotePayload?.entities.students || [];
      // Els fitxers antics poden dur fotos: les recuperam en local i deixam de pujar-les.
      remoteStudentsRaw.forEach(s => {
        if (s.avatarUrl && !avatarById.has(s.id)) avatarById.set(s.id, s.avatarUrl);
      });

      const remoteStudents = remoteStudentsRaw.map(withoutAvatar);
      const remoteActivities = remotePayload?.entities.activities || [];
      const remoteGrades = remotePayload?.entities.grades || [];

      mergedStudentsResult = mergeEntities('student', localStudentsForSync, remoteStudents, localGroup.lastSyncedAt);
      mergedActivitiesResult = mergeEntities('activity', localActivities, remoteActivities, localGroup.lastSyncedAt);
      mergedGradesResult = mergeEntities('grade', localGrades, remoteGrades, localGroup.lastSyncedAt);

      mergedGroup = { ...localGroup };
      if (remotePayload?.entities.group) {
        const localTime = new Date(localGroup.updatedAt).getTime();
        const remoteTime = new Date(remotePayload.entities.group.updatedAt).getTime();
        if (remoteTime > localTime) {
          mergedGroup = {
            ...remotePayload.entities.group,
            driveFileId: driveFileId || localGroup.driveFileId,
            // L'autorització de pujar al núvol és una decisió d'aquest docent en
            // aquest dispositiu: no l'ha de poder canviar el fitxer remot.
            syncEnabled: localGroup.syncEnabled,
          };
        }
      }

      const versionBeforeWrite = driveFileId ? await GoogleDriveClient.getFileVersion(driveFileId) : null;
      if (driveFileId && versionAtRead !== versionBeforeWrite) {
        if (attempt >= MAX_SYNC_ATTEMPTS) {
          throw new Error(
            "Un altre docent està desant canvis en aquesta classe ara mateix. " +
            "Els teus canvis segueixen desats al teu dispositiu; es tornaran a enviar d'aquí a un moment."
          );
        }
        continue; // Refem la fusió amb la versió nova en lloc de sobreescriure-la.
      }

      break;
    }

    const totalAppliedRemote =
      mergedStudentsResult.appliedRemoteCount +
      mergedActivitiesResult.appliedRemoteCount +
      mergedGradesResult.appliedRemoteCount;

    const syncTimestamp = new Date().toISOString();

    // 4b. Registre de conflictes: desam la versió que ha perdut abans de sobreescriure
    //     la base de dades local, perquè el docent la pugui revisar i restaurar.
    const studentNameById = new Map(mergedStudentsResult.merged.map(s => [s.id, s.fullName]));
    const activityTitleById = new Map(mergedActivitiesResult.merged.map(a => [a.id, a.title]));

    const allConflicts: SyncConflict<BaseEntity>[] = [
      ...(mergedStudentsResult.conflicts as SyncConflict<BaseEntity>[]),
      ...(mergedActivitiesResult.conflicts as SyncConflict<BaseEntity>[]),
      ...(mergedGradesResult.conflicts as SyncConflict<BaseEntity>[]),
    ];

    appendConflicts(
      allConflicts.map(c => {
        const remoteWon = new Date(c.remoteUpdatedAt).getTime() > new Date(c.localUpdatedAt).getTime();
        const kept = remoteWon ? c.remoteItem : c.localItem;
        const discarded = remoteWon ? c.localItem : c.remoteItem;

        return {
          groupId,
          entityType: c.entityType,
          entityId: c.entityId,
          entityName: describeEntity(c.entityType, discarded, studentNameById, activityTitleById),
          keptSummary: summariseEntity(c.entityType, kept),
          discardedSummary: summariseEntity(c.entityType, discarded),
          keptUpdatedAt: remoteWon ? c.remoteUpdatedAt : c.localUpdatedAt,
          discardedUpdatedAt: remoteWon ? c.localUpdatedAt : c.remoteUpdatedAt,
          discardedWasLocal: remoteWon,
          keptBy: kept.updatedBy,
          discardedItem: discarded,
          detectedAt: syncTimestamp,
        };
      })
    );

    // 4c. Una cel·la (alumne + activitat) només pot tenir UNA nota. Si dos
    //     dispositius l'han omplert cadascun pel seu compte amb ids diferents,
    //     la fusió en duu dues i l'índex únic `student_activity` avortava la
    //     transacció: la sincronització fallava per sempre per a aquest grup.
    //     Ens quedam la més recent (criteri determinista: tots els dispositius
    //     arriben a la mateixa) i esborram l'altra en local.
    const { kept: finalGrades, dropped: duplicateGrades } = dedupeGradesByCell(mergedGradesResult.merged);

    if (duplicateGrades.length > 0) {
      // La nota que perd no s'esborra sense deixar rastre: va al registre de
      // conflictes com qualsevol altra, perquè el docent la pugui restaurar.
      const keptByCell = new Map(finalGrades.map(g => [`${g.studentId}__${g.activityId}`, g]));
      const localGradeIds = new Set(localGrades.map(g => g.id));
      appendConflicts(
        duplicateGrades.map(discarded => {
          const kept = keptByCell.get(`${discarded.studentId}__${discarded.activityId}`)!;
          return {
            groupId,
            entityType: 'grade' as const,
            entityId: discarded.id,
            entityName: describeEntity('grade', discarded, studentNameById, activityTitleById),
            keptSummary: summariseEntity('grade', kept),
            discardedSummary: summariseEntity('grade', discarded),
            keptUpdatedAt: kept.updatedAt,
            discardedUpdatedAt: discarded.updatedAt,
            discardedWasLocal: localGradeIds.has(discarded.id),
            keptBy: kept.updatedBy,
            discardedItem: discarded,
            detectedAt: syncTimestamp,
          };
        })
      );
    }

    // 4d. Abans d'escriure-hi canvis que vénen d'un altre dispositiu o docent, una
    //     còpia de la classe tal com és (snapshot-plan.ts): si la fusió s'equivoca,
    //     es pot tornar enrere. Una fallada aquí no atura la sincronització.
    if (totalAppliedRemote > 0 || duplicateGrades.length > 0) {
      try {
        await ensureDailySnapshot(groupId);
        await ensureBeforeSyncSnapshot(groupId);
      } catch (err) {
        console.warn('[SyncEngine] No s\'ha pogut fer la còpia abans de sincronitzar:', (err as Error)?.message);
      }
    }

    // 5. Update Local Database with Merged State.
    //    En local sí que hi tornam a posar la foto de cada alumne.
    //    `lastSyncedAt` encara NO s'avança: només quan la pujada hagi anat bé.
    //    Si no, una pujada fallida feia creure al motor que ja s'havia
    //    sincronitzat i les edicions següents es tractaven malament.
    const mergedStudentsLocal = mergedStudentsResult.merged.map(student => {
      const avatarUrl = avatarById.get(student.id);
      return avatarUrl ? { ...student, avatarUrl } : student;
    });

    //    Només s'escriu el que el docent NO ha tocat mentre durava la
    //    sincronització (vegeu bulkPutIfUnchanged): una nota posada durant
    //    aquests segons ja no torna al valor d'abans.
    // (el grup remot pot dur el lastSyncedAt d'un altre dispositiu: no ens val)
    const baselineOf = (list: BaseEntity[]) => new Map(list.map(e => [e.id, e.updatedAt]));
    const keptLocal = [
      ...(await nativeDb.bulkPutIfUnchanged('groups', [{ ...mergedGroup, lastSyncedAt: localGroup.lastSyncedAt }], baselineOf([localGroup]), SYNC_WRITE)),
      ...(await nativeDb.bulkPutIfUnchanged('students', mergedStudentsLocal, baselineOf(storedStudents), SYNC_WRITE)),
      ...(await nativeDb.bulkPutIfUnchanged('activities', mergedActivitiesResult.merged, baselineOf(storedActivities), SYNC_WRITE)),
    ];
    const baselineGrades = baselineOf(storedGrades);
    for (const duplicate of duplicateGrades) {
      const current = await nativeDb.get<Grade>('grades', duplicate.id);
      // Una nota duplicada que el docent ha tocat mentrestant no s'esborra
      if (current && baselineGrades.has(duplicate.id) && current.updatedAt !== baselineGrades.get(duplicate.id)) continue;
      await nativeDb.delete('grades', duplicate.id, SYNC_WRITE);
    }
    keptLocal.push(...(await nativeDb.bulkPutIfUnchanged('grades', finalGrades, baselineGrades, SYNC_WRITE)));
    if (keptLocal.length > 0) {
      console.info(`[SyncEngine] ${keptLocal.length} canvi(s) fets durant la sincronització es conserven; es pujaran a la següent.`);
    }

    // 6. Build the updated SyncPayload to push back to Google Drive
    const now = new Date(syncTimestamp);
    // Per dispositiu i compte: dues co-tutores al mateix ordinador són dues entrades
    const devices = mergePresence(presenceMaps.map(p => p.devices), presenceKey(getDeviceId(), userEmail), {
      email: userEmail,
      name: user?.name || undefined,
      label: thisDeviceLabel(),
      lastSyncedAt: syncTimestamp,
      appVersion: APP_VERSION,
    }, now);
    // (el registre d'abans de la v1.28.4 anava només per dispositiu: ja és a l'entrada nova)
    if (devices[getDeviceId()]?.email.toLowerCase() === userEmail.toLowerCase()) delete devices[getDeviceId()];
    const devicesSince = presenceMaps.map(p => p.since).filter((x): x is string => !!x).sort()[0] ?? syncTimestamp;
    const finalPayload: SyncPayload = {
      version: 1,
      groupId: mergedGroup.id,
      groupName: mergedGroup.name,
      academicYear: mergedGroup.academicYear,
      lastSyncedAt: syncTimestamp,
      syncedBy: userEmail,
      deviceOrigin: DEVICE_ID,
      devices,
      devicesSince,
      entities: {
        group: mergedGroup,
        students: mergedStudentsResult.merged, // sense fotos: mai pugen a Drive
        activities: mergedActivitiesResult.merged,
        grades: finalGrades,
      },
    };

    // 7. Write back to Google Drive. Es comprova que Drive ha desat exactament el
    //    que s'ha enviat (MD5): si no, no es diu «Tot desat» i es torna a provar.
    //    Una versió per dia es guarda per sempre a l'historial de Drive (es pot
    //    recuperar des del panell «Seguretat i sincronització»).
    const keepForever = !!driveFileId && shouldKeepRevision(driveFileId, localDay(new Date()));
    const written = await GoogleDriveClient.writeClassFile(fileName, finalPayload, groupId, appFolderId, driveFileId, { keepForever });
    // (si l'MD5 no quadra, es torna a llegir el fitxer i es compara el contingut:
    //  una falsa alarma no ha d'aturar mai la sincronització)
    if (written.verified === false && !(await sameContentInDrive(written.id, finalPayload))) {
      throw new Error(
        "Google Drive no ha desat exactament el que s'hi ha enviat (la comprovació després de desar no coincideix). " +
        "Els teus canvis continuen en aquest dispositiu; es tornarà a provar en un moment."
      );
    }
    if (keepForever) rememberKeptRevision(written.id, localDay(new Date()));
    const uploadedFileId = written.id;
    // Fitxers d'abans de la v1.28: se'ls posa la marca de la classe
    if (classFiles.needsMark && uploadedFileId === classFiles.canonicalId) {
      await GoogleDriveClient.markClassFile(uploadedFileId, groupId).catch(err =>
        console.warn('[SyncEngine] No s\'ha pogut marcar el fitxer de la classe:', (err as Error)?.message));
    }

    // 8. Ara sí: la pujada ha anat bé, deixam constància de la sincronització.
    //    Sobre el grup tal com és ara (el docent el pot haver canviat mentrestant).
    const latestGroup = (await nativeDb.get<Group>('groups', groupId)) ?? mergedGroup;
    await nativeDb.put('groups', { ...latestGroup, driveFileId: uploadedFileId, lastSyncedAt: syncTimestamp }, SYNC_WRITE);

    // 7b. Altres còpies compartides de la classe (un co-tutor hi pot estar desant):
    //     reben el mateix resultat, perquè qui les faci servir vegi la feina de tots.
    //     Si algú hi ha escrit mentrestant, no es trepitja: es fusionarà la propera vegada.
    for (const other of classFiles.mergeOnly) {
      try {
        if ((await GoogleDriveClient.getFileVersion(other.id)) !== other.version) continue;
        await GoogleDriveClient.writeClassFile(fileName, finalPayload, groupId, appFolderId, other.id);
      } catch (err) {
        console.warn('[SyncEngine] No s\'ha pogut actualitzar una altra còpia compartida:', (err as Error)?.message);
      }
    }

    notices.forEach(emitSyncNotice);
    // Docents amb accés que fa dies que no hi desen (no atura res: va a part)
    void warnSilentCotutors(groupId, latestGroup.name, uploadedFileId, devices, devicesSince, userEmail);

    // 9. Els duplicats ja són dins el fitxer bo. No s'esborren (ni a la paperera):
    //    es reanomenen «Fusionada_…» i es queden a la carpeta, per si de cas.
    //    Els compartits amb altres docents ni això: ells encara hi poden estar desant.
    for (const extra of classFiles.extras) {
      const newName = mergedFileName(extra.name, localDay(new Date()));
      if (newName === extra.name) continue;
      try {
        await GoogleDriveClient.renameFile(extra.id, newName);
        console.info(`[SyncEngine] Còpia duplicada de «${latestGroup.name}» fusionada i reanomenada (${extra.id}).`);
      } catch (err) {
        // Es tornarà a fusionar la propera vegada (és idempotent)
        console.warn('[SyncEngine] No s\'ha pogut reanomenar la còpia fusionada:', (err as Error)?.message);
      }
    }

    return {
      success: true,
      groupId,
      driveFileId: uploadedFileId,
      appliedRemoteChanges: totalAppliedRemote,
      uploadedLocalChanges: storedStudents.length + localActivities.length + localGrades.length,
      conflicts: [
        ...(mergedStudentsResult.conflicts as any),
        ...(mergedActivitiesResult.conflicts as any),
        ...(mergedGradesResult.conflicts as any),
      ],
      timestamp: syncTimestamp,
    };
  }
}

const trashCheckedGroups = new Set<string>();

/** El fitxer de Drive conté exactament aquestes dades? */
async function sameContentInDrive(fileId: string, payload: unknown): Promise<boolean> {
  try {
    return JSON.stringify(await GoogleDriveClient.readJsonFile<unknown>(fileId)) === JSON.stringify(payload);
  } catch {
    return false;
  }
}

// Una versió per dia i fitxer es guarda per sempre a l'historial de Drive
const KEPT_REVISION_KEY = 'mestral_kept_revision_v1';

function shouldKeepRevision(fileId: string, day: string): boolean {
  try {
    return JSON.parse(localStorage.getItem(KEPT_REVISION_KEY) || '{}')[fileId] !== day;
  } catch {
    return false;
  }
}

function rememberKeptRevision(fileId: string, day: string): void {
  try {
    const map = JSON.parse(localStorage.getItem(KEPT_REVISION_KEY) || '{}');
    map[fileId] = day;
    localStorage.setItem(KEPT_REVISION_KEY, JSON.stringify(map));
  } catch { /* sense emmagatzematge */ }
}

const COTUTOR_CHECK_KEY = 'mestral_cotutor_check_v1';
const COTUTOR_CHECK_EVERY_MS = 3 * 24 * 60 * 60_000;

/**
 * Avís si un docent amb accés a la classe fa dies que no hi desa (device-presence.ts).
 * Com a màxim cada 3 dies per classe: consulta els permisos del fitxer a Drive.
 */
async function warnSilentCotutors(
  groupId: string,
  groupName: string,
  fileId: string,
  devices: DeviceMap,
  devicesSince: string,
  myEmail: string
): Promise<void> {
  try {
    const checks: Record<string, number> = JSON.parse(localStorage.getItem(COTUTOR_CHECK_KEY) || '{}');
    if (Date.now() - (checks[groupId] ?? 0) < COTUTOR_CHECK_EVERY_MS) return;
    checks[groupId] = Date.now();
    localStorage.setItem(COTUTOR_CHECK_KEY, JSON.stringify(checks));
    const permissions = await GoogleDriveClient.listFilePermissions(fileId);
    const silent = silentCotutors(permissions, devices, devicesSince, myEmail, new Date());
    if (silent.length > 0) {
      emitSyncNotice({ kind: 'COTUTOR_SILENT', groupId, groupName, people: silent.map(p => p.name || p.email) });
    }
  } catch (err) {
    console.warn('[SyncEngine] No s\'ha pogut comprovar els co-tutors:', (err as Error)?.message);
  }
}

/**
 * El fitxer de Drive d'una classe i els seus duplicats (vegeu drive-duplicates.ts).
 * Si no es pot llistar Drive, se segueix amb el fitxer apuntat (com abans).
 */
async function resolveClassFiles(
  appFolderId: string,
  groupId: string,
  currentId: string | undefined
): Promise<{
  canonicalId: string | undefined;
  /** Es fusionen i es reanomenen «Fusionada_…». */
  extras: { id: string; name: string; payload: SyncPayload }[];
  /** Es fusionen però es queden (compartides amb altres docents) i reben el resultat. */
  mergeOnly: { id: string; name: string; payload: SyncPayload; version: string | null }[];
  /** S'ha tret de la paperera la còpia compartida de la classe. */
  restored: boolean;
  /** Aquest dispositiu torna al fitxer que li van compartir. */
  rejoinedShared: boolean;
  /** El fitxer bo encara no porta la marca de la classe. */
  needsMark: boolean;
}> {
  const unchanged = { canonicalId: currentId, extras: [], mergeOnly: [], restored: false, rejoinedShared: false, needsMark: false };
  let files: DriveFileInfo[];
  try {
    files = await GoogleDriveClient.listGroupDataFiles(appFolderId);
  } catch {
    return unchanged;
  }
  // També els que porten la marca de la classe, siguin on siguin (moguts de carpeta,
  // compartits amb un altre nom...). Si la cerca falla, n'hi ha prou amb el llistat.
  try {
    const marked = await GoogleDriveClient.findClassFiles(groupId);
    const byId = new Map(files.map(f => [f.id, f]));
    for (const f of marked) byId.set(f.id, { ...f, ...byId.get(f.id), groupId: f.groupId });
    files = [...byId.values()];
  } catch (err) {
    console.warn('[SyncEngine] No s\'ha pogut cercar per la marca de la classe:', (err as Error)?.message);
  }
  // De quina classe és cada fitxer (es llegeix una sola vegada i es recorda)
  const known = readFileGroups();
  const cache: Record<string, string> = {};
  const learnGroup = async (f: DriveFileInfo) => {
    if (!isClassFileName(f.name)) return;
    if (f.groupId) {
      cache[f.id] = f.groupId;
      return;
    }
    if (known[f.id]) {
      cache[f.id] = known[f.id];
      return;
    }
    try {
      const g = groupIdOfPayload(await GoogleDriveClient.readJsonFile<unknown>(f.id));
      if (g) cache[f.id] = g;
    } catch { /* il·legible ara: es provarà la propera vegada */ }
  };
  for (const f of files) await learnGroup(f);
  for (const f of files) if (f.sharedWithMe && (f.id === currentId || cache[f.id] === groupId)) rememberSharedFile(f.id);

  // La còpia compartida d'aquesta classe és a la paperera (hi va anar en unificar
  // duplicats amb la v1.26.1): es recupera, perquè els co-tutors hi continuen desant
  // (una vegada per classe cada cop que s'obre Mestral: és una consulta més a Drive)
  let restored = false;
  if (!trashCheckedGroups.has(groupId) && !files.some(f => f.sharedWithMe && f.id === currentId)) {
    trashCheckedGroups.add(groupId);
    try {
      const trashed = (await GoogleDriveClient.listTrashedClassFiles(appFolderId)).filter(f => f.shared);
      for (const f of trashed) await learnGroup(f);
      for (const id of trashedSharedToRestore(groupId, trashed, new Map(Object.entries(cache)))) {
        await GoogleDriveClient.restoreFile(id);
        files = [...files, trashed.find(f => f.id === id)!];
        restored = true;
        console.info(`[SyncEngine] Fitxer compartit de la classe recuperat de la paperera (${id}).`);
      }
    } catch (err) {
      console.warn('[SyncEngine] No s\'ha pogut revisar la paperera de Drive:', (err as Error)?.message);
    }
  }
  writeFileGroups(cache);

  const plan = planDuplicates(groupId, currentId, files, new Map(Object.entries(cache)));
  if (plan.skip) return unchanged;
  const readAll = async (ids: string[]) => {
    const out: { id: string; name: string; payload: SyncPayload; version: string | null }[] = [];
    for (const id of ids) {
      try {
        const version = await GoogleDriveClient.getFileVersion(id);
        const validation = validateSyncPayload(await GoogleDriveClient.readJsonFile<unknown>(id));
        if (validation.success && !foreignClassReason(validation.data as unknown as SyncPayload, groupId)) {
          out.push({ id, name: files.find(f => f.id === id)?.name ?? '', payload: validation.data as unknown as SyncPayload, version });
        }
      } catch { /* no es pot llegir: no es fusiona ni s'esborra */ }
    }
    return out;
  };
  const canonical = files.find(f => f.id === plan.canonicalId);
  return {
    canonicalId: plan.canonicalId,
    extras: await readAll(plan.extraIds),
    mergeOnly: await readAll(plan.mergeOnlyIds),
    restored,
    rejoinedShared: !!canonical?.sharedWithMe && plan.canonicalId !== currentId,
    needsMark: !!canonical && canonical.groupId !== groupId,
  };
}
