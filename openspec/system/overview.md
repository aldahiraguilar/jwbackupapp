# System Overview — jwbackupapp

> Last updated: 2026-06-27 | Status: greenfield (pre-scaffold)

## Purpose

JW Backup App is a 100% client-side Angular 20+ SPA. It runs entirely in the
browser — no backend, no server, no API calls to a custom service.

## Architectural Constraints

| Constraint | Value |
|---|---|
| Rendering | Client-side only (SPA) |
| Backend | None |
| Data persistence | Browser storage (IndexedDB / localStorage / File System Access API — TBD) |
| Authentication | None (local tool) |
| Deployment target | Static hosting (GitHub Pages / Netlify / local) |

## Technology Decisions (initial)

| Area | Decision | Status |
|---|---|---|
| Framework | Angular 20+ | Fixed |
| Language | TypeScript | Fixed |
| Components | Standalone only | Fixed |
| Reactivity | Signals-first | Fixed |
| State management | TBD (signals → NgRx Signal Store if warranted) | Open |
| Styling | TBD | Open |
| E2E testing | TBD | Open |

## Key Unknowns (resolve in explore phase)

- What exactly does "JW backup" mean? Which data, which format?
- What is the primary user workflow? (export, import, verify, schedule?)
- What browser APIs are needed? (File System Access, IndexedDB, crypto?)
- Offline-first requirement?
- Single-user vs. multi-profile?

## References

- [openspec/config.yaml](../config.yaml) — project configuration and testing capabilities
- [openspec/decisions/](../decisions/) — architecture decision records
- [openspec/changes/](../changes/) — SDD change history
