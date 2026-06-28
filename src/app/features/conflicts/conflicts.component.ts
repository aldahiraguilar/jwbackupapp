import {
  Component,
  inject,
  computed,
  ViewChildren,
  QueryList,
  ElementRef,
  afterNextRender,
  ChangeDetectionStrategy,
} from '@angular/core';
import { Router } from '@angular/router';
import { AppStateService } from '../../core/state/app-state.service';
import { ConflictCardComponent } from './conflict-card/conflict-card.component';

@Component({
  selector: 'app-conflicts',
  standalone: true,
  imports: [ConflictCardComponent],
  templateUrl: './conflicts.component.html',
  styleUrl: './conflicts.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ConflictsComponent {
  private readonly appState = inject(AppStateService);
  private readonly router = inject(Router);

  @ViewChildren('conflictCardRef', { read: ElementRef })
  private readonly conflictCardElements!: QueryList<ElementRef>;

  /** All conflicts from the merge result. */
  readonly conflicts = computed(
    () => this.appState.mergeResult()?.conflicts ?? [],
  );

  /** Conflicts still needing a resolution. */
  readonly unresolvedConflicts = this.appState.unresolvedConflicts;

  /** Total number of conflicts. */
  readonly totalConflicts = computed(() => this.conflicts().length);

  /** Number of resolved conflicts. */
  readonly resolvedCount = computed(
    () => this.totalConflicts() - this.unresolvedConflicts().length,
  );

  /** True when all conflicts are resolved — enables "Continue to Export". */
  readonly canExport = this.appState.canExport;

  /** Resolution percentage for progress bar. */
  readonly resolutionPercent = computed(() =>
    this.totalConflicts() > 0
      ? Math.round((this.resolvedCount() / this.totalConflicts()) * 100)
      : 0,
  );

  constructor() {
    afterNextRender(() => {
      this.focusHeading();
    });
  }

  // ── Actions ─────────────────────────────────────────────

  /** Called when the user picks a version inside a conflict card. */
  onResolved(event: { conflictId: string; versionIndex: number }): void {
    this.appState.resolveConflict(event.conflictId, event.versionIndex);

    // Focus next unresolved card after change detection
    setTimeout(() => this.focusNextUnresolved());
  }

  /** Auto-resolve all unresolved conflicts by picking the latest date. */
  onResolveAllByDate(): void {
    this.appState.resolveAllByDate();
  }

  /** Navigate to the export page. */
  onContinueToExport(): void {
    if (this.canExport()) {
      this.router.navigate(['/export']);
    }
  }

  /** Reset everything and go back to upload. */
  onBackToUpload(): void {
    this.appState.reset();
    this.router.navigate(['/upload']);
  }

  // ── Focus management ───────────────────────────────────

  private focusHeading(): void {
    const heading = document.getElementById('conflicts-heading');
    if (heading) {
      heading.focus();
    }
  }

  private focusNextUnresolved(): void {
    const unresolvedCards = this.conflictCardElements?.filter(
      (_el, i) => this.conflicts()[i]?.resolvedVersionIndex === null,
    );
    if (unresolvedCards && unresolvedCards.length > 0) {
      unresolvedCards[0].nativeElement.querySelector('button, [tabindex]')?.focus();
    } else {
      this.focusHeading();
    }
  }
}
