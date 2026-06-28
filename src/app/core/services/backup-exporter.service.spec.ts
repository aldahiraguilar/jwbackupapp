import { TestBed } from '@angular/core/testing';
import { unzipSync, strToU8 } from 'fflate';
import { BackupExporterService } from './backup-exporter.service';
import type { Manifest } from '../models';

function readBlobBytes(blob: Blob): Promise<Uint8Array> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(new Uint8Array(reader.result as ArrayBuffer));
    reader.onerror = () => reject(new Error('Failed to read blob'));
    reader.readAsArrayBuffer(blob);
  });
}

describe('BackupExporterService', () => {
  let service: BackupExporterService;

  const sampleManifest: Manifest = {
    name: 'userData.db',
    creationDate: '2024-01-01T00:00:00.000Z',
    version: 1,
    type: 'backup',
    userDataBackup: {
      lastModifiedDate: '2024-01-01T00:00:00.000Z',
      deviceName: 'SourceDevice',
      databaseName: 'userData.db',
      hash: 'abc123',
      schemaVersion: 16,
    },
  };

  beforeEach(() => {
    TestBed.configureTestingModule({});
    service = TestBed.inject(BackupExporterService);
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });

  it('should export a Blob with correct MIME type', async () => {
    const dbBytes = new Uint8Array([1, 2, 3, 4, 5]);
    const blob = await service.exportBackup(dbBytes, sampleManifest);
    expect(blob).toBeInstanceOf(Blob);
    expect(blob.type).toBe('application/octet-stream');
  });

  it('should compute SHA-1 hash of dbBytes and include it in manifest', async () => {
    const dbBytes = new Uint8Array([1, 2, 3, 4, 5]);
    const blob = await service.exportBackup(dbBytes, sampleManifest);

    const zipBytes = await readBlobBytes(blob);
    const unzipped = unzipSync(zipBytes);

    const manifestText = new TextDecoder().decode(unzipped['manifest.json']);
    const manifest = JSON.parse(manifestText) as Manifest;

    expect(manifest.userDataBackup.schemaVersion).toBe(16);
    expect(manifest.userDataBackup.deviceName).toBe('JW Backup Merger');
    expect(manifest.userDataBackup.hash).toMatch(/^[0-9a-f]{40}$/);
  });

  it('should compute correct SHA-1 hash for known input', async () => {
    const dbBytes = new Uint8Array([104, 101, 108, 108, 111]); // "hello"
    const blob = await service.exportBackup(dbBytes, sampleManifest);

    const zipBytes = await readBlobBytes(blob);
    const unzipped = unzipSync(zipBytes);
    const manifestText = new TextDecoder().decode(unzipped['manifest.json']);
    const manifest = JSON.parse(manifestText) as Manifest;

    // SHA-1 of "hello" (UTF-8) = aaf4c61ddcc5e8a2dabede0f3b482cd9aea9434d
    expect(manifest.userDataBackup.hash).toBe(
      'aaf4c61ddcc5e8a2dabede0f3b482cd9aea9434d'
    );
  });

  it('should include userData.db and default_thumbnail.png in output ZIP', async () => {
    const dbBytes = new Uint8Array([10, 20, 30]);
    const blob = await service.exportBackup(dbBytes, sampleManifest);

    const zipBytes = await readBlobBytes(blob);
    const unzipped = unzipSync(zipBytes);

    expect(unzipped['manifest.json']).toBeDefined();
    expect(unzipped['userData.db']).toBeDefined();
    expect(unzipped['default_thumbnail.png']).toBeDefined();

    // Verify userData.db content is preserved
    const outputDb = new Uint8Array(unzipped['userData.db']);
    expect(Array.from(outputDb)).toEqual([10, 20, 30]);
  });

  it('should populate creationDate in the manifest', async () => {
    const dbBytes = new Uint8Array();
    const blob = await service.exportBackup(dbBytes, sampleManifest);

    const zipBytes = await readBlobBytes(blob);
    const unzipped = unzipSync(zipBytes);
    const manifestText = new TextDecoder().decode(unzipped['manifest.json']);
    const manifest = JSON.parse(manifestText) as Manifest;

    expect(manifest.creationDate).toBeDefined();
    expect(() => new Date(manifest.creationDate)).not.toThrow();
    expect(manifest.name).toBe('userData.db');
  });
});
