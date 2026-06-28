# Exploration: Phase 1 — JW Library Backup Merger

> Status: complete | Date: 2026-06-27 | Author: sdd-explore executor
> Change: `phase1-merger`

---

## 1. Current State

The project is a greenfield Angular 20+ SPA with no scaffold yet. The openspec
configuration is in place (mode: openspec, schemaVersion 16, Jasmine/Karma tests,
signals-first, standalone components). No Angular project has been generated.

The problem domain is fully understood from prior analysis:

- **Input**: N × `.jwlibrary` files (ZIP archives, each containing `manifest.json`,
  `userData.db` (SQLite), and `default_thumbnail.png`)
- **Output**: one `.jwlibrary` file that is a valid JW Library backup containing the
  union of all data, deduplicated and conflict-resolved
- **Constraint**: 100% browser-side; no server, no cloud, no auth

---

## 2. Affected Areas

No code exists yet. The following are the areas that will be created:

| Area | Reason |
|---|---|
| `src/app/core/backup/` | Parsing, validation, extraction of .jwlibrary ZIPs |
| `src/app/core/database/` | SQLite read/write engine abstraction |
| `src/app/core/merge/` | Merge algorithm, conflict detection, FK re-mapping |
| `src/app/core/export/` | Assemble output ZIP with valid manifest + hash |
| `src/app/features/upload/` | File drop UI, validation feedback |
| `src/app/features/preview/` | Per-file summary before merge |
| `src/app/features/conflicts/` | Conflict review UI |
| `src/app/features/download/` | Final export + download trigger |

---

## 3. Merge Algorithm Analysis — Table Dependency Graph

The core challenge: local integer PKs are meaningless across devices. The merge
must rebuild a clean integer ID space while preserving all cross-table relationships.

### 3.1 Dependency Order (must merge in this sequence)

```
[Tier 0 — No FK dependencies]
  Location         ← base reference table; deduplicate by natural UNIQUE key
                     (BookNumber, ChapterNumber, KeySymbol, MepsLanguage, Type)
  Tag              ← deduplicate by (Type, Name)

[Tier 1 — Depends on Location only]
  UserMark         ← deduplicate by UserMarkGuid; FK → Location (remapped)
  InputField       ← PK is (LocationId, TextTag); merge by LocationId (remapped)

[Tier 2 — Depends on UserMark]
  BlockRange       ← deduplicate by content (no GUID); FK → UserMark (remapped)
                     natural key: (UserMarkId, BlockType, Identifier, StartToken, EndToken)

[Tier 3 — Depends on Location + UserMark]
  Note             ← deduplicate by Guid; FK → Location, UserMark (both remapped)
                     conflict: same Guid, different LastModified → newer wins

[Tier 4 — Depends on Location + Note]
  TagMap           ← no dedup GUID; FK → Tag, Location, Note (all remapped)
                     natural key: (TagId, NoteId OR LocationId) — insert if not exists

[Tier 5 — Depends on Location]
  Bookmark         ← natural UNIQUE (PublicationLocationId, Slot); last-modified wins
                     FK → Location (two FKs: LocationId + PublicationLocationId)

[Tier 6 — Metadata]
  LastModified     ← single-row; set to NOW at export time

[Out of scope — Tier 7]
  PlaylistItem and related tables (media management) — deferred to Phase 2
```

### 3.2 FK Remapping Strategy

Each merge must maintain an **ID translation map** per source file:

```typescript
interface IdTranslationMap {
  location:  Map<number, number>;  // oldLocationId  → newLocationId
  userMark:  Map<number, number>;  // oldUserMarkId  → newUserMarkId
  note:      Map<number, number>;  // oldNoteId      → newNoteId
  tag:       Map<number, number>;  // oldTagId       → newTagId
}
```

Algorithm for each table:
1. Extract all rows from source DB
2. Remap FK columns using the translation map for already-merged tiers
3. Check for existence in the merged DB (by GUID or natural key)
4. If new: INSERT → record new auto-PK in translation map
5. If duplicate: skip INSERT, still record old→new mapping (other tables depend on it)
6. If conflict: apply conflict resolution rule, then proceed

