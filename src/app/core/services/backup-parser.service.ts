import { Injectable } from '@angular/core';
import { unzipSync, type Unzipped } from 'fflate';
import type { BackupFile, Manifest } from '../models';

function readBlobBytes(blob: Blob): Promise<Uint8Array> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(new Uint8Array(reader.result as ArrayBuffer));
    reader.onerror = () => reject(new Error('Failed to read file'));
    reader.readAsArrayBuffer(blob);
  });
}

@Injectable({ providedIn: 'root' })
export class BackupParserService {
  async parseBackupFile(file: File): Promise<BackupFile> {
    if (!file.name.toLowerCase().endsWith('.jwlibrary')) {
      throw new Error(`Invalid file type: "${file.name}" must have .jwlibrary extension`);
    }

    const fileBytes = await readBlobBytes(file);
    let unzipped: Unzipped;
    try {
      unzipped = unzipSync(fileBytes);
    } catch {
      throw new Error(`Invalid backup file: "${file.name}" is not a valid ZIP archive`);
    }

    const manifestEntry = unzipped['manifest.json'];
    if (!manifestEntry) {
      throw new Error(`Missing manifest.json in backup file "${file.name}"`);
    }

    let manifest: Manifest;
    try {
      const manifestText = new TextDecoder().decode(manifestEntry);
      manifest = JSON.parse(manifestText) as Manifest;
    } catch {
      throw new Error(`Invalid manifest.json in backup file "${file.name}"`);
    }

    if (manifest.userDataBackup.schemaVersion !== 16) {
      throw new Error(
        `Unsupported schema version: ${manifest.userDataBackup.schemaVersion}. ` +
        `Expected 16 in file "${file.name}"`
      );
    }

    const dbEntry = unzipped['userData.db'];
    if (!dbEntry) {
      throw new Error(`Missing userData.db in backup file "${file.name}"`);
    }

    return {
      id: crypto.randomUUID(),
      file,
      manifest,
      dbBytes: dbEntry,
      priority: 0,
    };
  }
}
