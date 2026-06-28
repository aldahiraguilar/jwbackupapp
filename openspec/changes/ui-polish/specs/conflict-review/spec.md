# Conflict Review Specification

## Purpose

Polish conflict review presentation and focus behavior while preserving existing conflict detection, selection, merge, and export semantics.

## Requirements

### Requirement: Conflict Card Scanability

The system MUST present each conflict as a readable card with clear title, metadata, available versions, and current selection state.

#### Scenario: Conflict list renders

- GIVEN merge results include conflicts
- WHEN the review step renders
- THEN each conflict MUST be visually separated and scannable
- AND each available version MUST remain identifiable

#### Scenario: Long conflict content exists

- GIVEN a conflict contains long text or many fields
- WHEN it is displayed
- THEN the card MUST preserve readable wrapping and not obscure selection controls

### Requirement: Behavioral Preservation

The system MUST NOT change the single-version selection behavior or conflict resolution rules.

#### Scenario: User selects a version

- GIVEN a conflict has multiple versions
- WHEN the user selects one version
- THEN only that version MUST be selected for the conflict

#### Scenario: Visual polish is applied

- GIVEN existing conflict data is unchanged
- WHEN cards are restyled
- THEN merge output MUST remain equivalent to the existing selected versions

### Requirement: Review Accessibility and Focus

The system MUST support keyboard review, visible focus, and accessible conflict labels.

#### Scenario: Keyboard user reviews cards

- GIVEN the user navigates conflicts by keyboard
- WHEN focus moves through selection controls
- THEN the focused control MUST be visible and describe its conflict context

#### Scenario: Review step opens with conflicts

- GIVEN unresolved conflicts exist
- WHEN the review step becomes active
- THEN focus SHOULD move to the review heading or first unresolved conflict summary
