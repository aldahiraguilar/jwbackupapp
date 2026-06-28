## Exploration: UI polish improvements for JW Backup App

### Current State
The app already has a clean, minimalist step flow: upload → priority → merge → conflicts → export. Styling is consistent enough to feel coherent, with shared tokens for colors, radius, shadows, and transitions. The upload screen has decent drag-and-drop affordance, conflict cards are readable, and the export screen clearly communicates success and privacy.

What’s lacking is polish, not structure: visual hierarchy is flat in places, spacing varies by screen, and several interactions feel functional rather than guided. Feedback is mostly text-based; loading/progress states are present but sparse, and accessibility is uneven (for example, some controls lack richer ARIA/live-region treatment, keyboard-first reordering support, and focus management across step transitions).

### Affected Areas
- `src/app/app.html` — shell structure and step container.
- `src/app/app.css` — global layout, header treatment, and page framing.
- `src/styles.css` — design tokens, typography, focus states, motion defaults.
- `src/app/features/upload/upload.component.html` — upload flow, empty/error/loading states.
- `src/app/features/upload/upload.component.css` — drop-zone styling, device list, responsive behavior.
- `src/app/features/upload/upload.component.ts` — file parsing feedback, warnings, navigation.
- `src/app/features/priority/priority.component.html` — reorder UX and step actions.
- `src/app/features/priority/priority.component.css` — list/card hierarchy and responsive layout.
- `src/app/features/priority/priority.component.ts` — reordering behavior and navigation.
- `src/app/features/merge/merge.component.html` — merge progress and error states.
- `src/app/features/merge/merge.component.css` — progress UI, loading treatment, responsive spacing.
- `src/app/features/merge/merge.component.ts` — merge startup and state transitions.
- `src/app/features/conflicts/conflicts.component.html` — conflict review flow and completion gating.
- `src/app/features/conflicts/conflicts.component.css` — review layout, buttons, empty state.
- `src/app/features/conflicts/conflicts.component.ts` — conflict resolution and route flow.
- `src/app/features/conflicts/conflict-card/conflict-card.component.html` — per-conflict comparison UI.
- `src/app/features/conflicts/conflict-card/conflict-card.component.css` — selection state, comparison layout, mobile stacking.
- `src/app/features/conflicts/conflict-card/conflict-card.component.ts` — labels, preview text, selection semantics.
- `src/app/features/export/export.component.html` — final summary, download feedback, privacy note.
- `src/app/features/export/export.component.css` — result cards, CTA hierarchy, responsive layout.
- `src/app/features/export/export.component.ts` — download state and reset flow.
- `src/app/core/state/app-state.service.ts` — warnings, progress, and phase state that drive UX feedback.
- `src/app/core/guards/*.ts` — route gating that affects step transitions.

### Approaches
1. **Token-level visual polish** — refine the existing design system without changing the flow model.
   - Pros: low risk; preserves current app logic; fast wins in spacing, typography, surface depth, and consistency; easiest to keep accessible.
   - Cons: won’t fully fix weak step-to-step guidance or missing interaction feedback.
   - Effort: Low/Medium

2. **Flow-first UX refresh** — improve each step’s feedback model and interaction state, then align the visuals to support it.
   - Pros: better onboarding and confidence during upload/merge/review/export; stronger loading/error/empty states; clearer keyboard and focus behavior; more polished overall experience.
   - Cons: touches more components and state pathways; slightly higher testing burden; more design decisions up front.
   - Effort: Medium/High

### Recommendation
Use the **flow-first UX refresh**, but keep the visual system incremental. The app already has a decent token base; the bigger gap is guided interaction. Tighten step transitions, add richer loading/progress feedback, improve conflict-review clarity, and then normalize spacing/typography across screens so the polish serves the workflow.

### Risks
- Over-polishing visuals without fixing state feedback would leave the app looking better but still feeling abrupt.
- Adding motion or richer feedback without accessibility checks could worsen keyboard/screen-reader usability.
- Reordering and conflict selection interactions may need extra test coverage to avoid regressions in the core merge flow.

### Ready for Proposal
Yes — propose a focused UI polish change centered on step feedback, accessibility, and visual consistency.
