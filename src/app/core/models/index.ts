/** JWLibrary backup manifest. */
export interface Manifest {
  name: string;
  creationDate: string;
  version: number;
  type: string;
  userDataBackup: {
    lastModifiedDate: string;
    deviceName: string;
    databaseName: string;
    hash: string;
    schemaVersion: number;
  };
}

/** A parsed backup file ready for merging. */
export interface BackupFile {
  id: string;
  file: File;
  manifest: Manifest;
  dbBytes: Uint8Array;
  priority: number;
}

/** Entry displayed in the device priority list. */
export interface DeviceEntry {
  id: string;
  deviceName: string;
  fileName: string;
  fileSize: number;
  priority: number;
  manifest: Manifest;
}

export type ConflictType = 'note' | 'usermark' | 'bookmark';

export interface ConflictVersion {
  sourceDeviceId: string;
  sourceDeviceName: string;
  data: Record<string, unknown>;
  lastModified: string;
}

export interface Conflict {
  id: string;
  type: ConflictType;
  entityGuid: string;
  versions: ConflictVersion[];
  resolvedVersionIndex: number | null;
}

export interface MergeStats {
  notesTotal: number;
  notesMerged: number;
  notesConflicted: number;
  userMarksTotal: number;
  userMarksMerged: number;
  userMarksConflicted: number;
  bookmarksTotal: number;
  bookmarksMerged: number;
  bookmarksConflicted: number;
  locationsTotal: number;
  tagsTotal: number;
  playlistItemsTotal: number;
}

export interface MergeResult {
  mergedDbBytes: Uint8Array;
  conflicts: Conflict[];
  stats: MergeStats;
  completedAt: string;
}

export type WorkerInputMessage =
  | {
      type: 'START_MERGE';
      payload: {
        backupFiles: Array<{
          dbBytes: Uint8Array;
          manifest: Manifest;
          priority: number;
        }>;
        locateFileBase?: string;
      };
    }
  | {
      type: 'APPLY_RESOLUTIONS';
      payload: {
        resolvedConflicts: Conflict[];
      };
    };

export type WorkerOutputMessage =
  | { type: 'PROGRESS'; payload: { percent: number; step: string } }
  | { type: 'COMPLETE'; payload: MergeResult }
  | { type: 'APPLY_COMPLETE'; payload: { mergedDbBytes: Uint8Array } }
  | { type: 'ERROR'; payload: { message: string } };

export type AppPhase = 'upload' | 'priority' | 'merging' | 'conflicts' | 'export';
