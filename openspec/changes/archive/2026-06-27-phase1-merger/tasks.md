# Tasks: Phase 1 — JW Library Backup Merger

## Review Workload Forecast

| Field | Value |
|---|---|
| Estimated changed lines | ~2,500 |
| 400-line budget risk | High |
| 800-line review budget risk | Exceeded |
| Chained PRs recommended | Yes |
| Suggested split | PR 1 → PR 2 → PR 3 → PR 4 → PR 5 |
| Delivery strategy | ask-on-risk |
| Chain strategy | pending |

Decision needed before apply: Yes
Chained PRs recommended: Yes
Chain strategy: pending
400-line budget risk: High

### Suggested Work Units

| Unit | Goal | Likely PR | Notes |
|---|---|---|---|
| 1 | Scaffold + models + ingestion | PR 1 | base = main; includes tests |
| 2 | SQL + worker merge core | PR 2 | base = PR 1; engine + conflict specs |
| 3 | State + orchestration + upload/priority | PR 3 | base = PR 2; first usable flow |
| 4 | Merge/conflicts/export UI + routing | PR 4 | base = PR 3; end-to-end app flow |
| 5 | Styling + GitHub Pages deploy | PR 5 | base = PR 4; release-ready shell |

## Batch 1: Foundation / PR 1 ✅

| ID | Title | Description | Files to create/modify | Acceptance criteria | Est. lines |
|---|---|---|---|---|---:|
| 1.1 | Scaffold app | Generate Angular 21 app, install `sql.js`/`fflate`, add WASM asset config, add initial app shell specs first. | `package.json`, `angular.json`, `src/main.ts`, `src/app/app.*`, `src/app/app.spec.ts` | ✅ `ng build` succeeds; `ng test` passes (32 tests); wasm served from root; no network/telemetry code. | 220 |
| 1.2 | Domain models | Add manifest, backup, DB-row, conflict, merge-result, export, worker-message interfaces with model specs. | `src/app/core/models/index.ts`, `src/app/core/models/index.spec.ts` | ✅ Specs prove typing contracts for schema v16, conflicts, worker payloads; `ng test` passes. | 170 |
| 1.3 | Backup ingestion | Build ZIP reader + validator for `manifest.json`, `userData.db`, schemaVersion 16 rejection. | `src/app/core/services/backup-parser.service.ts`, `backup-parser.service.spec.ts` | ✅ Covers valid ZIP, invalid file, bad schema, missing entries; `ng test` passes. | 210 |

## Batch 2: Merge Core / PR 2

| ID | Title | Description | Files to create/modify | Acceptance criteria | Est. lines |
|---|---|---|---|---|---:|
| 2.1 | SQL adapter | Add worker-safe sql.js bootstrap, DB open/query/export helpers, and schema fixture support for tests. | `src/app/core/database/sqlite-adapter.ts`, `db-schema.model.ts`, `*.spec.ts` | Specs open fixture DB bytes, query rows, export bytes, and fail cleanly on corrupt DBs. | 180 |
| 2.2 | Merge worker | Implement `merge.worker.ts` 6-tier merge, playlist tables, FK remap, `IdTranslationMap`, progress events. | `src/app/core/merge/worker/merge.worker.ts`, `src/app/core/merge/models/*.ts`, `*.spec.ts` | Specs cover dedupe rules, playlist merge, `LastModified`, passthrough single-file path; `ng test` passes. | 460 |
| 2.3 | Conflict engine | Add manual conflict emission/resolution flow for Note and Bookmark collisions with typed winner application. | `src/app/core/merge/worker/merge.worker.ts`, `worker-message.model.ts`, `*.spec.ts` | Specs cover Note collision, bookmark slot collision, resolve winner, and blocked export until resolved. | 190 |

## Batch 3: State and Entry Flow / PR 3