---

## 4. Conflict Scenarios

### 4.1 Conflict Matrix

| Entity | Conflict Trigger | Resolution Rule | Notes |
|---|---|---|---|
| **Note** | Same `Guid`, different `Content` or `LastModified` | Newer `LastModified` wins | If timestamps are equal and content differs: flag for manual review |
| **Note** | Same `Guid`, one has `Title`, other does not | Keep non-null Title regardless of timestamp | Edge case: do not silently drop data |
| **UserMark** | Same `UserMarkGuid`, different `ColorIndex` or `StyleIndex` | Newer `Version` field wins | Version is an int; increment when re-coloring |
| **Bookmark** | Same `(PublicationLocationId, Slot)`, different `Title`/`Snippet` | Newer source file order; no timestamp available | Use file order (user controls drop order) |
| **Location** | Merged by natural key, but `Title` differs | Keep first encountered | Title is display-only, not logic-affecting |
| **Tag** | Merged by `(Type, Name)` → always idempotent | No conflict possible | |
| **TagMap** | Row exists with same (TagId, NoteId) after remapping | Skip duplicate; idempotent | Position may differ — keep first |
| **InputField** | Same `(LocationId, TextTag)` after remapping | Newer source wins; no timestamp — use file order | User fills forms in latest session |
| **BlockRange** | Same `UserMarkId` + range coords after remapping | Idempotent insert (natural key is the full range) | No GUID; compare all columns |

### 4.2 Edge Cases That Are NOT Conflicts But Can Corrupt

- **Deleted data**: JW Library can delete notes. If device A deleted a note and device B
  still has it — the note will be restored in the merge. This is intentional (no-delete
  wins policy). Users are informed.
- **Duplicate Locations with minor field variation**: e.g., same book/chapter but
  `IssueTagNumber` differs across magazine editions. These are genuinely different
  locations, not duplicates. Natural key must include `IssueTagNumber`.
- **Clock skew**: `LastModified` is a device timestamp. Two devices with wrong clocks
  can produce wrong winner selection. No remedy without manual review.
- **Orphan TagMap rows**: If a Note is deduplicated (old NoteId discarded), TagMap rows
  pointing to the old NoteId must be remapped before insert, not silently dropped.
- **BlockRange on a merged UserMark**: If the same highlight exists on two devices but
  with different block ranges (user extended the highlight on one device), we have two
  valid block ranges for the same UserMarkGuid. Resolution: keep ranges from the winner
  UserMark's device (by Version).

### 4.3 Conflict Severity Classification

| Level | Description | Phase 1 behavior |
|---|---|---|
| **Auto-resolved** | Clear winner (timestamp, version) | Silent merge, logged |
| **Soft conflict** | Ambiguous (equal timestamp, content differs) | Flag in review screen |
| **Hard conflict** | Schema ambiguity (e.g., future schemaVersion) | Abort with error |

---

## 5. Browser Technology Stack

### 5.1 SQLite in the Browser

#### Option A: `sql.js` v1.14.1

| Dimension | Detail |
|---|---|
| Origin | SQLite compiled to Wasm via Emscripten |
| API style | Synchronous, imperative JS object |
| Integration | Loads `sql-wasm.wasm` + `sql-wasm.js`; wasm must be served as asset |
| Angular setup | Configure `assets` in `angular.json` to copy `.wasm`; set `locateFile` in init |
| Worker support | Yes — separate `worker.sql-wasm.js` available |
| COOP/COEP required | **No** — runs in main thread or classic worker, no OPFS |
| TypeScript | Types available (`@types/sql.js`) |
| Bundle overhead | ~2 MB wasm + ~400 KB JS |
| Maturity | 13.6k stars, v1.14.1, active |
| Limitation | Entire DB in memory as `Uint8Array`; no persistence to disk |

