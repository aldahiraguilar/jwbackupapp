# Design: Phase 1 — JW Library Backup Merger

> Status: complete | Date: 2026-06-27 | Author: sdd-design executor
> Change: `phase1-merger`

---

## Technical Approach

Greenfield Angular 20+ SPA. All merge work runs inside a Web Worker to keep the
UI thread free. The Worker owns sql.js (SQLite engine) for the full lifecycle:
load WASM → open DBs → merge → export bytes. The main thread owns signals-based
state and routes. Communication between them uses a typed `WorkerMessage` protocol.

No NgRx. Central signal store (`AppStateService`) is the single source of truth.
Components are thin projectors: they read signals, fire outputs, nothing more.

---

## Architecture Decisions

| Decision | Choice | Rejected | Rationale |
|---|---|---|---|
| SQLite library | `sql.js` 1.14.1 | `@sqlite.org/sqlite-wasm` | No COOP/COEP required; GitHub Pages works out of the box |
| ZIP library | `fflate` 0.8.3 | `JSZip` | 10× smaller; tree-shakeable; faster decompression |
| SHA-1 | `window.crypto.subtle` | external lib | Zero bundle cost; built-in; correct for this non-security use |
| State management | Angular signals (`AppStateService`) | NgRx Signal Store | Complexity doesn't warrant NgRx for a single-session linear flow |
| Worker coupling | Typed message protocol (`WorkerMessage` union) | Direct Worker import | Keeps compile boundary clean; main thread never imports sql.js |
| Change detection | OnPush everywhere | Default | Aligns with project convention; eliminates accidental re-renders |
| Routing | Hash-based (`useHash: true`) | Path-based | GitHub Pages has no server-side routing; hash avoids 404 on reload |

---

## Project Structure

```
src/
├── app/
│   ├── core/
│   │   ├── backup/
│   │   │   ├── backup-reader.service.ts        # fflate decompress, manifest parse
│   │   │   ├── backup-validator.service.ts     # schemaVersion, ZIP structure checks
│   │   │   └── models/
│   │   │       ├── backup-file.model.ts
│   │   │       └── manifest.model.ts
│   │   ├── database/
│   │   │   └── models/
│   │   │       └── db-schema.model.ts          # typed row interfaces per table
│   │   ├── merge/
│   │   │   ├── models/
│   │   │   │   ├── id-translation-map.model.ts
│   │   │   │   ├── conflict.model.ts
│   │   │   │   └── merge-result.model.ts
│   │   │   └── worker/
│   │   │       ├── merge.worker.ts             # Web Worker entry point
│   │   │       └── worker-message.model.ts     # typed message union
│   │   ├── export/
│   │   │   ├── export.service.ts               # SHA-1 + fflate repack
│   │   │   └── models/
│   │   │       └── export-result.model.ts
│   │   └── state/
│   │       └── app-state.service.ts            # central signal store
│   ├── features/
│   │   ├── upload/
│   │   │   ├── upload.component.ts
│   │   │   ├── upload.component.html
│   │   │   └── upload.component.css
│   │   ├── priority/
│   │   │   ├── priority.component.ts
│   │   │   ├── priority.component.html
│   │   │   └── priority.component.css
│   │   ├── merge-progress/
│   │   │   ├── merge-progress.component.ts
│   │   │   ├── merge-progress.component.html
│   │   │   └── merge-progress.component.css
│   │   ├── conflicts/
│   │   │   ├── conflicts.component.ts
│   │   │   ├── conflicts.component.html
│   │   │   ├── conflicts.component.css
│   │   │   └── conflict-card/
│   │   │       ├── conflict-card.component.ts
│   │   │       ├── conflict-card.component.html
│   │   │       └── conflict-card.component.css
│   │   └── export/
│   │       ├── export.component.ts
│   │       ├── export.component.html
│   │       └── export.component.css
│   ├── shared/
│   │   ├── drop-zone/
│   │   │   ├── drop-zone.component.ts
│   │   │   └── drop-zone.component.css
│   │   └── pipes/
│   │       └── file-size.pipe.ts
│   ├── app.component.ts
│   ├── app.component.html
│   ├── app.component.css
│   └── app.routes.ts
├── assets/
│   └── (sql-wasm.wasm copied here by angular.json asset config)
└── styles.css
```

---

## Domain Models

