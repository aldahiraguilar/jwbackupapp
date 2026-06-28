import { inject } from '@angular/core';
import type { CanActivateFn } from '@angular/router';
import { Router } from '@angular/router';
import { AppStateService } from '../state/app-state.service';

/**
 * Guards the export route by checking that all conflicts are resolved.
 * Redirects to `/conflicts` when there are unresolved conflicts.
 */
export const canExportGuard: CanActivateFn = () => {
  const state = inject(AppStateService);
  const router = inject(Router);

  if (state.canExport()) {
    return true;
  }

  // When there is a merge result but unresolved conflicts exist, send the user
  // to the conflicts screen. Otherwise fall back to upload.
  if (state.mergeResult() !== null) {
    return router.parseUrl('/conflicts');
  }

  return router.parseUrl('/upload');
};
