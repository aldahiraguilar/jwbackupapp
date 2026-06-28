import { Component, computed, inject, ChangeDetectionStrategy } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { AppStateService } from './core/state/app-state.service';
import { StepperComponent } from './shared/stepper/stepper.component';
import { ToastComponent } from './shared/toast/toast.component';

const STEP_MAP: Record<string, number> = {
  upload: 0,
  priority: 1,
  merging: 2,
  conflicts: 3,
  export: 4,
};

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [RouterOutlet, StepperComponent, ToastComponent],
  templateUrl: './app.html',
  styleUrl: './app.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class App {
  private readonly appState = inject(AppStateService);

  readonly title = 'JW Backup Merger';

  /** Derive 0-based step index from appPhase. */
  readonly currentStep = computed(() => {
    const phase = this.appState.appPhase();
    return STEP_MAP[phase] ?? 0;
  });
}