| ID | Title | Description | Files to create/modify | Acceptance criteria | Est. lines |
|---|---|---|---|---|---:|
| 3.1 | App state store | Create signal-based `AppStateService` with phases, derived selectors, mutations, and store specs. | `src/app/core/state/app-state.service.ts`, `*.spec.ts` | Specs verify reorder, conflict resolution, `canExport`, and reset behavior. | 140 |
| 3.2 | Worker bridge | Build `merge-orchestrator.service.ts` to lazily create Worker, map messages to state, expose progress stream. | `src/app/core/merge/merge-orchestrator.service.ts`, `*.spec.ts` | Specs verify message mapping, lazy worker creation, error handling, and teardown; `ng test` passes. | 170 |
| 3.3 | Upload feature | Implement drop zone, file validation, device list, duplicate warnings, and upload route screen. | `src/app/shared/drop-zone/*`, `src/app/features/upload/*`, `file-size.pipe.ts`, `*.spec.ts` | Specs cover drop, invalid file warning, duplicate skip, and state population. | 220 |
| 3.4 | Priority feature | Implement reorder UI and state persistence for explicit device priority before merge starts. | `src/app/features/priority/*`, `*.spec.ts` | Specs prove drag/reorder or fallback buttons update order and block continue until valid. | 180 |

## Batch 4: Merge Review Flow / PR 4

| ID | Title | Description | Files to create/modify | Acceptance criteria | Est. lines |
|---|---|---|---|---|---:|
| 4.1 | Merge progress UI | Create merge screen that starts orchestration, renders worker progress, and routes on completion. | `src/app/features/merge-progress/*`, `*.spec.ts` | Specs cover progress rendering, worker start, error display, and route transition. | 150 |
| 4.2 | Conflicts UI | Build conflict review screen and presentational card with one-winner selection per conflict. | `src/app/features/conflicts/*`, `src/app/features/conflicts/conflict-card/*`, `*.spec.ts` | Specs cover field diff display, device names, last modified values, and exact-one selection rule. | 260 |
| 4.3 | Export feature | Build ZIP assembly, SHA-1 manifest generation, Blob download, and export summary screen. | `src/app/core/export/export.service.ts`, `src/app/features/export/*`, `*.spec.ts` | Specs prove manifest hash, schemaVersion 16, deviceName, download trigger, and blocked export with unresolved conflicts. | 220 |
| 4.4 | Routing and guards | Add lazy routes, functional guards, hash routing, and shell composition. | `src/app/app.routes.ts`, `src/app/app.component.*`, guard specs | Specs cover upload redirects, guard failures, and export route access only when allowed. | 140 |

## Batch 5: Release Hardening / PR 5

| ID | Title | Description | Files to create/modify | Acceptance criteria | Est. lines |
|---|---|---|---|---|---:|
| 5.1 | Global styling | Add system-font CSS tokens, responsive layout, feature shells, and accessible states. | `src/styles.css`, `src/app/**/*.css`, visual specs as applicable | Specs/snapshots verify responsive shell classes and no external font dependency. | 110 |
| 5.2 | GitHub Pages deploy | Configure base href/hash-safe deploy script or Actions workflow for static hosting. | `package.json`, `angular.json`, `.github/workflows/deploy.yml` or `README` notes, related specs | CI/deploy config builds app for Pages and preserves hash-route refresh behavior. | 120 |

## Total Estimated Changed Lines

**2,640 lines**

Flag if >800: **Yes**

## Completion Status

- [x] 1.1 Scaffold app
- [x] 1.2 Domain models
- [x] 1.3 Backup ingestion
- [x] 2.1 SQL adapter
- [x] 2.2 Merge worker
- [x] 2.3 Conflict engine
- [x] 3.1 App state store
- [x] 3.2 Worker bridge
- [x] 3.3 Upload feature
- [x] 3.4 Priority feature
- [x] 4.1 Merge progress UI
- [x] 4.2 Conflicts UI
- [x] 4.3 Export feature
- [x] 4.4 Routing and guards
- [x] 5.1 Global styling
- [x] 5.2 GitHub Pages deploy
