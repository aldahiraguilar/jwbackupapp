# Tasks: UI Polish

## Review Workload Forecast

| Field | Value |
|-------|-------|
| Estimated changed lines | 800-1200 |
| 400-line budget risk | Low |
| Chained PRs recommended | No |
| Suggested split | Single PR |
| Delivery strategy | single-pr-default |
| Chain strategy | size-exception |

Decision needed before apply: No
Chained PRs recommended: No
Chain strategy: size-exception
400-line budget risk: Low

### Suggested Work Units

| Unit | Goal | Likely PR | Notes |
|------|------|-----------|-------|
| 1 | Deliver full UI polish change | Single PR | User approved 2500-line review budget |

## Phase 1: Foundation

- [x] 1.1 Update `src/styles.css` with palette, spacing, typography, warning/info tokens, `spin` keyframes, and reduced-motion rules from `visual-design-system` spec.
- [x] 1.2 Add shared `.btn-loading`, `.card`, page-header, toast-region, and transition utilities in `src/styles.css`; remove duplicate button/card assumptions from feature CSS.
- [x] 1.3 Update `src/app/app.css` for sticky stepper slot, shell spacing, and responsive layout without overlapping header content at 200% zoom.

## Phase 2: Shared Components

- [x] 2.1 RED: Create `src/app/shared/stepper/stepper.component.spec.ts` for `aria-current`, completed/pending states, and narrow-viewport accessible labels from `step-navigation` spec.
- [x] 2.2 GREEN: Create `src/app/shared/stepper/stepper.component.{ts,html,css}` and `src/app/shared/index.ts`; derive visual states from `stepIndex` input with OnPush + signals.
- [x] 2.3 RED: Create `src/app/shared/toast/toast.service.spec.ts` and component/banner specs for auto-dismiss, alert/status roles, dismiss behavior, and persistent-message scenarios from `feedback-system` spec.
- [x] 2.4 GREEN: Create `src/app/shared/toast/toast.service.ts`, `src/app/shared/toast/toast.component.{ts,html,css}`, and `src/app/shared/notification/notification-banner.component.{ts,html,css}`.

## Phase 3: Feature Component Updates

- [x] 3.1 RED/GREEN: Update `src/app/features/upload/upload.component.spec.ts`, then modify `upload.component.{ts,html,css}` for parse toasts, persistent error banner, loading states, and global button classes.
- [x] 3.2 RED/GREEN: Update `src/app/features/priority/priority.component.spec.ts`, then modify `priority.component.{ts,html,css}` for polished hierarchy, shared action styling, and preserved reorder behavior.
- [x] 3.3 RED/GREEN: Update `src/app/features/merge/merge.component.spec.ts`, then modify `merge.component.{ts,html,css}` for progress card treatment and persistent merge-failure banner.
- [x] 3.4 RED/GREEN: Update `src/app/features/conflicts/conflicts.component.spec.ts` and `conflict-card.component.spec.ts`, then modify both component trees for heading focus, next-unresolved focus, keyboard selection, aria labels, and card hierarchy.
- [x] 3.5 RED/GREEN: Update `src/app/features/export/export.component.spec.ts`, then modify `export.component.{ts,html,css}` for download toast, loading button state, and persistent export-error banner.

## Phase 4: Integration

- [x] 4.1 RED/GREEN: Update `src/app/app.spec.ts`, then modify `src/app/app.ts` and `src/app/app.html` to map `AppStateService.appPhase` to step index and render `<app-stepper>` + `<app-toast>`.
- [x] 4.2 Run `ng test --no-watch`; fix regressions proving upload → priority → merge → conflicts → export scenarios still satisfy specs.
- [x] 4.3 Verify keyboard focus lands on step headings or unresolved review targets after transitions, and confirm reduced-motion styles keep feedback readable.
