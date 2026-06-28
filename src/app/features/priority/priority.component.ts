import { Component, inject, ChangeDetectionStrategy } from '@angular/core';
import { Router } from '@angular/router';
import { AppStateService } from '../../core/state/app-state.service';

@Component({
  selector: 'app-priority',
  standalone: true,
  templateUrl: './priority.component.html',
  styleUrl: './priority.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PriorityComponent {
  private readonly appState = inject(AppStateService);
  private readonly router = inject(Router);

  /** Ordered list of loaded devices. */
  readonly devices = this.appState.devices;

  // ── Reordering ────────────────────────────────────────

  moveUp(index: number): void {
    if (index <= 0) return;
    const devices = [...this.devices()];
    [devices[index - 1], devices[index]] = [devices[index], devices[index - 1]];
    this.appState.reorderDevices(devices);
  }

  moveDown(index: number): void {
    if (index >= this.devices().length - 1) return;
    const devices = [...this.devices()];
    [devices[index], devices[index + 1]] = [devices[index + 1], devices[index]];
    this.appState.reorderDevices(devices);
  }

  // ── Navigation ────────────────────────────────────────

  goBack(): void {
    this.router.navigate(['/upload']);
  }

  startMerge(): void {
    this.router.navigate(['/merge']);
  }
}
