import {
  Component,
  inject,
  ChangeDetectionStrategy,
} from '@angular/core';
import { Router } from '@angular/router';
import { AppStateService } from '../../core/state/app-state.service';
import { MergerWorkerService } from '../../core/services/merger-worker.service';
import { NotificationBannerComponent } from '../../shared/notification/notification-banner.component';

@Component({
  selector: 'app-merge',
  standalone: true,
  imports: [NotificationBannerComponent],
  templateUrl: './merge.component.html',
  styleUrl: './merge.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MergeComponent {
  private readonly appState = inject(AppStateService);
  private readonly mergerWorker = inject(MergerWorkerService);
  private readonly router = inject(Router);

  /** Live progress from the merge worker (via state). */
  readonly progress = this.appState.mergeProgress;
  /** Any error that occurred during the merge. */
  readonly error = this.appState.errorMessage;

  constructor() {
    // Kick off the merge when the component is instantiated.
    this.startMerge();
  }

  private startMerge(): void {
    const backupFiles = this.appState.backupFiles();
    if (backupFiles.length === 0) {
      this.appState.setError('No backup files to merge.');
      return;
    }

    // Show initial progress so the template doesn't sit on "Preparing…"
    // when the worker is fast.
    this.appState.setMergeProgress({
      phase: 'Starting merge…',
      percent: 0,
      currentDevice: '',
    });
    this.appState.setAppPhase('merging');

    this.mergerWorker.startMerge(backupFiles).subscribe({
      next: msg => {
        if (msg.type === 'PROGRESS') {
          this.appState.setMergeProgress({
            phase: msg.payload.step,
            percent: msg.payload.percent,
            currentDevice: '',
          });
        } else if (msg.type === 'COMPLETE') {
          this.appState.setMergeResult(msg.payload);
          this.router.navigate(['/conflicts']);
        } else if (msg.type === 'ERROR') {
          this.appState.setError(msg.payload.message);
        }
      },
      error: (err: unknown) => {
        this.appState.setError(
          err instanceof Error ? err.message : String(err),
        );
      },
    });
  }
}
