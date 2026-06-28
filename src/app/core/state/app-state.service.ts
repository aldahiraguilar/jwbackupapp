import { Injectable, signal, computed } from '@angular/core';
import type { BackupFile, DeviceEntry, MergeResult, AppPhase } from '../models';

@Injectable({ providedIn: 'root' })
export class AppStateService {
  private readonly _backupFiles = signal<BackupFile[]>([]);
  private readonly _devices = signal<DeviceEntry[]>([]);
  private readonly _mergeResult = signal<MergeResult | null>(null);
  private readonly _appPhase = signal<AppPhase>('upload');
  private readonly _mergeProgress = signal<{
    phase: string;
    percent: number;
    currentDevice: string;
  } | null>(null);
  private readonly _errorMessage = signal<string | null>(null);
  private readonly _warningMessage = signal<string | null>(null);

  /** All parsed backup files keyed by id. */
  readonly backupFiles = this._backupFiles.asReadonly();
  /** Display entries for the device list UI. */
  readonly devices = this._devices.asReadonly();
  /** Final merge result (conflicts + merged bytes). */
  readonly mergeResult = this._mergeResult.asReadonly();
  /** Current app phase — drives route flow. */
  readonly appPhase = this._appPhase.asReadonly();
  /** Live progress from the merge worker. */
  readonly mergeProgress = this._mergeProgress.asReadonly();
  /** Transient error message to display. */
  readonly errorMessage = this._errorMessage.asReadonly();
  /** Transient warning message (e.g., duplicate file skipped). */
  readonly warningMessage = this._warningMessage.asReadonly();

  // ── Computed ──────────────────────────────────────────

  /** True when at least 2 devices are loaded. */
  readonly canProceedToMerge = computed(() => this._devices().length >= 2);

  /** Conflicts the user still needs to resolve. */
  readonly unresolvedConflicts = computed(() =>
    this._mergeResult()?.conflicts.filter(c => c.resolvedVersionIndex === null) ?? [],
  );

  /** True when merge is complete and all conflicts are resolved. */
  readonly canExport = computed(
    () => this.unresolvedConflicts().length === 0 && this._mergeResult() !== null,
  );

  // ── Mutations ─────────────────────────────────────────

  /**
   * Adds a parsed backup file as a device entry.
   * Priority is auto-assigned as the next number in sequence.
   * If the current phase is 'export', resets to 'upload' to restart the flow.
   */
  addDevice(backupFile: BackupFile): void {
    const hash = backupFile.manifest.userDataBackup.hash;
    const deviceName = backupFile.manifest.userDataBackup.deviceName;

    // Duplicate hash check — same backup data already loaded
    const existingSameHash = this._backupFiles().find(
      f => f.manifest.userDataBackup.hash === hash,
    );
    if (existingSameHash) {
      this._warningMessage.set(
        `Duplicate backup skipped: "${deviceName}" has the same hash as "${existingSameHash.manifest.userDataBackup.deviceName}".`,
      );
      return;
    }

    // Duplicate deviceName + hash combo check
    const existingSameNameAndHash = this._backupFiles().find(
      f =>
        f.manifest.userDataBackup.deviceName === deviceName &&
        f.manifest.userDataBackup.hash === hash,
    );
    if (existingSameNameAndHash) {
      this._warningMessage.set(
        `Duplicate skipped: "${deviceName}" was already added with the same backup content.`,
      );
      return;
    }

    const priority = this._devices().length + 1;
    const entry: DeviceEntry = {
      id: backupFile.id,
      deviceName,
      fileName: backupFile.file.name,
      fileSize: backupFile.file.size,
      priority,
      manifest: backupFile.manifest,
    };
    this._backupFiles.update(files => [...files, { ...backupFile, priority }]);
    this._devices.update(devices => [...devices, entry]);
    this._warningMessage.set(null); // clear any previous warning

    // Restart the flow if a new device is added while on the export page.
    if (this._appPhase() === 'export') {
      this._appPhase.set('upload');
    }
  }

  /** Removes a device and its backup file by id. */
  removeDevice(id: string): void {
    this._backupFiles.update(files => files.filter(f => f.id !== id));
    this._devices.update(devices => {
      const updated = devices.filter(d => d.id !== id);
      return updated.map((d, i) => ({ ...d, priority: i + 1 }));
    });
  }

  /** Reorders devices (and their backing files) and reassigns priorities. */
  reorderDevices(newOrder: DeviceEntry[]): void {
    const reindexed = newOrder.map((d, i) => ({ ...d, priority: i + 1 }));
    this._devices.set(reindexed);
    const idOrder = reindexed.map(d => d.id);
    this._backupFiles.update(files => {
      const map = new Map(files.map(f => [f.id, f]));
      return idOrder.map(id => {
        const file = map.get(id);
        const device = reindexed.find(d => d.id === id);
        return file && device ? { ...file, priority: device.priority } : file;
      }).filter(Boolean) as BackupFile[];
    });
  }

  /** Sets the live merge progress state. */
  setMergeProgress(
    progress: { phase: string; percent: number; currentDevice: string } | null,
  ): void {
    this._mergeProgress.set(progress);
  }

  /** Stores the merge result and transitions to conflicts phase. */
  setMergeResult(result: MergeResult): void {
    this._mergeResult.set(result);
    this._appPhase.set('conflicts');
  }

  /** Auto-resolves ALL unresolved conflicts by picking the version with the most recent LastModified date. */
  resolveAllByDate(): void {
    const result = this._mergeResult();
    if (!result) return;

    this._mergeResult.update(r => {
      if (!r) return r;
      return {
        ...r,
        conflicts: r.conflicts.map(c => {
          if (c.resolvedVersionIndex !== null) return c; // already resolved
          const latestIdx = c.versions.reduce((bestIdx, v, i, arr) => {
            const bestTime = new Date(arr[bestIdx].lastModified).getTime();
            const currentTime = new Date(v.lastModified).getTime();
            return currentTime > bestTime ? i : bestIdx;
          }, 0);
          return { ...c, resolvedVersionIndex: latestIdx };
        }),
      };
    });
  }

  /** Marks a conflict as resolved by picking a version index. */
  resolveConflict(conflictId: string, versionIndex: number): void {
    this._mergeResult.update(result => {
      if (!result) return result;
      return {
        ...result,
        conflicts: result.conflicts.map(c =>
          c.id === conflictId ? { ...c, resolvedVersionIndex: versionIndex } : c,
        ),
      };
    });
  }

  /** Explicitly sets the current app phase. */
  setAppPhase(phase: AppPhase): void {
    this._appPhase.set(phase);
  }

  /** Shows or clears an error banner. */
  setError(message: string | null): void {
    this._errorMessage.set(message);
  }

  /** Resets all state to initial values. */
  reset(): void {
    this._backupFiles.set([]);
    this._devices.set([]);
    this._mergeResult.set(null);
    this._appPhase.set('upload');
    this._mergeProgress.set(null);
    this._errorMessage.set(null);
    this._warningMessage.set(null);
  }
}
