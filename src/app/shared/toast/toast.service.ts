import { Injectable, signal } from '@angular/core';

export interface Toast {
  id: string;
  type: 'success' | 'error' | 'warning' | 'info';
  message: string;
  createdAt: number;
}

@Injectable({ providedIn: 'root' })
export class ToastService {
  readonly toasts = signal<Toast[]>([]);

  private idCounter = 0;

  /**
   * Show a toast notification.
   * Auto-dismisses after `durationMs` (default 4000).
   */
  show(type: Toast['type'], message: string, durationMs = 4000): string {
    const id = `toast-${++this.idCounter}`;
    const toast: Toast = { id, type, message, createdAt: Date.now() };

    this.toasts.update(list => [...list, toast]);

    if (durationMs > 0) {
      setTimeout(() => this.dismiss(id), durationMs);
    }

    return id;
  }

  /** Dismiss a toast by id. */
  dismiss(id: string): void {
    this.toasts.update(list => list.filter(t => t.id !== id));
  }

  /** Clear all toasts immediately. */
  clear(): void {
    this.toasts.set([]);
  }
}
