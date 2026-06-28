# Step Navigation Specification

## Purpose

Provide visible, accessible progress context for the five-step backup workflow: Upload, Priority, Merge, Review, Export.

## Requirements

### Requirement: Five-Step Progress Indicator

The system MUST display the ordered workflow steps and clearly identify the current, completed, and unavailable steps.

#### Scenario: Current step is visible

- GIVEN the user is on any workflow step
- WHEN the page renders
- THEN the matching step MUST be visually marked as current
- AND completed prior steps MUST be distinguishable from future steps

#### Scenario: Small viewport preserves labels

- GIVEN the viewport is narrow
- WHEN the progress indicator renders
- THEN all step names MUST remain available visually or through accessible names

### Requirement: Navigation Context

The system SHOULD keep the workflow visually linear and MUST NOT imply users can skip required processing steps.

#### Scenario: Required step is not complete

- GIVEN a required earlier step is incomplete
- WHEN the user views later workflow steps
- THEN those steps MUST appear unavailable or pending

#### Scenario: User returns to a prior step

- GIVEN a completed step exists
- WHEN the user returns to it through supported controls
- THEN the indicator MUST update current progress without changing backup data

### Requirement: Step Accessibility

The system MUST expose progress semantics, readable labels, and predictable focus after step changes.

#### Scenario: Screen reader announces progress

- GIVEN assistive technology is active
- WHEN the current step changes
- THEN the user MUST receive meaningful current-step context

#### Scenario: Keyboard user changes steps

- GIVEN the user navigates by keyboard
- WHEN a step transition completes
- THEN focus SHOULD move to the new step heading or first meaningful control
