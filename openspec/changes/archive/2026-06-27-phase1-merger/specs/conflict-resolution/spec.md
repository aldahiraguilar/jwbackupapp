# Conflict Resolution Specification

## Purpose

Let users define device priority and manually resolve every merge conflict before export.

## Requirements

### Requirement: Device Priority Ordering

The system MUST allow the user to set device priority order via drag-and-drop before the merge starts. The system MUST show the resulting priority number for each device. Device priority MUST be the final tie-breaker for equal-timestamp conflicts.

#### Scenario: User sets device priority

- GIVEN multiple valid backups have been ingested
- WHEN the user reorders device cards before starting the merge
- THEN the system MUST persist the selected priority order for that merge session
- AND each device MUST display its priority number

### Requirement: Manual Review for All Conflicts

The system MUST present all detected conflicts in a conflict review screen and MUST require resolution of each conflict before export is enabled.

#### Scenario: Conflicts block export until resolved

- GIVEN the merge detects one or more conflicts
- WHEN the conflict review screen is shown
- THEN export MUST remain disabled until every conflict is resolved
- AND the user MUST select exactly one version for each conflict

### Requirement: Conflict Detail Display

The system MUST display entity type, field differences, source device name, and last modified date for each conflict.

#### Scenario: Conflict context is visible

- GIVEN a conflict exists for an entity
- WHEN the user reviews the conflict
- THEN the system MUST show the entity type and differing fields
- AND the system MUST show source device name and last modified date for each version

### Requirement: Phase 1 Conflict Choice Constraint

The system MUST enforce single-version selection per conflict. The system MUST NOT allow inline merging or editing of conflicting records in Phase 1.

#### Scenario: User selects one winning version

- GIVEN a conflict offers multiple versions
- WHEN the user resolves the conflict
- THEN the user MUST choose exactly one version
- AND the system MUST NOT provide inline edit or field-level merge controls