```typescript
// core/backup/models/manifest.model.ts
export interface JwManifest {
  name: string;
  creationDate: string;
  deviceName: string;
  databaseVersion: number;
  schemaVersion: number;
  hash: string;
  userDataBackup: { lastModifiedDate: string; hash: string; schemaVersion: number };
}

// core/backup/models/backup-file.model.ts
export interface BackupFile {
  id: string;                 // crypto.randomUUID()
  fileName: string;
  manifest: JwManifest;
  dbBytes: Uint8Array;
  thumbnailBytes: Uint8Array;
  stats: BackupStats;         // record counts per table
}

export interface BackupStats {
  notes: number;
  userMarks: number;
  bookmarks: number;
  locations: number;
  tags: number;
}

// core/merge/models/id-translation-map.model.ts
export interface IdTranslationMap {
  location:  Map<number, number>;
  userMark:  Map<number, number>;
  note:      Map<number, number>;
  tag:       Map<number, number>;
  inputField: Map<string, string>;  // composite key: "oldLocationId:textTag"
}

// core/merge/models/conflict.model.ts
export type ConflictEntityType = 'Note' | 'Bookmark';

export interface Conflict {
  id: string;
  entityType: ConflictEntityType;
  fieldName: string;
  optionA: ConflictOption;
  optionB: ConflictOption;
  resolved: boolean;
  winner?: 'A' | 'B';
}

export interface ConflictOption {
  value: string;
  deviceName: string;
  lastModified: string | null;
}

// core/merge/models/merge-result.model.ts
export interface MergeResult {
  dbBytes: Uint8Array;
  conflicts: Conflict[];
  stats: MergeStats;
}

export interface MergeStats {
  locations: number;
  tags: number;
  userMarks: number;
  blockRanges: number;
  notes: number;
  tagMaps: number;
  bookmarks: number;
  inputFields: number;
  autoResolved: number;
  conflictsFound: number;
}

// core/merge/worker/worker-message.model.ts
export type WorkerInbound =
  | { type: 'START_MERGE'; files: SerializableBackupFile[]; deviceOrder: string[] }
  | { type: 'RESOLVE_CONFLICT'; conflictId: string; winner: 'A' | 'B' };

export type WorkerOutbound =
  | { type: 'PROGRESS'; step: string; percent: number; detail?: string }
  | { type: 'CONFLICT_FOUND'; conflict: Conflict }
  | { type: 'MERGE_COMPLETE'; result: MergeResult }
  | { type: 'ERROR'; message: string };

// SerializableBackupFile omits non-transferable objects
export interface SerializableBackupFile {
  id: string;
  deviceName: string;
  dbBytes: Uint8Array;
}
```

---

## Angular Signals Architecture — AppStateService

```typescript
// core/state/app-state.service.ts
export type AppPhase = 'upload' | 'priority' | 'merging' | 'conflicts' | 'export';

@Injectable({ providedIn: 'root' })
export class AppStateService {
  // Write signals (private)
  private readonly _phase      = signal<AppPhase>('upload');
  private readonly _backups    = signal<BackupFile[]>([]);
  private readonly _deviceOrder = signal<string[]>([]);   // BackupFile.id[]
  private readonly _progress   = signal<MergeProgress | null>(null);
  private readonly _conflicts  = signal<Conflict[]>([]);
  private readonly _mergeResult = signal<MergeResult | null>(null);

  // Read-only public surface
  readonly phase        = this._phase.asReadonly();
  readonly backups      = this._backups.asReadonly();
  readonly deviceOrder  = this._deviceOrder.asReadonly();
  readonly progress     = this._progress.asReadonly();
  readonly conflicts    = this._conflicts.asReadonly();
  readonly mergeResult  = this._mergeResult.asReadonly();

  // Derived
  readonly unresolvedConflicts = computed(() =>
    this._conflicts().filter(c => !c.resolved)
  );
  readonly canExport = computed(() =>
    this._mergeResult() !== null && this.unresolvedConflicts().length === 0
  );

  // Mutations
  addBackup(file: BackupFile): void { ... }
  removeBackup(id: string): void { ... }
  reorderDevices(order: string[]): void { ... }
  setProgress(p: MergeProgress): void { ... }
  addConflict(c: Conflict): void { ... }
  resolveConflict(id: string, winner: 'A' | 'B'): void { ... }
  setMergeResult(r: MergeResult): void { ... }
  reset(): void { ... }
}
```

