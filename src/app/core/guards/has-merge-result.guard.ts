import { inject } from '@angular/core';
import type { CanActivateFn } from '@angular/router';
import { Router } from '@angular/router';
import { AppStateService } from '../state/app-state.service';

/**
 * Guards a route by checking that a merge result exists.
 * Redirects to `/upload` when the merge has not completed.
 */
export const hasMergeResultGuard: CanActivateFn = () => {
  const state = inject(AppStateService);
  const router = inject(Router);

  if (state.mergeResult() !== null) {
    return true;
  }

  return router.parseUrl('/upload');
};
