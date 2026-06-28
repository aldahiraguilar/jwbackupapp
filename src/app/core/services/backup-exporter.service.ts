import { Injectable } from '@angular/core';
import { zipSync, strToU8 } from 'fflate';
import type { Manifest } from '../models';

// Minimal valid 1x1 dark-gray PNG (87 bytes)
const MINIMAL_PNG_BYTES = new Uint8Array([
  0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, // PNG signature
  0x00, 0x00, 0x00, 0x0D, 0x49, 0x48, 0x44, 0x52, // IHDR chunk
  0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01, // 1x1 pixel
  0x08, 0x02, 0x00, 0x00, 0x00, 0x90, 0x77, 0x53, // 8-bit grayscale
  0xDE, 0x00, 0x00, 0x00, 0x0C, 0x49, 0x44, 0x41, // IDAT chunk
  0x54, 0x08, 0xD7, 0x63, 0x60, 0x60, 0x60, 0x00,
  0x00, 0x00, 0x04, 0x00, 0x01, 0x27, 0x34, 0x27,
  0x00, 0x00, 0x00, 0x00, 0x49, 0x45, 0x4E, 0x44, // IEND chunk
  0xAE, 0x42, 0x60, 0x82,
]);

function toHex(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

@Injectable({ providedIn: 'root' })
export class BackupExporterService {
  async exportBackup(
    dbBytes: Uint8Array,
    _sourceManifest: Manifest
  ): Promise<Blob> {
    const hashBuffer = await crypto.subtle.digest(
      'SHA-1',
      dbBytes as Uint8Array<ArrayBuffer>
    );
    const hashHex = toHex(hashBuffer);
    const now = new Date().toISOString();

    const exportManifest: Manifest = {
      name: 'userData.db',
      creationDate: now,
      version: 1,
      type: 'backup',
      userDataBackup: {
        lastModifiedDate: now,
        deviceName: 'JW Backup Merger',
        databaseName: 'userData.db',
        hash: hashHex,
        schemaVersion: 16,
      },
    };

    const zipped = zipSync({
      'manifest.json': strToU8(JSON.stringify(exportManifest, null, 2)),
      'userData.db': dbBytes,
      'default_thumbnail.png': MINIMAL_PNG_BYTES,
    });

    return new Blob([zipped], { type: 'application/octet-stream' });
  }
}