**Angular asset config needed:**
```json
"assets": ["src/assets", { "glob": "sql-wasm.wasm", "input": "node_modules/sql.js/dist/", "output": "/" }]
```

#### Option B: `@sqlite.org/sqlite-wasm` v3.53.0-build1

| Dimension | Detail |
|---|---|
| Origin | Official SQLite project, community npm wrapper |
| API style | `oo1` OO API (modern); Worker1/Promiser1 deprecated as of 2026-04-15 |
| OPFS support | Yes — requires COOP + COEP HTTP headers (`same-origin` / `require-corp`) |
| COOP/COEP required | **Yes** for OPFS (Worker variant); **No** for main-thread in-memory |
| TypeScript | Built-in declarations (`.d.ts` included) |
| Bundle overhead | Similar to sql.js |
| Maturity | 515k weekly downloads, Apache-2.0, official SQLite sub-project |
| Static hosting | COOP/COEP headers must be set by host (GitHub Pages does NOT set them) |

**Critical constraint**: The app targets static hosting (GitHub Pages / Netlify / local).
GitHub Pages does not allow custom HTTP response headers. COEP is therefore
**not available on GitHub Pages** without a Service Worker workaround (coi-serviceworker).

#### Recommendation: `sql.js`

- No COOP/COEP requirement → works on GitHub Pages out of the box
- Entire DB fits in memory (8 MB per file, realistic: 3–5 files = ~40 MB — well within
  Chrome/Firefox limits of 1 GB+ for ArrayBuffer)
- Worker-based version available to keep UI responsive during merge
- Synchronous API is easier to wrap in a typed Angular service
- Proven pattern for file-in → manipulate → export-as-Uint8Array → ZIP

**Defer `@sqlite.org/sqlite-wasm`** for a Phase 2 where OPFS persistence is needed
(e.g., saving work-in-progress) and hosting with header control is available.

---

### 5.2 ZIP Handling

#### Option A: `JSZip` v3.10.1

| Dimension | Detail |
|---|---|
| API | Promise-based; `JSZip.loadAsync(file)`, `.file(name).async('uint8array')` |
| Bundle size | ~90 KB minified |
| Streaming | No |
| TypeScript | Included |
| Usage | Very widely used; ~50M weekly downloads historically |

#### Option B: `fflate` v0.8.3

| Dimension | Detail |
|---|---|
| API | Sync (`unzipSync`) + async (`unzip`) + streaming |
| Bundle size | **5–8 KB** for ZIP support (tree-shakeable) |
| Performance | Up to 50% faster than pako-based libs; parallelizes via Workers |
| TypeScript | Built-in |
| Usage | 51M weekly downloads; 0 dependencies |

#### Recommendation: `fflate`

- 10× smaller bundle than JSZip
- Better performance for multi-file parallel decompression
- Tree-shakeable: we only need `unzipSync` + `zipSync`
- API: `unzipSync(new Uint8Array(fileBuffer))` → `Record<string, Uint8Array>` — perfect
  fit for reading the 3 files inside a `.jwlibrary` archive
- For output: `zipSync({ 'manifest.json': manifestBytes, 'userData.db': dbBytes, 'default_thumbnail.png': thumbnailBytes })`

---

### 5.3 SHA-1 for Manifest Hash

The `manifest.json` contains a `hash` field. Reverse-engineering from prior inspection
confirms this is a SHA-1 hex digest of the `userData.db` binary content.

**Solution**: `window.crypto.subtle.digest('SHA-1', dbUint8Array)`

- Available in all modern browsers (Baseline: Widely available since Jan 2020)
- Requires HTTPS (Secure Context) — not an issue for GitHub Pages / Netlify / local
- No library needed; zero bundle cost
- SHA-1 is flagged as cryptographically weak but JW Library uses it for integrity
  checking, not security. We match the existing format.

```typescript
async function computeSha1Hex(data: Uint8Array): Promise<string> {
  const hashBuffer = await crypto.subtle.digest('SHA-1', data);
  return Array.from(new Uint8Array(hashBuffer))
    .map(b => b.toString(16).padStart(2, '0'))
    .join('');
}
```

