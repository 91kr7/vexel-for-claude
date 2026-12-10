---
module: wsl
component: DroppedPathRoute
type: REST endpoint
---

# DroppedPathRoute

**Purpose** → gives the paths that the distribution of a hosted WSL session sees for the Windows paths of a file drop. Registered only on a Windows backend.

## Contract

- `POST /api/sessions/:id/dropped-paths` → request `{ paths: string[] }`
  - `200` → `{ paths }`: each path in the same order, as `distributionPathOf(path, <distribution of the session>)` (WslPath) gives it; a path with no form stays as it is.
  - `400` → `{ error: "invalid_paths" }`: `paths` missing, not an array of strings, or more than 1000 items.
  - `404` → `{ error: "session_not_found" }`: no hosted session has that id.
  - `409` → `{ error: "not_wsl_session" }`: the session runs on Windows.

## Rules and invariants

- Read only: it runs no command and reads no file.

## Dependencies

- WslPath
- SessionRegistry (module sessions), through `distributionOf(sessionId)`

## Requirements served

- `plan-windows_native/REQ-76`
