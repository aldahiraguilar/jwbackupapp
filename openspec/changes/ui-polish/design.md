# Design: UI Polish

## Technical Approach

Enhance the existing Angular standalone component tree and CSS custom-property system in place.
No new libraries, modules, or routes are introduced. Four parallel concerns are addressed:

1. **Step navigation** — a new `StepperComponent` rendered inside `app.html`, reading `appPhase` from `AppStateService` via a shared computed signal to derive the active step index.
2. **Visual design system** — extend `styles.css` with new spacing tokens, typography scale, and `@media (prefers-reduced-motion)` guard; consolidate duplicate button/card styles across components.
3. **Feedback system** — a new `ToastService` (signal-based) + `ToastComponent` (standalone, placed in `app.html`), plus a `btn-loading` modifier and `NotificationBannerComponent` for persistent messages.
4. **Conflict review** — CSS-only restructure of `conflict-card.component.css` plus focus-management code in `conflicts.component.ts` using `afterNextRender` / `ElementRef` queries.

All components already use `ChangeDetectionStrategy.OnPush` and signals — the new pieces follow the same pattern.

## Architecture Decisions

| Decision | Choice | Alternatives | Rationale |
|----------|--------|--------------|-----------|
| Step indicator placement | Inside `app.html`, between header and `<router-outlet>` | Per-component header, separate route layout | Single source of truth; no duplication across 5 components; `appPhase` signal is already in `AppStateService` |
| Step indicator data source | Derive step index from `appPhase` signal via `computed()` in `AppComponent` | Read current URL via `Router.url` | `appPhase` is already the authoritative state; avoids coupling UI to URL strings; merge step has no stable phase enum entry so we map it |
| Toast implementation | New `ToastService` (signal array) + `ToastComponent` in app shell | Per-component inline alerts only | Toasts need to appear above routed content; a root-level service + component is the minimal viable pattern without external deps |
| Toast state | `signal<Toast[]>` in `ToastService` + `setTimeout` for auto-dismiss | RxJS `timer`, `BehaviorSubject` | App already uses signals everywhere; `setTimeout` is simpler for a ~4 s dismiss; no new RxJS import needed |
| Persistent notification | `NotificationBannerComponent` standalone, placed per-component where needed | Global banner slot in app shell | Blocking errors are contextual (e.g., merge failed stays on merge screen); global slot would require extra routing logic |
| Button loading state | `.btn-loading` CSS modifier + `aria-busy` + `disabled` binding in template | Separate spinner component, `@angular/cdk` overlay | All primary buttons are already `<button class="btn btn-primary">`; a modifier class + inline spinner SVG keeps zero new deps |
| Conflict focus management | `afterNextRender()` + `@ViewChildren(ConflictCardComponent)` query | `cdkTrapFocus`, `LiveAnnouncer` | `afterNextRender` is the Angular 17+ pattern for post-render DOM work; `ViewChildren` gives direct access without CDK dependency |
| Stepper as standalone component | New `src/app/shared/stepper/stepper.component.ts` | Inline in `app.html` | Keeps app shell template readable; isolates stepper styles; enables dedicated unit test |

## Data Flow

```
AppStateService._appPhase (signal)
        │
        └── AppComponent.currentStep (computed → 0..4)
                │
                └── StepperComponent @Input stepIndex
                        │
                        └── renders 5 step nodes with aria-current / aria-label
```

```
User action (e.g., download button click)
        │
        ├── component sets isLoading.set(true)
        ├── async op runs
        ├── on success → ToastService.show('success', 'message')
        │                       └── ToastComponent (app shell) reads signal array
        ├── on error  → ToastService.show('error', 'message')
        │             + component sets persistent error message signal
        └── finally  → isLoading.set(false)
```

```
ConflictsComponent renders
        │
        ├── afterNextRender: focus heading h2#conflicts-heading
        └── onResolved() called
                └── afterNextRender: focus next unresolved conflict card header
```

