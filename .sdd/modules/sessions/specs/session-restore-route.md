---
module: sessions
component: SessionRestoreRoute
type: REST endpoint
---

# SessionRestoreRoute

**Purpose** → reads and sets the restore choices.

## Contract

- `registerSessionRestoreRoute(app, { restore, wsl })` → `wsl` is `true` on a Windows backend.
- `GET /api/session-restore` → `200`, `{ enabled, startDistributions }` on Windows; `{ enabled }` elsewhere.
- `PUT /api/session-restore`, body with `enabled`, `startDistributions` or both, booleans → `200`, the same body as `GET`, once saved.
  - no choice, a non-boolean one, or `startDistributions` off Windows → `400`, `{ error: "invalid_choice" }`, nothing changes.

## Dependencies

- SessionRestore, LocalAccessGuard

## Requirements served

- none of a plan: direct request of the human, 2026-12-10