---

## Web Worker Bridge

```
Main Thread                       merge.worker.ts
────────────────                  ─────────────────────────────
MergeOrchestrator                 Worker bootstrap
  .startMerge(files, order)  ──► { type: 'START_MERGE', ... }
                                      │
                              initSqlJs({ locateFile })
                              openDatabases(files)
                              runMergeAlgorithm()
                                      │
                              ◄── { type: 'PROGRESS', ... }  (per tier)
  state.setProgress()         ◄── { type: 'CONFLICT_FOUND', ... }
  state.addConflict()
                                      │ (waits for router nav to /conflicts)
  resolveConflict(id, winner) ──► { type: 'RESOLVE_CONFLICT', ... }
                                      │
                              ◄── { type: 'MERGE_COMPLETE', result }
  state.setMergeResult()
  router.navigate(['/export'])
```

`MergeOrchestrator` (injected service, main thread) owns the `Worker` instance,
converts inbound `WorkerOutbound` messages to state mutations, and exposes typed
methods for component use. The Worker is created lazily on first merge call.

The Worker uses the **synchronous** sql.js API (`new SQL.Database(bytes)`) — safe
inside a Worker, no async DB calls needed.

---

## Merge Algorithm

```
FUNCTION mergeDatabases(sources: DB[], deviceOrder: string[]) → MergedDB:

  mergedDb = new SQL.Database()           // blank in-memory SQLite
  runSchemaScript(mergedDb)               // CREATE TABLE statements from schema v16
  maps = Map<sourceId, IdTranslationMap>()

  // TIER 0 — no FK deps
  FOR each source IN deviceOrder:
    FOR each location IN source.query('SELECT * FROM Location'):
      existing = mergedDb.query(
        'SELECT LocationId FROM Location WHERE BookNumber=? AND ChapterNumber=?
         AND KeySymbol=? AND MepsLanguage=? AND Type=? AND IssueTagNumber=?',
        location.naturalKey
      )
      IF existing:
        maps[source.id].location.set(location.LocationId, existing.LocationId)
      ELSE:
        newId = mergedDb.insert(location)
        maps[source.id].location.set(location.LocationId, newId)

    FOR each tag IN source.query('SELECT * FROM Tag'):
      // same pattern, natural key = (Type, Name)

  // TIER 1 — depends on Location
  FOR each source IN deviceOrder:
    FOR each userMark IN source.query('SELECT * FROM UserMark'):
      remap: userMark.LocationId = maps[source.id].location.get(userMark.LocationId)
      existing = mergedDb.query('SELECT * FROM UserMark WHERE UserMarkGuid=?')
      IF existing AND userMark.Version > existing.Version:
        mergedDb.update(userMark)           // higher Version wins
      ELSE IF NOT existing:
        newId = mergedDb.insert(userMark)
      maps[source.id].userMark.set(userMark.UserMarkId, existing?.UserMarkId ?? newId)

    FOR each inputField IN source.query('SELECT * FROM InputField'):
      remap: inputField.LocationId = maps[source.id].location.get(...)
      // device priority order is the iteration order → first writer wins for InputField

  // TIER 2 — depends on UserMark
  FOR each source:
    FOR each blockRange IN source.query('SELECT * FROM BlockRange'):
      remap: blockRange.UserMarkId = maps[source.id].userMark.get(...)
      // natural key = (UserMarkId, BlockType, Identifier, StartToken, EndToken)
      existing = mergedDb.query('SELECT 1 FROM BlockRange WHERE ...naturalKey...')
      IF NOT existing: mergedDb.insert(blockRange)

  // TIER 3 — depends on Location + UserMark
  FOR each source:
    FOR each note IN source.query('SELECT * FROM Note'):
      remap FKs using maps[source.id]
      existing = mergedDb.query('SELECT * FROM Note WHERE Guid=?')
      IF NOT existing:
        newId = mergedDb.insert(note)
        maps[source.id].note.set(note.NoteId, newId)
      ELSE:
        // ALL Note collisions → manual conflict
        emit CONFLICT(Note, existing, note, deviceNames)
        // hold note.NoteId → existing.NoteId mapping tentatively
        maps[source.id].note.set(note.NoteId, existing.NoteId)

  // TIER 4 — depends on Tag + Location + Note
  FOR each source:
    FOR each tagMap IN source.query('SELECT * FROM TagMap'):
      remap all FK columns
      existing = mergedDb.query(
        'SELECT 1 FROM TagMap WHERE TagId=? AND NoteId IS ? AND LocationId IS ?'
      )
      IF NOT existing: mergedDb.insert(tagMap)

  // TIER 5 — depends on Location
  FOR each source:
    FOR each bookmark IN source.query('SELECT * FROM Bookmark'):
      remap FK columns (LocationId, PublicationLocationId)
      existing = mergedDb.query(
        'SELECT * FROM Bookmark WHERE PublicationLocationId=? AND Slot=?'
      )
      IF NOT existing: mergedDb.insert(bookmark)
      ELSE: emit CONFLICT(Bookmark, existing, bookmark, deviceNames)

  // TIER 6 — metadata
  mergedDb.run("DELETE FROM LastModified")
  mergedDb.run("INSERT INTO LastModified VALUES (?)", [now()])

  RETURN mergedDb.export()   // Uint8Array
```