## File Changes

| File | Action | Description |
|------|--------|-------------|
| `src/styles.css` | Modify | Add spacing scale tokens (`--space-1` … `--space-8`), typography tokens (`--text-sm`, `--text-base`, `--text-lg`, `--text-xl`), `--color-warning` / `--color-warning-bg`, `--color-info` / `--color-info-bg`; add `@keyframes spin` for loading spinner; add `@media (prefers-reduced-motion)` block; add `.btn-loading` modifier with inline spinner |
| `src/app/app.ts` | Modify | Import `StepperComponent`, `ToastComponent`; add `currentStep` computed from `appPhase`; inject `AppStateService` |
| `src/app/app.html` | Modify | Add `<app-stepper [stepIndex]="currentStep()" />` between header and main; add `<app-toast />` at bottom of host |
| `src/app/app.css` | Modify | Add stepper layout slot (full-width strip below header, sticky `z-index: 90`) |
| `src/app/shared/stepper/stepper.component.ts` | Create | Standalone, OnPush; `stepIndex = input.required<number>()`; `steps` static array `['Upload','Priority','Merge','Review','Export']`; derives state per step (completed / current / pending) |
| `src/app/shared/stepper/stepper.component.html` | Create | `<nav aria-label="Workflow progress"><ol>…</ol></nav>`; each `<li>` has `aria-current="step"` when active, icon + label, responsive condensed mode via CSS |
| `src/app/shared/stepper/stepper.component.css` | Create | Horizontal flex layout (desktop), icon-only condensed (≤480 px) with full label as `title` attribute; completed = filled circle; current = outlined + bold; pending = muted |
| `src/app/shared/stepper/stepper.component.spec.ts` | Create | Unit tests: correct `aria-current` step, completed/pending classes, responsive snapshot |
| `src/app/shared/toast/toast.service.ts` | Create | Injectable, `providedIn: 'root'`; `toasts = signal<Toast[]>([])`; `show(type, message, durationMs=4000)`; `dismiss(id)`; auto-dismiss via `setTimeout → dismiss` |
| `src/app/shared/toast/toast.component.ts` | Create | Standalone, OnPush; injects `ToastService`; renders list from `toasts` signal; keyboard-dismissable (`role="status"` for success/info, `role="alert"` for error/warning) |
| `src/app/shared/toast/toast.component.html` | Create | `<div class="toast-region" aria-live="polite">` with `@for` over toasts; each toast has dismiss button |
| `src/app/shared/toast/toast.component.css` | Create | Fixed bottom-right, stacked column, slide-in animation, type-specific colors reusing existing CSS tokens |
| `src/app/shared/toast/toast.service.spec.ts` | Create | Unit tests: show/dismiss behavior, auto-dismiss timing (fake timers), duplicate handling |
| `src/app/shared/notification-banner/notification-banner.component.ts` | Create | Standalone, OnPush; `type = input<'error'\|'warning'\|'info'>('error')`; `message = input.required<string>()`; `dismissible = input(false)`; `dismissed = output()` |
| `src/app/shared/notification-banner/notification-banner.component.html` | Create | `<div role="alert" class="notification-banner">` with type icon, message, optional dismiss button |
| `src/app/shared/notification-banner/notification-banner.component.css` | Create | Full-width, top-of-content placement; type-colored left border; uses existing token set |
| `src/app/features/upload/upload.component.ts` | Modify | Inject `ToastService`; on file parse success toast "X file(s) added"; on error use `NotificationBanner` for persistent message; buttons adopt `.btn .btn-primary` / `.btn .btn-secondary` |
| `src/app/features/upload/upload.component.html` | Modify | Replace inline `continue-btn` with `class="btn btn-primary"`; replace `error-message` div with `<app-notification-banner>`; add `aria-busy` to loading state |
| `src/app/features/upload/upload.component.css` | Modify | Remove local button definitions now covered by global `.btn`; keep drop-zone and device-list styles |
| `src/app/features/priority/priority.component.html` | Modify | Replace `back-btn`/`start-btn` with `.btn .btn-secondary` / `.btn .btn-primary` |
| `src/app/features/priority/priority.component.css` | Modify | Remove local button definitions |
| `src/app/features/merge/merge.component.html` | Modify | Wrap progress in `.card` structural element; replace inline error `div` with `<app-notification-banner>` |
| `src/app/features/merge/merge.component.ts` | Modify | Import `NotificationBannerComponent` |
| `src/app/features/merge/merge.component.css` | Modify | Add `.card` layout class; remove local button styles |
| `src/app/features/conflicts/conflicts.component.ts` | Modify | Import `NotificationBannerComponent`; add `afterNextRender` focus logic for h2 on init and for next unresolved card after resolve; add `ViewChildren(ConflictCardComponent)` query |
| `src/app/features/conflicts/conflicts.component.html` | Modify | Add `id="conflicts-heading"` to h2; add resolution progress bar (already styled in CSS but missing from template); replace buttons with `.btn` global classes |
| `src/app/features/conflicts/conflicts.component.css` | Modify | Remove local button definitions |
| `src/app/features/conflicts/conflict-card/conflict-card.component.html` | Modify | Add `aria-label` with conflict type + entity context to select buttons; add `tabindex="0"` and keyboard activation to version cards |
| `src/app/features/conflicts/conflict-card/conflict-card.component.css` | Modify | Strengthen visual hierarchy: increase card header contrast, add `--shadow-sm` to unresolved cards, increase version-preview line-height to 1.6 |
| `src/app/features/export/export.component.ts` | Modify | Inject `ToastService`; on download success toast "Download started"; on error show `NotificationBanner` instead of silent `idle` reset |
| `src/app/features/export/export.component.html` | Modify | Replace inline download state with `.btn .btn-loading` modifier during download; add `<app-notification-banner>` for export errors; replace `startover-btn` with `.btn .btn-secondary` |
| `src/app/features/export/export.component.css` | Modify | Remove local button definitions |

