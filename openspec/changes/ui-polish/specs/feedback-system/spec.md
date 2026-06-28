# Feedback System Specification

## Purpose

Provide concise feedback through toasts, persistent messages, and loading states so users understand action results without losing critical information.

## Requirements

### Requirement: Toast Feedback

The system MUST show concise transient feedback for successful, failed, warning, or informational non-blocking actions.

#### Scenario: Action succeeds

- GIVEN the user completes a non-blocking action
- WHEN the action succeeds
- THEN a success toast SHOULD confirm the result in one short sentence

#### Scenario: Toast is insufficient

- GIVEN feedback is critical, blocking, or complex
- WHEN the system reports it
- THEN the message MUST NOT rely only on a toast

### Requirement: Persistent Messages

The system MUST use persistent page or section messages for critical errors, warnings, or status users may need to review.

#### Scenario: Blocking error occurs

- GIVEN an action cannot continue
- WHEN the error is shown
- THEN a persistent message MUST explain the problem and expected next action

#### Scenario: Message can be dismissed

- GIVEN a message is informational and safe to ignore
- WHEN the user dismisses it
- THEN focus MUST remain predictable and the workflow state MUST remain unchanged

### Requirement: Loading States

The system MUST show loading states for actions that are not immediate and MUST prevent duplicate submissions while the action is pending.

#### Scenario: Export begins

- GIVEN the user starts export
- WHEN export is pending
- THEN the export action MUST communicate loading and prevent duplicate activation

#### Scenario: Pending action fails

- GIVEN an action is loading
- WHEN it fails
- THEN loading MUST end and error feedback MUST be shown accessibly
