import { Routes } from '@angular/router';
import { hasDevicesGuard } from './core/guards/has-devices.guard';
import { hasMergeResultGuard } from './core/guards/has-merge-result.guard';
import { canExportGuard } from './core/guards/can-export.guard';

export const routes: Routes = [
  { path: '', redirectTo: 'upload', pathMatch: 'full' },
  {
    path: 'upload',
    loadComponent: () =>
      import('./features/upload/upload.component').then(m => m.UploadComponent),
  },
  {
    path: 'priority',
    loadComponent: () =>
      import('./features/priority/priority.component').then(
        m => m.PriorityComponent,
      ),
    canActivate: [hasDevicesGuard],
  },
  {
    path: 'merge',
    loadComponent: () =>
      import('./features/merge/merge.component').then(m => m.MergeComponent),
    canActivate: [hasDevicesGuard],
  },
  {
    path: 'conflicts',
    loadComponent: () =>
      import('./features/conflicts/conflicts.component').then(
        m => m.ConflictsComponent,
      ),
    canActivate: [hasMergeResultGuard],
  },
  {
    path: 'export',
    loadComponent: () =>
      import('./features/export/export.component').then(
        m => m.ExportComponent,
      ),
    canActivate: [canExportGuard],
  },
];