---

### 5.4 Technology Decision Summary

| Need | Library | Version | Bundle Cost |
|---|---|---|---|
| SQLite read/write | `sql.js` | 1.14.1 | ~2.4 MB (wasm + js) |
| ZIP decompress/compress | `fflate` | 0.8.3 | ~8 KB |
| SHA-1 hash | Web Crypto API | built-in | 0 KB |
| File input | HTML File API + drag-drop | built-in | 0 KB |
| File download | `URL.createObjectURL` | built-in | 0 KB |

**Total third-party JS addition**: ~8 KB (excl. sql.js wasm which is a separate asset)

---

## 6. UX Flow — Ideal User Journey

### Phase: Drop

```
[Landing screen]
  ┌─────────────────────────────────────┐
  │  JW Backup Merger                   │
  │  ─────────────────                  │
  │  Drop your .jwlibrary files here    │
  │  [  Drop Zone — dashed border  ]    │
  │  or [Browse files]                  │
  │                                     │
  │  ℹ️  Files never leave your device  │
  └─────────────────────────────────────┘
```

Key UX principles:
- Privacy-first message: "all processing is local, no upload"
- Accept multiple files (up to N, display warning if N > 10 for performance)
- Show file chips as dropped: filename + size + device name from manifest
- Validate on drop: check ZIP structure, check manifest.json presence, check schemaVersion

### Phase: Preview

```
[Preview screen]
  Files loaded: 3
  ┌──────────────┬──────────────┬──────────────┐
  │ 📱 iPhone    │ 💻 MacBook   │ 📟 iPad      │
  │ 2026-06-20   │ 2026-06-15   │ 2026-06-10   │
  │ Notes: 247   │ Notes: 215   │ Notes: 199   │
  │ Marks: 1,203 │ Marks: 890   │ Marks: 743   │
  │ Bookmarks: 8 │ Bookmarks: 5 │ Bookmarks: 7 │
  └──────────────┴──────────────┴──────────────┘
  [Analyze & Merge ▶]
```

- Cards per file showing: device name, creation date, record counts per table
- Reorderable (drag-and-drop order = tie-breaker for conflicts with equal timestamps)
- Allow removal of a file from the merge set

### Phase: Merge (processing)

```
[Progress screen]
  Merging 3 backups...
  ████████░░░░░░░░  52%
  ✅ Locations: 4,821 merged
  ✅ Tags: 12 merged
  ✅ UserMarks: 1,847 merged
  ⏳ Notes: processing...
  
  ⚠️  3 conflicts detected — review after merge
```

- Runs in a Web Worker (sql.js worker variant) to avoid blocking UI
- Progress signal updated per table
- Non-blocking; user cannot cancel mid-merge (simplicity for Phase 1)

### Phase: Conflict Review

```
[Conflict Review — 3 conflicts]
  ──────────────────────────────────────────────────────
  Note: "Matthew 5:3 — study note"
  ┌─────────────────────┬───────────────────────────────┐
  │ iPhone (Jun 20)     │ MacBook (Jun 15)              │
  │ "The poor in spirit │ "The poor in spirit means..." │
  │ refers to those..." │                               │
  │ [Use this ▶]        │ [Use this ▶]                  │
  └─────────────────────┴───────────────────────────────┘
  [← prev]  1 of 3  [next →]
  ──────────────────────────────────────────────────────
  [Skip all — use newer]   [Download anyway]
```

- Only shown for SOFT conflicts (ambiguous/equal timestamp, content differs)
- Auto-resolved conflicts are logged, not shown here
- User can skip review ("use newer wins everywhere")
- Each conflict: side-by-side diff of the content

### Phase: Download

```
[Download screen]
  ✅ Merge complete!
  ────────────────────────────────
  Total notes:     268
  Total highlights: 1,989
  Total bookmarks: 12
  Auto-resolved:   47 conflicts
  Manual:          3 conflicts
  ────────────────────────────────
  [⬇️  Download merged.jwlibrary]
  
  To restore: open JW Library → Settings → Backup & Restore → Restore
```

