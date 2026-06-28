import { Component, input, output, ChangeDetectionStrategy } from '@angular/core';

@Component({
  selector: 'app-notification-banner',
  standalone: true,
  templateUrl: './notification-banner.component.html',
  styleUrl: './notification-banner.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class NotificationBannerComponent {
  /** Type of notification. */
  readonly type = input<'error' | 'warning' | 'info'>('error');
  /** Message to display. */
  readonly message = input.required<string>();
  /** Whether the banner can be dismissed. */
  readonly dismissible = input(false);
  /** Emitted when the user dismisses the banner. */
  readonly dismissed = output<void>();

  getIcon(): string {
    switch (this.type()) {
      case 'error': return '✕';
      case 'warning': return '⚠';
      case 'info': return 'ℹ';
      default: return '';
    }
  }
}
