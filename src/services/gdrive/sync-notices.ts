/**
 * src/services/gdrive/sync-notices.ts
 *
 * Avisos per al docent sobre el fitxer de Drive d'una classe.
 *
 * PER QUÈ: si el fitxer d'una classe desapareixia de Drive (esborrat o mogut) o hi
 * havia dues còpies de la mateixa classe, Mestral ho arreglava en silenci. El
 * docent no sabia que potser tenia feina en un altre ordinador o que havia esborrat
 * un fitxer sense voler. Ara la sincronització en deixa constància (un esdeveniment
 * que l'App mostra com a avís) quan ha acabat bé, amb les dades ja a lloc.
 */

export const SYNC_NOTICE_EVENT = 'mestral-sync-notice';

export type SyncNoticeKind =
  /** El fitxer apuntat ja no hi era i no n'hi havia cap altre: se n'ha creat un de nou. */
  | 'FILE_RECREATED'
  /** El fitxer apuntat ja no hi era: s'ha fet servir una altra còpia de la classe. */
  | 'FILE_ADOPTED'
  /** Hi havia diverses còpies de la classe: s'han unificat. */
  | 'DUPLICATES_MERGED'
  /** La còpia compartida amb altres docents era a la paperera: s'ha recuperat. */
  | 'SHARED_FILE_RESTORED'
  /** Aquest dispositiu desava en una còpia pròpia d'una classe compartida: torna al fitxer compartit. */
  | 'SHARED_FILE_REJOINED'
  /** Un docent amb accés a la classe fa dies que no hi desa (potser desa en un altre fitxer). */
  | 'COTUTOR_SILENT';

export interface SyncNotice {
  kind: SyncNoticeKind;
  groupId: string;
  groupName: string;
  /** Quantes còpies sobrants s'han fusionat (DUPLICATES_MERGED). */
  count?: number;
  /** Docents que fa dies que no hi desen (COTUTOR_SILENT). */
  people?: string[];
}

export function describeSyncNotice(n: SyncNotice): { title: string; description: string } {
  const name = `«${n.groupName}»`;
  switch (n.kind) {
    case 'FILE_RECREATED':
      return {
        title: `No s'ha trobat a Drive el fitxer de ${name}`,
        description:
          "Potser s'ha esborrat o mogut des de Google Drive. S'ha creat un fitxer nou amb les dades d'aquest dispositiu. " +
          "Si tens aquesta classe en un altre ordinador, obre-la allà amb Mestral perquè s'hi afegeixi la seva feina. " +
          "Si l'has esborrat sense voler, el trobaràs a la paperera de Drive.",
      };
    case 'FILE_ADOPTED':
      return {
        title: `El fitxer de Drive de ${name} ha canviat`,
        description:
          "El fitxer que feia servir aquest dispositiu ja no hi era, però a Drive n'hi havia una altra còpia de la mateixa " +
          "classe: s'ha fet servir aquesta i s'hi han afegit les dades d'aquí. No s'ha perdut res.",
      };
    case 'DUPLICATES_MERGED': {
      const copies = (n.count ?? 1) + 1;
      return {
        title: `${copies} còpies de ${name} a Drive s'han unificat`,
        description:
          `Diversos ordinadors desaven aquesta classe en fitxers diferents i no es veien entre ells. Ara tota la feina és en un ` +
          `sol fitxer. Les còpies sobrants no s'esborren: es queden a la carpeta de Mestral del teu Drive amb el nom ` +
          `«Fusionada_…», per si de cas.`,
      };
    }
    case 'COTUTOR_SILENT': {
      const people = n.people ?? [];
      const who = people.length <= 1 ? (people[0] ?? 'Un docent') : `${people.slice(0, -1).join(', ')} i ${people[people.length - 1]}`;
      const plural = people.length > 1;
      return {
        title: `${who} ${plural ? 'fa dies que no desen' : 'fa dies que no desa'} a ${name}`,
        description:
          `${plural ? 'Tenen' : 'Té'} accés a aquesta classe, però el fitxer de Drive no en registra cap desat recent. ` +
          `Si ${plural ? 'hi han treballat' : 'hi ha treballat'}, pot ser que el seu Mestral desi en un altre fitxer i no vegeu ` +
          `la feina de l'altre. Obriu tots dos «Configuració de la classe» → «Seguretat i sincronització» i comprovau que ` +
          `hi surt el mateix fitxer.`,
      };
    }
    case 'SHARED_FILE_RESTORED':
      return {
        title: `S'ha recuperat el fitxer compartit de ${name}`,
        description:
          "Una versió anterior de Mestral, en unificar còpies duplicades, havia enviat a la paperera la còpia que compartiu " +
          "amb altres docents. S'ha tret de la paperera i s'hi ha afegit la feina d'aquí: ara tots tornau a treballar " +
          "sobre el mateix fitxer. Quan els altres docents obrin Mestral, hi veuran els teus canvis i tu els seus.",
      };
    case 'SHARED_FILE_REJOINED':
      return {
        title: `${name} torna a anar amb el fitxer compartit`,
        description:
          "Aquest dispositiu desava la classe en una còpia pròpia i no veia els canvis dels altres docents (ni ells els teus). " +
          "S'hi ha afegit la teva feina i ara tots treballau sobre el mateix fitxer. La còpia pròpia no s'esborra: es queda " +
          "a la carpeta de Mestral del teu Drive amb el nom «Fusionada_…», per si de cas.",
      };
  }
}

export function emitSyncNotice(notice: SyncNotice): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent<SyncNotice>(SYNC_NOTICE_EVENT, { detail: notice }));
}
