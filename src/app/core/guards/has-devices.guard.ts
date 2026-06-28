import { inject } from '@angular/core';
import type { CanActivateFn } from '@angular/router';
import { Router } from '@angular/router';
import { AppStateService } from '../state/app-state.service';

/**
 * Guards a route by checking that at least one device/backup has been loaded.
 * Redirects to `/upload` when no devices are present.
 */
export const hasDevicesGuard: CanActivateFn = () => {
  const state = inject(AppStateService);
  const router = inject(Router);

  if (state.backupFiles().length >= 1) {
    return true;
  }

  return router.parseUrl('/upload');
};
