import { TestBed } from '@angular/core/testing';
import { zipSync, strToU8 } from 'fflate';
import { BackupParserService } from './backup-parser.service';
import type { Manifest } from '../models';

function createJwLibraryZip(
  schemaVersion = 16,
  overrides?: { userDataBackup?: Partial<Manifest['userDataBackup']> }
): Blob {
  const manifest: Manifest = {
    name: 'userData.db',
    creationDate: '2024-01-01T00:00:00.000Z',
    version: 1,
    type: 'backup',
    userDataBackup: {
      lastModifiedDate: '2024-01-01T00:00:00.000Z',
      deviceName: 'TestDevice',
      databaseName: 'userData.db',
      hash: 'abc123',
      schemaVersion,
      ...overrides?.userDataBackup,
    },
  };

  const zipped = zipSync({
    'manifest.json': strToU8(JSON.stringify(manifest)),
    'userData.db': new Uint8Array([0, 1, 2, 3, 4]),
  });

  return new Blob([zipped], { type: 'application/octet-stream' });
}

describe('BackupParserService', () => {
  let service: BackupParserService;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    service = TestBed.inject(BackupParserService);
  });

  it('should parse a valid .jwlibrary file', async () => {
    const blob = createJwLibraryZip();
    const file = new File([blob], 'backup.jwlibrary');
    const result = await service.parseBackupFile(file);

    expect(result.id).toBeDefined();
    expect(result.file.name).toBe('backup.jwlibrary');
    expect(result.manifest.userDataBackup.schemaVersion).toBe(16);
    expect(result.manifest.userDataBackup.deviceName).toBe('TestDevice');
    expect(result.dbBytes.length).toBe(5);
  });

  it('should reject a file without .jwlibrary extension', async () => {
    const blob = createJwLibraryZip();
    const file = new File([blob], 'backup.zip');

    await expect(service.parseBackupFile(file)).rejects.toThrow(
      /must have .jwlibrary extension/
    );
  });

  it('should reject a file with schemaVersion !== 16', async () => {
    const blob = createJwLibraryZip(15);
    const file = new File([blob], 'backup.jwlibrary');

    await expect(service.parseBackupFile(file)).rejects.toThrow(
      /Unsupported schema version: 15/
    );
  });

  it('should reject a file missing manifest.json', async () => {
    const zipped = zipSync({
      'userData.db': new Uint8Array([0, 1, 2]),
    });
    const blob = new Blob([zipped], { type: 'application/octet-stream' });
    const file = new File([blob], 'backup.jwlibrary');

    await expect(service.parseBackupFile(file)).rejects.toThrow(
      /Missing manifest.json/
    );
  });

  it('should reject an invalid ZIP file', async () => {
    const file = new File(['not a zip'], 'backup.jwlibrary');

    await expect(service.parseBackupFile(file)).rejects.toThrow(
      /not a valid ZIP archive/
    );
  });

  it('should reject a file missing userData.db', async () => {
    const manifest = {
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
    const zipped = zipSync({
      'manifest.json': strToU8(JSON.stringify(manifest)),
    });
    const blob = new Blob([zipped], { type: 'application/octet-stream' });
    const file = new File([blob], 'backup.jwlibrary');

    await expect(service.parseBackupFile(file)).rejects.toThrow(
      /Missing userData.db/
    );
  });
});