After conflict resolution signals arrive, the Worker applies the winning row
(`UPDATE` or skip based on `winner`), then completes export.

---

## ZIP + Export Pipeline

```
User drops files
    │
    ▼ (main thread — BackupReaderService)
fflate.unzipSync(fileBytes)
    → manifest.json  → parse + validate (schemaVersion === 16)
    → userData.db    → Uint8Array
    → default_thumbnail.png → Uint8Array
    ↓
BackupFile[] stored in AppStateService
    │
    ▼ (Web Worker — MergeOrchestrator.startMerge)
sql.js: Database(dbBytes) × N sources
Run merge algorithm (6 tiers)
Emit progress, collect conflicts
    │
    ▼ (after all conflicts resolved)
mergedDb.export() → Uint8Array (mergedDbBytes)
    │
    ▼ (main thread — ExportService)
crypto.subtle.digest('SHA-1', mergedDbBytes)
    → hex string for manifest.hash
Build manifest object:
    { name: 'userData.db', deviceName: 'JW Backup Merger',
      schemaVersion: 16, hash: sha1hex,
      userDataBackup: { lastModifiedDate: now(), hash: sha1hex, schemaVersion: 16 } }
fflate.zipSync({
    'manifest.json': TextEncoder.encode(JSON.stringify(manifest)),
    'userData.db': mergedDbBytes,
    'default_thumbnail.png': thumbnailBytes   // from first input file
})
    → Uint8Array (outputZip)
URL.createObjectURL(new Blob([outputZip], { type: 'application/zip' }))
    → trigger <a download="merged-backup.jwlibrary"> click
```

---

## Component Architecture

| Component | Inputs | Outputs | Route |
|---|---|---|---|
| `UploadComponent` | — | — | `/upload` |
| `DropZoneComponent` (shared) | `accept: string`, `multiple: boolean` | `filesDropped: File[]` | — |
| `PriorityComponent` | — | — | `/priority` |
| `MergeProgressComponent` | — | — | `/merge` |
| `ConflictsComponent` | — | — | `/conflicts` |
| `ConflictCardComponent` | `conflict: Conflict` | `resolved: { id, winner }` | — |
| `ExportComponent` | — | — | `/export` |

All components: `changeDetection: ChangeDetectionStrategy.OnPush`.
All read state from `AppStateService` signals via `inject()`.
No `@Input()` on routed components — they read from the shared signal store.
`ConflictCardComponent` is a pure presentational component with `@Input` + `@Output`.

---

## Routing

```typescript
// app.routes.ts
export const routes: Routes = [
  { path: '',            redirectTo: 'upload', pathMatch: 'full' },
  { path: 'upload',     loadComponent: () => import('./features/upload/...') },
  { path: 'priority',   loadComponent: () => import('./features/priority/...'),
                         canActivate: [hasBackupsGuard] },
  { path: 'merge',      loadComponent: () => import('./features/merge-progress/...'),
                         canActivate: [hasBackupsGuard] },
  { path: 'conflicts',  loadComponent: () => import('./features/conflicts/...'),
                         canActivate: [mergeCompleteGuard] },
  { path: 'export',     loadComponent: () => import('./features/export/...'),
                         canActivate: [canExportGuard] },
];
```

Route guards are functional (`CanActivateFn`), inject `AppStateService`, redirect
to `/upload` on failure. Hash routing enabled: `withHashLocation()` in
`provideRouter(routes, withHashLocation())`.