## Testing Strategy

| Layer | What to Test | Approach |
|-------|-------------|----------|
| Unit — `StepperComponent` | Correct `aria-current` per step index; completed/pending class application; all 5 step labels rendered | Jasmine + `ComponentFixture`; parameterized tests for indices 0–4 |
| Unit — `ToastService` | `show()` adds toast; `dismiss()` removes by id; auto-dismiss fires after duration; multiple toasts stack | Jasmine with `fakeAsync` / `tick` for timer control |
| Unit — `ToastComponent` | Renders correct toast types; dismiss button removes toast; `role="alert"` present for error type | `ComponentFixture` with signal inputs |
| Unit — `NotificationBannerComponent` | Renders message; emits `dismissed` on button click; `dismissible=false` hides button | `ComponentFixture` |
| Unit — `ConflictsComponent` | Focus moves to h2 on init; focus moves to next unresolved card after resolve | `ComponentFixture` + spy on `nativeElement.focus` |
| Unit — existing components | No regressions in button disabled state, loading signal, error display | Verify existing tests still pass after CSS class renames |

## Migration / Rollout

No data migration required. All changes are CSS and template — purely additive or replacing local class names with shared ones. The stepper is purely visual; routing guards remain unchanged.

Button class consolidation (`continue-btn → btn btn-primary`, etc.) is a rename-only change with no behavioral impact.

## Open Questions

- [ ] Should `appPhase` map `'merging'` to step index 2 (Merge), or should the stepper derive the step from the current route URL as a fallback? The `appPhase` enum does not cover all route states (e.g., `'upload'` covers both the upload route and the initial state before any phase is set).
- [ ] Export component currently silently resets to `idle` on download error — should this become a persistent `NotificationBanner` or is a toast sufficient given the user is still on the export page?
