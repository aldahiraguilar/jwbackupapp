# Export Generator Specification

## Purpose

Create a downloadable JW Library backup archive from merged or passthrough backup data.

## Requirements

### Requirement: Valid JW Library Archive Export

The system MUST export a valid `.jwlibrary` ZIP file containing the resulting `userData.db` and `manifest.json`.

#### Scenario: User downloads merged backup

- GIVEN all merge processing and required conflict resolution are complete
- WHEN the user requests the output file
- THEN the system MUST generate a `.jwlibrary` ZIP archive
- AND the archive MUST contain the resulting database and manifest

### Requirement: Manifest Integrity

The system MUST generate `manifest.json` with the correct SHA-1 hash of the exported `userData.db` bytes. The system MUST retain `schemaVersion` as `16` and MUST set `deviceName` to `JW Backup Merger`.

#### Scenario: Manifest matches database bytes

- GIVEN the export database bytes are finalized
- WHEN the system writes `manifest.json`
- THEN the manifest hash MUST equal the SHA-1 of `userData.db`
- AND `schemaVersion` MUST be `16`
- AND `deviceName` MUST be `JW Backup Merger`

### Requirement: Restore-Compatible Output

The system MUST produce output intended to pass JW Library restore validation for supported schema version `16` backups.

#### Scenario: Export is restore-ready

- GIVEN the user downloads the generated `.jwlibrary` file
- WHEN the file is validated by JW Library restore rules for schema version `16`
- THEN the ZIP structure, database, and manifest hash MUST be valid