```typescript
export const hasBackupsGuard: CanActivateFn = () => {
  const state = inject(AppStateService);
  return state.backups().length >= 1 ? true : router.createUrlTree(['/upload']);
};
```

---

## Styling

- **No external UI library.** Raw CSS only.
- **System font stack**: `font-family: system-ui, -apple-system, sans-serif`
- **Component-scoped CSS** (Angular's default view encapsulation)
- **Mobile-first layout**: `max-width: 640px`, centered, `padding: 1rem`
- **Color tokens** in `styles.css` as CSS custom properties:
  ```css
  :root {
    --color-primary: #1a73e8;
    --color-surface: #ffffff;
    --color-text: #202124;
    --color-border: #dadce0;
    --color-warn: #d93025;
    --color-success: #188038;
  }
  ```
- **No external fonts** (spec requirement — privacy)
- Drag-and-drop priority: native HTML5 drag-drop API via `CDK DragDrop` is
  acceptable since Angular CDK is already in the dependency tree of Angular CLI
  projects. If CDK is not added, fallback to a pure CSS reordering with up/down
  buttons for simplicity.

---

## angular.json Asset Config

```json
"assets": [
  {
    "glob": "**/*",
    "input": "src/assets",
    "output": "/assets"
  },
  {
    "glob": "sql-wasm.wasm",
    "input": "node_modules/sql.js/dist/",
    "output": "/"
  }
]
```

sql.js `locateFile` callback in the Worker:

```typescript
initSqlJs({
  locateFile: (file: string) => `/${file}`
});
```

This resolves `sql-wasm.wasm` from the root of the deployed site, matching the
asset output path above.

---

## File Changes

| File | Action | Description |
|---|---|---|
| `src/app/core/state/app-state.service.ts` | Create | Central signal store |
| `src/app/core/backup/backup-reader.service.ts` | Create | fflate decompress + manifest parse |
| `src/app/core/backup/backup-validator.service.ts` | Create | Schema version + ZIP validation |
| `src/app/core/backup/models/*.ts` | Create | BackupFile, JwManifest interfaces |
| `src/app/core/database/models/db-schema.model.ts` | Create | Typed row interfaces (Location, Note, etc.) |
| `src/app/core/merge/models/*.ts` | Create | IdTranslationMap, Conflict, MergeResult |
| `src/app/core/merge/worker/merge.worker.ts` | Create | Web Worker — sql.js + full merge algorithm |
| `src/app/core/merge/worker/worker-message.model.ts` | Create | Typed Worker message union |
| `src/app/core/merge/merge-orchestrator.service.ts` | Create | Main-thread Worker bridge service |
| `src/app/core/export/export.service.ts` | Create | SHA-1 + fflate repack + download trigger |
| `src/app/features/upload/*.ts` | Create | File drop screen |
| `src/app/features/priority/*.ts` | Create | Device reorder screen |
| `src/app/features/merge-progress/*.ts` | Create | Progress screen (reads Worker events) |
| `src/app/features/conflicts/*.ts` | Create | Conflict review screen |
| `src/app/features/conflicts/conflict-card/*.ts` | Create | Presentational conflict card |
| `src/app/features/export/*.ts` | Create | Summary + download screen |
| `src/app/shared/drop-zone/*.ts` | Create | Reusable drop zone component |
| `src/app/shared/pipes/file-size.pipe.ts` | Create | Human-readable file size |
| `src/app/app.routes.ts` | Create | Lazy routes + functional guards |
| `src/app/app.component.ts` | Create | Shell with `<router-outlet>` |
| `src/styles.css` | Create | CSS custom properties, global reset |
| `angular.json` | Create | Asset config for sql-wasm.wasm |

---

## Open Questions

- [ ] Empirically verify: is `manifest.hash` = SHA-1 of raw `userData.db` bytes?
      (Must test with a known backup before shipping export logic.)
- [ ] Does JW Library enforce `schemaVersion: 16` on restore, or is it advisory?
      (Determines whether we must preserve it exactly.)
- [ ] Does `IssueTagNumber` need to be part of the Location natural key?
      (Explore phase flagged this as a risk for magazine publications.)
- [ ] Angular CDK DragDrop vs. plain HTML5 drag API for device priority reorder?
      (Decide when scaffolding the priority component.)
