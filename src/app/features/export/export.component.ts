import {
  Component,
  inject,
  computed,
  signal,
  ChangeDetectionStrategy,
} from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { Router } from '@angular/router';
import { AppStateService } from '../../core/state/app-state.service';
import { BackupExporterService } from '../../core/services/backup-exporter.service';
import { MergerWorkerService } from '../../core/services/merger-worker.service';
import { ToastService } from '../../shared/toast/toast.service';
import { NotificationBannerComponent } from '../../shared/notification/notification-banner.component';

@Component({
  selector: 'app-export',
  standalone: true,
  imports: [NotificationBannerComponent],
  templateUrl: './export.component.html',
  styleUrl: './export.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ExportComponent {
  private readonly appState = inject(AppStateService);
  private readonly exporter = inject(BackupExporterService);
  private readonly mergerWorker = inject(MergerWorkerService);
  private readonly router = inject(Router);
  private readonly toasts = inject(ToastService);

  /** The final merge result containing bytes + stats. */
  readonly mergeResult = this.appState.mergeResult;

  /** Device count derived from backup files. */
  readonly deviceCount = computed(() => this.appState.backupFiles().length);

  /** First backup file's manifest used as source manifest for export. */
  private readonly sourceManifest = computed(
    () => this.appState.backupFiles()[0]?.manifest ?? null,
  );

  /** Local UI state — download in progress or success message. */
  readonly downloadState = signal<'idle' | 'downloading' | 'success'>('idle');
  readonly exportError = signal<string | null>(null);

  // ── Download ───────────────────────────────────────────

  async onDownload(): Promise<void> {
    const result = this.mergeResult();
    const manifest = this.sourceManifest();
    if (!result || !manifest) return;

    this.downloadState.set('downloading');
    this.exportError.set(null);

    try {
      // Apply resolved conflicts to the DB before exporting
      const unresolved = this.appState.unresolvedConflicts();
      if (unresolved.length > 0) {
        throw new Error('Resolve all conflicts before exporting');
      }

      let dbBytes: Uint8Array;
      if (this.mergerWorker.hasWorker) {
        const updated = await firstValueFrom(
          this.mergerWorker.applyResolutions(result.conflicts),
        );
        dbBytes = updated.mergedDbBytes;
      } else {
        // Fallback: no worker alive — use the snapshot from the merge result
        dbBytes = result.mergedDbBytes;
      }

      const blob = await this.exporter.exportBackup(dbBytes, manifest);

      const now = new Date();
      const dateStr = now.toISOString().slice(0, 10); // YYYY-MM-DD
      const filename = `MergedBackup_${dateStr}.jwlibrary`;

      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = filename;
      anchor.click();
      URL.revokeObjectURL(url);

      this.downloadState.set('success');
      this.toasts.show('success', 'Backup exported successfully');
    } catch (err: unknown) {
      this.downloadState.set('idle');
      const msg = err instanceof Error ? err.message : 'Export failed';
      this.exportError.set(msg);
    }
  }

  // ── Navigation ─────────────────────────────────────────

  onStartOver(): void {
    this.appState.reset();
    this.mergerWorker.terminateWorker();
    this.router.navigate(['/upload']);
  }
}
