# Proposal: Phase 1 — JW Library Backup Merger

## Intent
**Problem Statement**: Users studying with JW Library across multiple devices (e.g., iPad and iPhone) experience fragmented data. Restoring a backup from one device onto another overwrites and destroys the destination data.
**Product Outcome**: A browser-based tool that safely merges multiple `.jwlibrary` backups into a single, comprehensive backup file without data loss.

## Target Users
JW Library users with multiple devices who study regularly. They range from non-technical to power users. They need a simple, privacy-respecting, reliable tool to consolidate their study data.

## Solution Overview
A 100% client-side Web/Angular application that ingests multiple `.jwlibrary` ZIP archives, parses their SQLite databases, and executes a multi-tier dependency-aware merge algorithm. It presents an explicit UI for resolving conflicts manually and downloads a valid JW Library backup.

## User Journey
1. **Drop**: User drops multiple `.jwlibrary` files.
2. **Prioritize**: User drags and drops device cards to explicitly set device priority.
3. **Process**: The tool extracts and analyzes the data locally.
4. **Review**: User manually reviews ALL conflicts (same entity, different content) and chooses the winner.
5. **Download**: User downloads the merged `.jwlibrary` file.

## Scope

### In Scope
- All 6 tiers of standard entity merge (Location, Tag, UserMark, BlockRange, Note, TagMap, Bookmark, InputField, LastModified).
- **Playlists**: PlaylistItem and related tables (PlaylistItemAccuracy, PlaylistItemIndependentMediaMap, PlaylistItemLocationMap, PlaylistItemMarker, PlaylistItemMarkerBibleVerseMap, PlaylistItemMarkerParagraphMap).
- Explicit device priority UI (drag to reorder devices, priority number shown).
- Manual conflict review for ALL conflicts (no silent auto-resolution).
- Valid `.jwlibrary` ZIP export with correct SHA-1 manifest hash.
- Privacy-first: all processing in-browser, no network calls, no telemetry.

### Out of Scope
- `schemaVersion` other than 16.
- OPFS session persistence.
- Diff visualization (showing what changed between versions).
- History of past merges.
- Automatic cloud sync.

## Capabilities

### New Capabilities
- `backup-ingestion`: Extract, validate, and read `.jwlibrary` files and `manifest.json`.
- `merge-engine`: Multi-tier SQLite merge algorithm handling FK re-mapping, including Playlists.
- `conflict-resolution`: Explicit device priority ranking and manual UI for all data conflicts.
- `export-generator`: Re-bundle merged db into a valid `.jwlibrary` ZIP with accurate SHA-1 hash.

### Modified Capabilities
- None

## Business Rules
- A `Guid` always identifies the canonical entity across devices.
- Device priority order (set by user) is the final tie-breaker for equal-timestamp conflicts.
- Manual conflict review applies to ALL conflicts.
- Merged backup must pass JW Library restore validation (`schemaVersion`, SHA-1 hash).
- No data is ever sent over the network.

## Affected Areas
| Area | Impact | Description |
|------|--------|-------------|
| `src/app/core/backup/` | New | Parsing, validation, extraction of ZIPs |
| `src/app/core/database/` | New | SQLite read/write abstraction (`sql.js`) |
| `src/app/core/merge/` | New | Merge algorithm, conflict detection, FK re-mapping |
| `src/app/core/export/` | New | Assemble output ZIP and manifest hash |
| `src/app/features/upload/` | New | File drop UI and device priority |
| `src/app/features/conflicts/` | New | Manual conflict review UI |
| `src/app/features/download/` | New | Export trigger and summary |

## Risks and Assumptions
| Risk | Likelihood | Mitigation |
|------|------------|------------|
| Schema mismatches | High | Strict `schemaVersion=16` validation. |
| Memory limits | Low | Use `sql.js` in a Worker; ArrayBuffer limits > DB sizes. |

## Enhancement Ideas (Future Phases)
- Newer `schemaVersion` support.
- OPFS-based session resume.
- Visual text diffing.
- Auto-merge via File System Access API.

## Rollback Plan
Client-side only application. Rollback is a simple static host revert. Users' original backup files are never modified, serving as implicit data rollback.

## Dependencies
- `sql.js` (SQLite in browser)
- `fflate` (ZIP extraction/creation)

## Success Criteria
- [ ] Tool ingests multiple `.jwlibrary` files.
- [ ] User can drag-and-drop to set device priority.
- [ ] User is prompted to resolve conflicts manually.
- [ ] Playlists and all study data merge correctly (FKs remapped).
- [ ] Output ZIP restores cleanly into JW Library.
