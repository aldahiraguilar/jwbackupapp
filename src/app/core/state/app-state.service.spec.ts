import { TestBed } from '@angular/core/testing';
import { AppStateService } from './app-state.service';
import type { BackupFile, Manifest } from '../models';

function createMockDeviceName(name: string, hash = 'abc123'): BackupFile['manifest'] {
  return {
    name: 'userData.db',
    creationDate: '2024-01-01T00:00:00.000Z',
    version: 1,
    type: 'backup',
    userDataBackup: {
      lastModifiedDate: '2024-01-01T00:00:00.000Z',
      deviceName: name,
      databaseName: 'userData.db',
      hash,
      schemaVersion: 16,
    },
  };
}

let _callCount = 0;

function createMockBackupFile(deviceName = 'TestDevice', hash?: string): BackupFile {
  const effectiveHash = hash ?? `uniq-hash-${++_callCount}`;
  return {
    id: crypto.randomUUID(),
    file: new File([], `${deviceName}.jwlibrary`),
    manifest: createMockDeviceName(deviceName, effectiveHash),
    dbBytes: new Uint8Array([0, 1, 2, 3]),
    priority: 0,
  };
}

describe('AppStateService', () => {
  let service: AppStateService;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    service = TestBed.inject(AppStateService);
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });

  // ── addDevice ─────────────────────────────────────────

  describe('addDevice', () => {
    it('adds a device entry and its backup file', () => {
      const backup = createMockBackupFile();
      service.addDevice(backup);

      expect(service.devices()).toHaveLength(1);
      expect(service.backupFiles()).toHaveLength(1);
      expect(service.devices()[0].deviceName).toBe('TestDevice');
      expect(service.devices()[0].priority).toBe(1);
    });

    it('assigns sequential priorities', () => {
      service.addDevice(createMockBackupFile('Device A'));
      service.addDevice(createMockBackupFile('Device B'));

      expect(service.devices()).toHaveLength(2);
      expect(service.devices()[0].priority).toBe(1);
      expect(service.devices()[1].priority).toBe(2);
    });

    it('skips duplicate hash and sets warning', () => {
      const a = createMockBackupFile('Device A', 'same-hash');
      const b = createMockBackupFile('Device B', 'same-hash'); // same hash as a

      service.addDevice(a);
      service.addDevice(b);

      expect(service.devices()).toHaveLength(1);
      expect(service.backupFiles()).toHaveLength(1);
      expect(service.warningMessage()).toContain('same hash');
    });

    it('skips duplicate deviceName + hash combo', () => {
      const a = createMockBackupFile('Device A', 'same-hash');
      const b = createMockBackupFile('Device A', 'same-hash'); // same name, same hash

      service.addDevice(a);
      service.addDevice(b);

      expect(service.devices()).toHaveLength(1);
      expect(service.warningMessage()).toContain('same hash');
    });

    it('clears warning on successful non-duplicate add', () => {
      service.addDevice(createMockBackupFile('Device A'));
      expect(service.warningMessage()).toBeNull();
    });
  });

  // ── removeDevice ──────────────────────────────────────

  describe('removeDevice', () => {
    it('removes a device and recalculates priorities', () => {
      const a = createMockBackupFile('Device A');
      const b = createMockBackupFile('Device B');
      service.addDevice(a);
      service.addDevice(b);

      service.removeDevice(a.id);

      expect(service.devices()).toHaveLength(1);
      expect(service.devices()[0].id).toBe(b.id);
      expect(service.devices()[0].priority).toBe(1);
      expect(service.backupFiles()).toHaveLength(1);
    });

    it('does nothing for a non-existent id', () => {
      service.addDevice(createMockBackupFile());
      service.removeDevice('no-such-id');

      expect(service.devices()).toHaveLength(1);
    });
  });

  // ── reorderDevices ────────────────────────────────────

  describe('reorderDevices', () => {
    it('reorders devices and reassigns priorities', () => {
      const a = createMockBackupFile('Device A');
      const b = createMockBackupFile('Device B');
      service.addDevice(a);
      service.addDevice(b);

      // Swap order
      const newOrder = [service.devices()[1], service.devices()[0]];
      service.reorderDevices(newOrder);

      expect(service.devices()[0].id).toBe(b.id);
      expect(service.devices()[0].priority).toBe(1);
      expect(service.devices()[1].id).toBe(a.id);
      expect(service.devices()[1].priority).toBe(2);
    });
  });

  // ── canProceedToMerge ─────────────────────────────────

  describe('canProceedToMerge', () => {
    it('is false with fewer than 2 devices', () => {
      service.addDevice(createMockBackupFile());
      expect(service.canProceedToMerge()).toBe(false);
    });

    it('is true with 2 or more devices', () => {
      service.addDevice(createMockBackupFile('Device A'));
      service.addDevice(createMockBackupFile('Device B'));
      expect(service.canProceedToMerge()).toBe(true);
    });
  });

  // ── canExport ─────────────────────────────────────────

  describe('canExport', () => {
    it('is false when there is no merge result', () => {
      expect(service.canExport()).toBe(false);
    });

    it('is true when merge result has no conflicts', () => {
      service.setMergeResult({
        mergedDbBytes: new Uint8Array([1, 2, 3]),
        conflicts: [],
        stats: {
          notesTotal: 0,
          notesMerged: 0,
          notesConflicted: 0,
          userMarksTotal: 0,
          userMarksMerged: 0,
          userMarksConflicted: 0,
          bookmarksTotal: 0,
          bookmarksMerged: 0,
          bookmarksConflicted: 0,
          locationsTotal: 0,
          tagsTotal: 0,
          playlistItemsTotal: 0,
        },
        completedAt: new Date().toISOString(),
      });
      expect(service.canExport()).toBe(true);
    });

    it('is false when unresolved conflicts exist', () => {
      service.setMergeResult({
        mergedDbBytes: new Uint8Array([1, 2, 3]),
        conflicts: [
          {
            id: 'c1',
            type: 'note',
            entityGuid: 'guid-1',
            versions: [],
            resolvedVersionIndex: null,
          },
        ],
        stats: {
          notesTotal: 0,
          notesMerged: 0,
          notesConflicted: 0,
          userMarksTotal: 0,
          userMarksMerged: 0,
          userMarksConflicted: 0,
          bookmarksTotal: 0,
          bookmarksMerged: 0,
          bookmarksConflicted: 0,
          locationsTotal: 0,
          tagsTotal: 0,
          playlistItemsTotal: 0,
        },
        completedAt: new Date().toISOString(),
      });
      expect(service.canExport()).toBe(false);
    });
  });

  // ── setMergeResult ────────────────────────────────────

  describe('setMergeResult', () => {
    it('stores the result and transitions to conflicts phase', () => {
      const result = {
        mergedDbBytes: new Uint8Array([1]),
        conflicts: [],
        stats: {
          notesTotal: 0,
          notesMerged: 0,
          notesConflicted: 0,
          userMarksTotal: 0,
          userMarksMerged: 0,
          userMarksConflicted: 0,
          bookmarksTotal: 0,
          bookmarksMerged: 0,
          bookmarksConflicted: 0,
          locationsTotal: 0,
          tagsTotal: 0,
          playlistItemsTotal: 0,
        },
        completedAt: new Date().toISOString(),
      };
      service.setMergeResult(result);

      expect(service.mergeResult()).toBe(result);
      expect(service.appPhase()).toBe('conflicts');
    });
  });

  // ── resolveConflict ───────────────────────────────────

  describe('resolveConflict', () => {
    it('marks a conflict as resolved with the given version index', () => {
      service.setMergeResult({
        mergedDbBytes: new Uint8Array([1, 2, 3]),
        conflicts: [
          {
            id: 'c1',
            type: 'note',
            entityGuid: 'guid-1',
            versions: [],
            resolvedVersionIndex: null,
          },
        ],
        stats: {
          notesTotal: 0,
          notesMerged: 0,
          notesConflicted: 0,
          userMarksTotal: 0,
          userMarksMerged: 0,
          userMarksConflicted: 0,
          bookmarksTotal: 0,
          bookmarksMerged: 0,
          bookmarksConflicted: 0,
          locationsTotal: 0,
          tagsTotal: 0,
          playlistItemsTotal: 0,
        },
        completedAt: new Date().toISOString(),
      });

      service.resolveConflict('c1', 1);

      expect(service.mergeResult()!.conflicts[0].resolvedVersionIndex).toBe(1);
    });
  });

  // ── setError / errorMessage ───────────────────────────

  describe('errorMessage', () => {
    it('can be set and cleared', () => {
      service.setError('Something went wrong');
      expect(service.errorMessage()).toBe('Something went wrong');

      service.setError(null);
      expect(service.errorMessage()).toBeNull();
    });
  });

  // ── reset ─────────────────────────────────────────────

  describe('reset', () => {
    it('restores all state to initial defaults', () => {
      service.addDevice(createMockBackupFile());
      service.setError('Oops');
      service.setAppPhase('merging');

      service.reset();

      expect(service.devices()).toHaveLength(0);
      expect(service.backupFiles()).toHaveLength(0);
      expect(service.mergeResult()).toBeNull();
      expect(service.appPhase()).toBe('upload');
      expect(service.mergeProgress()).toBeNull();
      expect(service.errorMessage()).toBeNull();
    });
  });
});
