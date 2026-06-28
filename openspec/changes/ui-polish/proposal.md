# Proposal: UI Polish

## Intent

Modernize the JW Backup App interface so the backup merge workflow feels clear, trustworthy, and guided from upload through export. Improve visual hierarchy, feedback, accessibility, and step-to-step continuity without changing merge behavior.

## Scope

### In Scope
- Add a 5-step visual progress indicator: Upload, Priority, Merge, Review, Export.
- Replace the current look with a modern color palette, consistent spacing, page headers, typography, and card treatments.
- Add concise toast feedback, persistent page messages where needed, button loading states, focus management, and smooth step transitions.
- Improve conflict review card scanability while preserving single-version selection behavior.

### Out of Scope
- Dark mode.
- Changes to backup parsing, merge rules, conflict semantics, or export format.
- Introducing Pattern Web as a runtime dependency.

## Capabilities

### New Capabilities
- `step-navigation`: Visual progress and accessible navigation context for the five-step workflow.
- `visual-design-system`: App-level color, spacing, typography, card, and transition standards.
- `feedback-system`: Toasts, persistent messages, and loading states for user actions and process results.
- `conflict-review`: Polished conflict review presentation and focus behavior without changing conflict rules.

### Modified Capabilities
- None.

## Approach

Incrementally update Angular components and CSS using the existing token system. Apply Pattern-inspired principles: one primary task flow, clear page headers, semantic card grouping, concise transient feedback, persistent important messages, verb-led action buttons with loading states, consistent spacing scale, keyboard support, and focus restoration between steps.

## Affected Areas

| Area | Impact | Description |
|------|--------|-------------|
| `src/app` | Modified | Feature components receive layout, feedback, loading, focus, and transition updates. |
| `src/styles.css` | Modified | Global palette, tokens, typography, spacing, card, button, toast, and transition styles. |
| `openspec/changes/ui-polish` | New | Proposal and follow-up SDD artifacts for UI polish capabilities. |

## Risks

| Risk | Likelihood | Mitigation |
|------|------------|------------|
| Visual changes obscure workflow state | Med | Keep step labels explicit and test keyboard/screen reader flow. |
| Toasts hide important errors | Med | Use persistent messages for blocking or critical information. |
| CSS regressions across responsive layouts | Med | Update component tests and verify narrow/wide viewport behavior. |

## Rollback Plan

Revert the UI-polish change set: remove new stepper, feedback, loading, focus, and style updates while keeping existing merge, conflict, and export code unchanged.

## Dependencies

- Existing Angular standalone components and CSS token structure.
- Existing specs for backup ingestion, conflict resolution, merge engine, and export generator remain authoritative for behavior.

## Success Criteria

- [ ] Users can identify current workflow progress across all five steps.
- [ ] Actions provide visible loading and success/error feedback.
- [ ] Conflict cards are easier to scan and remain behaviorally unchanged.
- [ ] Keyboard focus moves predictably after step changes and important feedback.
- [ ] No dark mode or merge/export behavior changes are introduced.