- Summary statistics
- Clear restoration instructions (non-technical users need this)
- Download button triggers `URL.createObjectURL(blob)` with auto-revoke

---

## 7. Phase 1 Scope Boundary

### 7.1 In Scope — Phase 1 MVP

| Feature | Rationale |
|---|---|
| Load 2–N `.jwlibrary` files via file picker or drag-drop | Core value proposition |
| Validate ZIP structure and schemaVersion (reject ≠ 16) | Prevent corrupt output |
| Parse `manifest.json` per file | Extract device name, date for UI |
| Extract and read `userData.db` with sql.js | Core engine |
| Merge: Location (Tier 0) | Required by all other tiers |
| Merge: Tag (Tier 0) | Required by TagMap |
| Merge: UserMark (Tier 1) | Highlights depend on this |
| Merge: BlockRange (Tier 2) | Part of highlight data |
| Merge: Note (Tier 3) — newest-wins on Guid conflict | Primary user data |
| Merge: TagMap (Tier 4) | Tag associations |
| Merge: Bookmark (Tier 5) | Bookmarks are key study data |
| Merge: InputField (Tier 1) | Form field answers |
| Conflict review UI for Notes (equal timestamp, content differs) | Soft conflicts |
| Export: assemble valid output ZIP (manifest + db + thumbnail) | The deliverable |
| Compute SHA-1 hash for manifest | Required for JW Library to accept the file |
| Set `LastModified` to current timestamp | Required for valid backup |
| Download as `merged-backup.jwlibrary` | The user deliverable |
| Per-file preview (device name, counts) | Essential UX before merge |
| Merge progress feedback | UX for multi-file, potentially slow operation |

### 7.2 Explicitly Out of Scope — Phase 1

| Feature | Reason |
|---|---|
| PlaylistItem / playlist tables | Complex media management; rarely used for Bible study data; separate domain |
| schemaVersion ≠ 16 support | Unknown schema diffs; add per version as needed |
| Session persistence (save work-in-progress) | No OPFS; reload = restart |
| Undo / re-merge after download | Out of scope; re-run the tool |
| Diff visualization (line-level) | Nice to have; adds complexity; ship note text side-by-side instead |
| Offline PWA (service worker) | Separate concern; pure SPA works offline by default once loaded |
| Multiple output formats | One valid .jwlibrary is the deliverable |
| Import directly into JW Library via API | JW Library exposes no web API |
| Account/profile management | No auth; single-session tool |
| History of past merges | No persistence in Phase 1 |

---

## 8. Enhancement Ideas (Post-Phase 1)

### High Value

| Idea | Why it helps |
|---|---|
| **Visual diff per note** | Users can see exactly what changed between versions — builds trust |
| **Merge history log** | Download a JSON/CSV of all decisions made — audit trail |
| **Dry-run mode** | Preview what the merge will look like without generating the file |
| **schemaVersion negotiation** | As JW Library releases schema 17, 18 — detect and migrate |
| **OPFS-based session resume** | User drops files, browser closes accidentally, can resume |

### Medium Value

| Idea | Why it helps |
|---|---|
| **Highlight color conflict visualization** | Show which verse has conflicting colors |
| **Drag-to-reorder priority** | User drags file cards to set conflict priority explicitly |
| **Per-table merge statistics export** | Power users want to know what happened |
| **Tag cleanup** | Detect and merge duplicate tags with different casing |
| **Note content search** | Find specific notes before downloading |

### Long Term / Speculative

| Idea | Why it helps |
|---|---|
| **Scheduled auto-merge via File System Access API** | User grants folder access; app merges nightly |
| **Multi-language support** | Congregation members in non-English territories |
| **PWA + offline** | Install as app; works fully offline |
| **Playlist / media merge** | Covers full backup scope including audio/video playlists |
| **JW Library format version tracker** | Community wiki + automatic schema diff detection |

---

## 9. Risks and Open Questions

### 9.1 Technical Risks

