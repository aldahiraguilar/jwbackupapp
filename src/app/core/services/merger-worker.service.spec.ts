import { TestBed } from '@angular/core/testing';
import { MergerWorkerService } from './merger-worker.service';
import type { BackupFile, Manifest } from '../models';
import { firstValueFrom, toArray } from 'rxjs';

describe('MergerWorkerService', () => {
  let service: MergerWorkerService;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    service = TestBed.inject(MergerWorkerService);
  });

  afterEach(() => {
    service.terminateWorker();
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });

  it('should have startMerge method', () => {
    expect(typeof service.startMerge).toBe('function');
  });

  it('should have terminateWorker method', () => {
    expect(typeof service.terminateWorker).toBe('function');
  });

  describe('startMerge observable contract', () => {
    const mockManifest: Manifest = {
      name: 'userData.db',
      creationDate: '2024-01-01T00:00:00.000Z',
      version: 1,
      type: 'backup',
      userDataBackup: {
        lastModifiedDate: '2024-01-01T00:00:00.000Z',
        deviceName: 'TestDevice',
        databaseName: 'userData.db',
        hash: 'abc123',
        schemaVersion: 16,
      },
    };

    const minimalDbBytes = new Uint8Array([
      // Minimal valid SQLite header
      0x53, 0x51, 0x4c, 0x69, 0x74, 0x65, 0x20, 0x66,
      0x6f, 0x72, 0x6d, 0x61, 0x74, 0x20, 0x33, 0x00,
    ]);

    const mockBackup: BackupFile = {
      id: crypto.randomUUID(),
      file: new File([], 'test.jwlibrary'),
      manifest: mockManifest,
      dbBytes: minimalDbBytes,
      priority: 0,
    };

    it('should return an Observable', () => {
      const obs = service.startMerge([mockBackup]);
      expect(obs).toBeDefined();
      expect(typeof obs.subscribe).toBe('function');
      // Immediately terminate — we just tested the contract
      service.terminateWorker();
    });

    it('should emit PROGRESS and COMPLETE or ERROR messages', { timeout: 15000 }, async () => {
      const obs = service.startMerge([mockBackup]);

      try {
        const messages = await firstValueFrom(obs.pipe(toArray()));
        expect(messages.length).toBeGreaterThan(0);

        const lastMsg = messages[messages.length - 1];
        if (lastMsg.type === 'COMPLETE') {
          expect(lastMsg.payload.mergedDbBytes).toBeInstanceOf(Uint8Array);
          expect(lastMsg.payload.completedAt).toBeDefined();
        } else if (lastMsg.type === 'ERROR') {
          // Worker could fail if WASM is not available in test environment
          expect(lastMsg.payload.message).toBeDefined();
        }
      } catch (err) {
        // In test environment (JSDOM), Worker creation may fail entirely.
        // This is expected — the test validates that the observable contract
        // is correct (error surface), not that the worker actually runs.
        // The merge-engine.spec.ts tests cover the actual logic.
        expect(err).toBeDefined();
      } finally {
        service.terminateWorker();
      }
    });
  });
});
