import { Component, input, computed, ChangeDetectionStrategy } from '@angular/core';

export const STEP_LABELS = ['Upload', 'Priority', 'Merge', 'Review', 'Export'];

@Component({
  selector: 'app-stepper',
  standalone: true,
  templateUrl: './stepper.component.html',
  styleUrl: './stepper.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class StepperComponent {
  /** 0-based index of the current step. */
  readonly stepIndex = input.required<number>();

  /** Readonly step labels. */
  readonly steps = STEP_LABELS;

  /** Compute state for each step: 'completed' | 'current' | 'pending'. */
  readonly stepStates = computed(() =>
    this.steps.map((_, i) => {
      if (i < this.stepIndex()) return 'completed';
      if (i === this.stepIndex()) return 'current';
      return 'pending';
    }),
  );
}
