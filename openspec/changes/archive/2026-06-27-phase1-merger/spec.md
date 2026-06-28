# Phase 1 — JW Library Backup Merger Specification

## Purpose
A browser-based tool that safely merges multiple `.jwlibrary` backups into a single, comprehensive backup file without data loss.

## Requirements

### Requirement: Privacy and Environment
The system MUST process all files entirely in browser memory.
The system MUST NOT make any network calls during processing.
The system MUST NOT include analytics, telemetry, or external fonts (use system fonts).

### Requirement: Export Generation
The system MUST export a valid `.jwlibrary` ZIP file.
The system MUST generate a `manifest.json` containing the correct SHA-1 hash of the `userData.db` bytes.
The system MUST retain `schemaVersion` as `16`.
The system MUST set `deviceName` in the manifest to "JW Backup Merger".

### Requirement: Merge Algorithm - Core Entities
The system MUST deduplicate `Location` entities by natural key (`BookNumber`, `ChapterNumber`, `KeySymbol`, `MepsLanguage`, `Type`).
The system MUST deduplicate `Tag` entities by natural key (`Type`, `Name`).
The system MUST deduplicate `UserMark` entities by `UserMarkGuid`, where the higher `Version` wins.
The system MUST deduplicate `Note` entities by `Guid`, and ALWAYS require manual user decision for resolution (never auto-resolve).
The system MUST deduplicate `BlockRange` entities by comparing all columns after FK remapping, skipping true duplicates.
The system MUST flag `Bookmark` entities with a slot collision for manual user decision.
The system MUST deduplicate `TagMap` entities by skipping duplicate (`TagId`, `NoteId`) pairs after FK remapping.
The system MUST deduplicate `InputField` entities by natural key (`LocationId`, `TextTag`), where the newer version wins.
The system MUST set the `LastModified` timestamp to the current time (NOW) at export time.

### Requirement: Merge Algorithm - Playlists
The system MUST include a full merge for `PlaylistItem` and all related tables.
The system MUST deduplicate Playlists by `Label` and `StartTrimOffsetTicks` where no GUID exists.

### Requirement: Conflict Resolution
The system MUST allow the user to set a device priority order via a drag-and-drop UI BEFORE the merge starts.
The system MUST show a conflict review screen that displays ALL conflicts, requiring the user to resolve each one before export is enabled.
The system MUST display the entity type, field differences, source device name, and last modified date for each conflict.
The system MUST enforce that the user picks exactly one version per conflict (no inline merging/editing in Phase 1).

## Scenarios

#### Scenario: Happy path 2 files, no conflicts
- GIVEN two valid .jwlibrary files with non-overlapping data
- WHEN the user initiates the merge
- THEN the system merges the data silently
- AND the user can download the valid output file

#### Scenario: Happy path 3 files, device priority set
- GIVEN three valid .jwlibrary files with overlapping `InputField` and `UserMark` data
- AND the user sets device priority
- WHEN the user initiates the merge
- THEN the system resolves non-manual conflicts using device priority and version rules
- AND generates the output file

#### Scenario: Conflict path same Note Guid, different content
- GIVEN two files containing a `Note` with the same `Guid` but different content
- WHEN the merge processes the `Note`
- THEN the system flags it as a conflict
- AND displays the field differences and device names to the user
- AND the user resolves it by selecting one version before downloading

#### Scenario: Conflict path Bookmark slot collision
- GIVEN two files containing a `Bookmark` assigned to the same slot
- WHEN the merge processes the `Bookmark`
- THEN the system flags it as a conflict
- AND the user must manually select which bookmark keeps the slot

#### Scenario: Error path invalid file
- GIVEN the user drops a file that is not a valid .jwlibrary ZIP
- WHEN the system validates the file
- THEN the system shows a clear error message
- AND does not crash

#### Scenario: Error path schemaVersion not 16
- GIVEN the user drops a .jwlibrary file with a `schemaVersion` other than 16
- WHEN the system validates the `manifest.json`
- THEN the system warns the user
- AND blocks the merge process

#### Scenario: Edge single file passthrough
- GIVEN the user drops a single valid .jwlibrary file
- WHEN the user initiates the process
- THEN the system performs a passthrough export
- AND no merge logic is executed

#### Scenario: Edge duplicate file
- GIVEN the user drops two files with the same `deviceName` and identical `userData.db` hash
- WHEN the system validates the files
- THEN the system deduplicates the file silently
- AND warns the user that a duplicate was skipped