import { Component, inject, signal, ChangeDetectionStrategy } from '@angular/core';
import { Router } from '@angular/router';
import { AppStateService } from '../../core/state/app-state.service';
import { BackupParserService } from '../../core/services/backup-parser.service';
import { ToastService } from '../../shared/toast/toast.service';
import { NotificationBannerComponent } from '../../shared/notification/notification-banner.component';

@Component({
  selector: 'app-upload',
  standalone: true,
  imports: [NotificationBannerComponent],
  templateUrl: './upload.component.html',
  styleUrl: './upload.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class UploadComponent {
  private readonly appState = inject(AppStateService);
  private readonly backupParser = inject(BackupParserService);
  private readonly router = inject(Router);
  private readonly toasts = inject(ToastService);

  /** Exposed state signals. */
  readonly devices = this.appState.devices;
  readonly errorMessage = this.appState.errorMessage;
  readonly canProceedToMerge = this.appState.canProceedToMerge;

  /** Local UI state. */
  readonly isDragOver = signal(false);
  readonly isLoading = signal(false);
  readonly persistentError = signal<string | null>(null);

  // ── Drag & drop handlers ──────────────────────────────

  onDragOver(event: DragEvent): void {
    event.preventDefault();
    event.stopPropagation();
    this.isDragOver.set(true);
  }

  onDragLeave(event: DragEvent): void {
    event.preventDefault();
    event.stopPropagation();
    this.isDragOver.set(false);
  }

  async onDrop(event: DragEvent): Promise<void> {
    event.preventDefault();
    event.stopPropagation();
    this.isDragOver.set(false);

    const files = event.dataTransfer?.files;
    if (files && files.length > 0) {
      await this.parseFiles(Array.from(files));
    }
  }

  // ── File picker handlers ──────────────────────────────

  onClickUpload(): void {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.jwlibrary';
    input.multiple = true;
    input.addEventListener('change', (e: Event) => this.onFileSelected(e));
    input.click();
  }

  onFileSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const files = input.files;
    if (files && files.length > 0) {
      this.parseFiles(Array.from(files));
    }
    input.value = '';
  }

  // ── Device management ─────────────────────────────────

  removeDevice(id: string): void {
    this.appState.removeDevice(id);
  }

  // ── Navigation ────────────────────────────────────────

  onContinue(): void {
    if (this.canProceedToMerge()) {
      this.router.navigate(['/priority']);
    }
  }

  // ── Helpers ───────────────────────────────────────────

  formatFileSize(bytes: number): string {
    if (bytes === 0) return '0 B';
    const k = 1024;
    const units = ['B', 'KB', 'MB', 'GB'];
    const i = Math.min(
      Math.floor(Math.log(bytes) / Math.log(k)),
      units.length - 1,
    );
    return `${(bytes / Math.pow(k, i)).toFixed(1)} ${units[i]}`;
  }

  // ── Internal ──────────────────────────────────────────

  private async parseFiles(files: File[]): Promise<void> {
    this.isLoading.set(true);
    this.appState.setError(null);
    this.persistentError.set(null);

    let successCount = 0;
    for (const file of files) {
      try {
        const backupFile = await this.backupParser.parseBackupFile(file);
        this.appState.addDevice(backupFile);
        successCount++;
      } catch (err: unknown) {
        const errMsg = err instanceof Error ? err.message : String(err);
        this.appState.setError(errMsg);
        this.persistentError.set(errMsg);
        break; // stop processing on first error
      }
    }

    this.isLoading.set(false);

    if (successCount > 0) {
      this.toasts.show('success', `${successCount} file(s) loaded`);
    }
  }
}