| Risk | Severity | Mitigation |
|---|---|---|
| `userData.db` schema changes in future JW Library update (v17+) | **High** | Validate schemaVersion on load; reject unknown versions with clear error |
| SHA-1 hash format in manifest.json is not actually SHA-1 of the raw db | **Medium** | Verify by running known backup through the tool and checking hash match against original manifest |
| sql.js `.wasm` file not served correctly (MIME type / CSP) | **Medium** | Angular asset config must explicitly copy wasm; add MIME type check in CI |
| Memory limit with many large files | **Medium** | Each 8 MB db = ~8 MB in-heap; 10 files = ~80 MB; well within limits, but add a file count warning at 5+ |
| GitHub Pages COOP/COEP headers (if we later switch to @sqlite.org/sqlite-wasm) | **Low for Phase 1** | `sql.js` doesn't need them; document constraint for future migration |
| User device clock skew causing wrong conflict winner | **Medium** | Document known limitation; consider exposing file-order tie-breaker as UX control |

### 9.2 Open Questions

| Question | Impact | Resolution path |
|---|---|---|
| Does JW Library validate the SHA-1 hash on restore? | High — if yes, wrong hash = restore failure | Test empirically: modify a db, recalculate hash, try restoring |
| Is the hash SHA-1 of the raw SQLite bytes, or of a specific table's content? | High | Inspect a known backup: `sha1(userData.db bytes)` vs what manifest says |
| Are PlaylistItem tables populated in typical user backups? | Medium | Survey users; if empty for most, deferral is low risk |
| Does JW Library enforce `schemaVersion` on restore? | High | Test empirically: set schemaVersion to 16 in merged output; confirm it restores |
| Can `InputField` rows exist without a corresponding `Location`? | Medium | Inspect schema FK constraints; if FK is enforced, order matters |
| What happens if the user drops the same file twice? | Low | Detect by `manifest.json` `deviceName` + `creationDate` equality; show warning |
| Are `Note.BlockIdentifier` / `Note.BlockType` needed for merge correctness? | Medium | These link a note to a specific paragraph in a publication; must be preserved, not recalculated |

### 9.3 The "No Delete" Policy Risk

If a user deleted a note on one device, and a different device still has it, the merge
will restore the deleted note. This is the expected behavior of a "union merge" strategy,
but it might surprise users.

**Mitigation**: Document this clearly in the UI ("deleted notes may be restored").
Phase 2 could add a "deletion-aware" mode if this causes friction.

---

## Approaches Summary

### Approach 1: sql.js + fflate + Web Crypto (recommended)

- **Pros**: No COOP/COEP, GitHub Pages compatible, zero-config headers, proven libraries,
  synchronous API simpler to test, complete feature coverage
- **Cons**: ~2.4 MB wasm asset (gzipped: ~900 KB); must configure Angular assets
- **Effort**: Medium

### Approach 2: @sqlite.org/sqlite-wasm + fflate + Web Crypto

- **Pros**: Official SQLite project; TypeScript types built-in; OPFS for future
- **Cons**: COOP/COEP required for Worker mode (blocks GitHub Pages); main-thread in-memory
  mode is available but blocks UI; Worker1/Promiser1 APIs deprecated
- **Effort**: Medium-High (header infra required)

### Recommendation

**Approach 1**. The COOP/COEP constraint is a genuine blocker for the primary deployment
target (GitHub Pages). sql.js is battle-tested, has 13.6k stars, and the API is simpler
to wrap in a typed Angular service.

---

## Ready for Proposal

**Yes.** The exploration has surfaced all key decisions:

1. Merge order is well-defined (6 dependency tiers)
2. Conflict types are enumerated with resolution rules
3. Technology stack is decided (sql.js, fflate, Web Crypto)
4. UX flow is designed (5 phases)
5. Phase 1 boundary is drawn (playlist tables deferred)
6. Risks and open questions are documented

The orchestrator should proceed to `sdd-propose` to formalize scope, acceptance criteria,
and rollback plan.
