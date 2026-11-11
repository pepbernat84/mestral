/**
 * src/types/sync.ts
 * Types for Google Drive Synchronization, Auth, and LWW-CRDT payload envelopes
 */

import { Group, Student, Activity, Grade } from './models';
import type { DeviceMap } from '../services/gdrive/device-presence';

export type SyncStatus = 'IDLE' | 'PENDING' | 'SYNCING' | 'OFFLINE' | 'ERROR' | 'SUCCESS' | 'CONFLICT';

export interface GoogleUser {
  email: string;
  name: string;
  picture?: string;
}

export interface DriveFileInfo {
  id: string;
  name: string;
  modifiedTime: string;
  sharedWithMe: boolean;
  /** Compartit amb algú (Drive `shared`): per a un fitxer propi, té co-tutors. */
  shared?: boolean;
  /** Classe del fitxer segons la seva marca a Drive (appProperties), si en té. */
  groupId?: string;
  owners: { displayName: string; emailAddress: string }[];
  size?: string;
}

/**
 * The full group state envelope stored as a JSON file in Google Drive
 * e.g. "Notes_6A_2025-2026.json"
 */
export interface SyncPayload {
  version: number; // schema version e.g. 1
  groupId: string;
  groupName: string;
  academicYear: string;
  lastSyncedAt: string; // ISO timestamp
  syncedBy: string; // Teacher Email
  deviceOrigin: string; // Device client UUID
  /** Qui hi desa i des de quin dispositiu (vegeu gdrive/device-presence.ts). */
  devices?: DeviceMap;
  /** Des de quan el fitxer registra `devices`. */
  devicesSince?: string;
  entities: {
    group: Group;
    students: Student[];
    activities: Activity[];
    grades: Grade[];
  };
}

export interface SyncConflict<T> {
  entityId: string;
  entityType: 'group' | 'student' | 'activity' | 'grade';
  entityName?: string;
  localItem: T;
  remoteItem: T;
  localUpdatedAt: string;
  remoteUpdatedAt: string;
  /** Camps que tots dos costats han canviat amb valors diferents (fusió camp per camp). */
  fields?: string[];
}

export interface SyncResult {
  success: boolean;
  groupId: string;
  driveFileId: string;
  appliedRemoteChanges: number;
  uploadedLocalChanges: number;
  conflicts: SyncConflict<unknown>[];
  timestamp: string;
  errorMessage?: string;
}
