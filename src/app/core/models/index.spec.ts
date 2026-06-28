import {
  Manifest,
  BackupFile,
  ConflictType,
  MergeResult,
  WorkerInputMessage,
  WorkerOutputMessage,
  AppPhase,
} from './index';

describe('Domain Models', () => {
  describe('Manifest', () => {
    it('should allow constructing a valid manifest object', () => {
      const manifest: Manifest = {
        name: 'userData.db',
        creationDate: '2024-01-01T00:00:00.000Z',
        version: 1,
        type: 'backup',
        userDataBackup: {
          lastModifiedDate: '2024-01-01T00:00:00.000Z',
          deviceName: 'TestDevice',
          databaseName: 'userData.db',
          hash: 'a1b2c3d4e5f6a7b8c9d0e1f2a3b4c5d6e7f8a9b0',
          schemaVersion: 16,
        },
      };
      expect(manifest.name).toBe('userData.db');
      expect(manifest.userDataBackup.schemaVersion).toBe(16);
      expect(manifest.userDataBackup.deviceName).toBe('TestDevice');
    });
  });

  describe('BackupFile', () => {
    it('should allow constructing a valid BackupFile', () => {
      const file = new File(['test'], 'test.jwlibrary');
      const manifest: Manifest = {
        name: 'userData.db',
        creationDate: '2024-01-01T00:00:00.000Z',
        version: 1,
        type: 'backup',
        userDataBackup: {
          lastModifiedDate: '2024-01-01T00:00:00.000Z',
          deviceName: 'Device',
          databaseName: 'userData.db',
          hash: 'abc123',
          schemaVersion: 16,
        },
      };
      const backupFile: BackupFile = {
        id: crypto.randomUUID(),
        file,
        manifest,
        dbBytes: new Uint8Array([1, 2, 3]),
        priority: 0,
      };
      expect(backupFile.id).toBeDefined();
      expect(backupFile.file.name).toBe('test.jwlibrary');
      expect(backupFile.priority).toBe(0);
    });
  });

  describe('ConflictType', () => {
    it('should accept valid conflict types', () => {
      const types: ConflictType[] = ['note', 'usermark', 'bookmark'];
      expect(types).toHaveLength(3);
    });
  });

  describe('MergeResult', () => {
    it('should allow constructing a valid MergeResult', () => {
      const result: MergeResult = {
        mergedDbBytes: new Uint8Array([1, 2, 3]),
        conflicts: [],
        stats: {
          notesTotal: 10,
          notesMerged: 8,
          notesConflicted: 2,
          userMarksTotal: 5,
          userMarksMerged: 5,
          userMarksConflicted: 0,
          bookmarksTotal: 3,
          bookmarksMerged: 2,
          bookmarksConflicted: 1,
          locationsTotal: 20,
          tagsTotal: 15,
          playlistItemsTotal: 0,
        },
        completedAt: '2024-01-01T00:00:00.000Z',
      };
      expect(result.stats.notesMerged).toBe(8);
      expect(result.conflicts).toHaveLength(0);
      expect(result.completedAt).toBeDefined();
    });
  });

  describe('WorkerInputMessage', () => {
    it('should allow constructing a START_MERGE message', () => {
      const manifest: Manifest = {
        name: 'userData.db',
        creationDate: '2024-01-01T00:00:00.000Z',
        version: 1,
        type: 'backup',
        userDataBackup: {
          lastModifiedDate: '2024-01-01T00:00:00.000Z',
          deviceName: 'Device',
          databaseName: 'userData.db',
          hash: 'abc',
          schemaVersion: 16,
        },
      };
      const msg: WorkerInputMessage = {
        type: 'START_MERGE',
        payload: {
          backupFiles: [
            {
              dbBytes: new Uint8Array([1, 2, 3]),
              manifest,
              priority: 0,
            },
          ],
        },
      };
      expect(msg.type).toBe('START_MERGE');
      expect(msg.payload.backupFiles).toHaveLength(1);
    });
  });

  describe('WorkerOutputMessage', () => {
    it('should support PROGRESS message', () => {
      const msg: WorkerOutputMessage = {
        type: 'PROGRESS',
        payload: { percent: 50, step: 'Merging locations' },
      };
      expect(msg.type).toBe('PROGRESS');
      expect(msg.payload.percent).toBe(50);
    });

    it('should support COMPLETE message', () => {
      const msg: WorkerOutputMessage = {
        type: 'COMPLETE',
        payload: {
          mergedDbBytes: new Uint8Array(),
          conflicts: [],
          stats: {
            notesTotal: 0, notesMerged: 0, notesConflicted: 0,
            userMarksTotal: 0, userMarksMerged: 0, userMarksConflicted: 0,
            bookmarksTotal: 0, bookmarksMerged: 0, bookmarksConflicted: 0,
            locationsTotal: 0, tagsTotal: 0, playlistItemsTotal: 0,
          },
          completedAt: '2024-01-01T00:00:00.000Z',
        },
      };
      expect(msg.type).toBe('COMPLETE');
    });

    it('should support ERROR message', () => {
      const msg: WorkerOutputMessage = {
        type: 'ERROR',
        payload: { message: 'Something went wrong' },
      };
      expect(msg.type).toBe('ERROR');
      expect(msg.payload.message).toBe('Something went wrong');
    });
  });

  describe('AppPhase', () => {
    it('should accept all application phases', () => {
      const phases: AppPhase[] = ['upload', 'priority', 'merging', 'conflicts', 'export'];
      expect(phases).toHaveLength(5);
      expect(phases[0]).toBe('upload');
      expect(phases[4]).toBe('export');
    });
  });
});
