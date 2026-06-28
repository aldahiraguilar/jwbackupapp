# Backup Ingestion Specification

## Purpose

Extract, validate, deduplicate, and read user-provided `.jwlibrary` backup files entirely in the browser.

## Requirements

### Requirement: Browser-Only Backup Processing

The system MUST process all backup files entirely in browser memory. The system MUST NOT send backup data over the network and MUST NOT use analytics, telemetry, or external fonts.

#### Scenario: Privacy-preserving ingestion

- GIVEN the user provides one or more `.jwlibrary` files
- WHEN the system ingests the files
- THEN all extraction and validation MUST occur locally in the browser
- AND no network request MUST be made for processing, telemetry, analytics, or fonts

### Requirement: Backup File Validation

The system MUST accept valid `.jwlibrary` ZIP archives and reject invalid files without crashing. The system MUST validate `manifest.json` and MUST block merge processing when `schemaVersion` is not `16`.

#### Scenario: Invalid file rejected

- GIVEN the user drops a file that is not a valid `.jwlibrary` ZIP
- WHEN the system validates the file
- THEN the system MUST show a clear error message
- AND the system MUST remain usable

#### Scenario: Unsupported schema blocked

- GIVEN the user drops a `.jwlibrary` file with `schemaVersion` other than `16`
- WHEN the system validates `manifest.json`
- THEN the system MUST warn the user
- AND the merge process MUST be blocked

### Requirement: Duplicate Backup Detection

The system MUST detect duplicate backups using matching `deviceName` and identical `userData.db` hash, skip duplicates, and notify the user.

#### Scenario: Duplicate file skipped

- GIVEN the user drops two files with the same `deviceName` and identical `userData.db` hash
- WHEN the system validates the files
- THEN one duplicate file MUST be skipped
- AND the user MUST be warned that a duplicate was skipped

### Requirement: Single Backup Passthrough

The system MUST support a single valid backup by producing a passthrough export without executing merge logic.

#### Scenario: Single file passthrough

- GIVEN the user drops one valid `.jwlibrary` file
- WHEN the user initiates processing
- THEN the system MUST prepare a valid passthrough export
- AND merge logic MUST NOT be executed
