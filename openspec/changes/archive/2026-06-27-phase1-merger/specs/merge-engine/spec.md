# Merge Engine Specification

## Purpose

Merge validated JW Library SQLite backup data with deterministic deduplication, foreign-key remapping, and playlist support.

## Requirements

### Requirement: Core Entity Deduplication

The system MUST merge supported core entities using deterministic keys and conflict rules. `Location` MUST deduplicate by `BookNumber`, `ChapterNumber`, `KeySymbol`, `MepsLanguage`, and `Type`. `Tag` MUST deduplicate by `Type` and `Name`. `UserMark` MUST deduplicate by `UserMarkGuid`, with higher `Version` winning. `BlockRange` MUST skip true duplicates after FK remapping. `TagMap` MUST skip duplicate `TagId` and `NoteId` pairs after FK remapping. `InputField` MUST deduplicate by `LocationId` and `TextTag`, with newer version winning. `LastModified` MUST be set to the current time at export.

#### Scenario: Non-overlapping backups merge cleanly

- GIVEN two valid `.jwlibrary` files with non-overlapping data
- WHEN the user initiates the merge
- THEN the system MUST include data from both backups
- AND no conflict review MUST be required

#### Scenario: Priority and version rules resolve automatic cases

- GIVEN three valid `.jwlibrary` files with overlapping `InputField` and `UserMark` data
- AND the user has set device priority
- WHEN the merge processes supported automatic-resolution entities
- THEN the system MUST apply version, timestamp, and priority rules
- AND the output data MUST contain one canonical result per duplicate entity

### Requirement: Note Conflict Detection

The system MUST deduplicate `Note` entities by `Guid` and MUST require manual user decision for differing content. The system MUST NOT silently auto-resolve note content conflicts.

#### Scenario: Same Note Guid with different content

- GIVEN two files contain a `Note` with the same `Guid` but different content
- WHEN the merge processes the `Note`
- THEN the system MUST flag it as a manual conflict
- AND the system MUST wait for the user's selected version before export

### Requirement: Bookmark Collision Detection

The system MUST flag `Bookmark` slot collisions for manual user decision.

#### Scenario: Bookmark slot collision

- GIVEN two files contain a `Bookmark` assigned to the same slot
- WHEN the merge processes bookmarks
- THEN the system MUST flag the collision as a manual conflict
- AND the user MUST select which bookmark keeps the slot

### Requirement: Playlist Merge Support

The system MUST merge `PlaylistItem` and related playlist tables, including `PlaylistItemAccuracy`, `PlaylistItemIndependentMediaMap`, `PlaylistItemLocationMap`, `PlaylistItemMarker`, `PlaylistItemMarkerBibleVerseMap`, and `PlaylistItemMarkerParagraphMap`. Where no GUID exists, playlists MUST deduplicate by `Label` and `StartTrimOffsetTicks`.

#### Scenario: Playlist-related data retained

- GIVEN valid backups contain playlist items and related playlist records
- WHEN the merge completes
- THEN the merged database MUST retain playlist data
- AND related playlist records MUST reference the correct merged playlist items
