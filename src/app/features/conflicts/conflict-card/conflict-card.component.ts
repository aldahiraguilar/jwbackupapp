import {
  Component,
  input,
  output,
  ChangeDetectionStrategy,
} from '@angular/core';
import type { Conflict } from '../../../core/models';

@Component({
  selector: 'app-conflict-card',
  standalone: true,
  templateUrl: './conflict-card.component.html',
  styleUrl: './conflict-card.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ConflictCardComponent {
  /** The conflict to display. */
  readonly conflict = input.required<Conflict>();
  /** Emitted when the user picks a version. */
  readonly resolved = output<{ conflictId: string; versionIndex: number }>();

  /** Format an ISO date string for display. */
  formatDate(iso: string): string {
    try {
      return new Date(iso).toLocaleDateString(undefined, {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });
    } catch {
      return iso;
    }
  }

  /** Build a human-readable preview based on conflict type and version data. */
  getPreview(
    data: Record<string, unknown>,
    type: string,
  ): string {
    switch (type) {
      case 'note': {
        const title = String(data['Title'] ?? '');
        const content = String(data['Content'] ?? '').slice(0, 100);
        return title ? `${title} — ${content}` : content;
      }
      case 'usermark':
        return `ColorIndex: ${data['ColorIndex'] ?? '—'}, StyleIndex: ${data['StyleIndex'] ?? '—'}`;
      case 'bookmark':
        return `Slot ${data['Slot'] ?? '?'}: ${data['Title'] ?? ''}`;
      default:
        return '';
    }
  }

  /** Mark this version as the chosen one. */
  selectVersion(versionIndex: number): void {
    if (this.conflict().resolvedVersionIndex === versionIndex) return;
    this.resolved.emit({ conflictId: this.conflict().id, versionIndex });
  }

  /** Human-readable label for each type. */
  typeLabel(type: string): string {
    switch (type) {
      case 'note': return 'NOTE';
      case 'usermark': return 'USERMARK';
      case 'bookmark': return 'BOOKMARK';
      default: return type.toUpperCase();
    }
  }
}
