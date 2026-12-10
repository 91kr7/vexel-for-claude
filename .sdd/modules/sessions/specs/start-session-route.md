---
module: sessions
component: StartSessionRoute
type: REST endpoint
---

# StartSessionRoute

**Purpose** → starts a new session in a project folder, with an optional name.

## Contract

- `registerStartSessionRoute(app, { registry, tracker, names, wsl? })` → registers the route. `wsl` (WslDistributionAccess `isFolder`) is set on a Windows backend.
- `POST /api/sessions` → starts a session.
  - request: `{ path, name? }` → absolute path of the project folder, and the session name.
  - `201` → session started. Body: `{ id }`.
  - `400` → `path` missing, not a string or not absolute (WindowsFolderForm `isAbsoluteFolder`: on Windows, a drive-letter path only). Body: `{ error: "invalid_path" }`.
  - with `wsl` set, `environment` in the request:
    - absent or `"Windows"` and `path` a `\\wsl.localhost\<d>\...` or `\\wsl$\<d>\...` path → the session starts in distribution `<d>`, in its Linux path (WslPath `wslLocationOf`).
    - a distribution name → `path` must be an absolute Linux path (else `invalid_path`); the session starts in that distribution, in the Linux folder form of `path`.
    - not a string or not a valid distribution name → `400`, `{ error: "invalid_environment" }`.
    - in a distribution, the folder check is `wsl.isFolder(<d>, <folder>)` and the start is `registry.start(<folder>, undefined, <d>)`. The check starts a stopped distribution: the user picked it.
  - without `wsl` (Linux, macOS) → `environment` is ignored.
  - the session starts in the normalized folder; on Windows, in its WindowsFolderForm. A bare drive letter (`c:`) is the drive root (`C:\`), never the server's current folder on that drive.
  - `400` → `name` present and not a string. Body: `{ error: "invalid_name" }`.
  - `400` → `name` longer than 200 characters after trim. Body: `{ error: "name_too_long" }`.
  - `404` → the path does not exist or is not a folder. Body: `{ error: "folder_not_found" }`.
- a `name` that is not empty after trim → before the `201`, SessionNameStore holds the trimmed name for the key of the new session. The key follows RenameSessionRoute: the Claude Code session id, else the session id.
- `name` missing, empty or spaces only → no name is set. The session keeps its default label.

## Rules and invariants

- On `400` and `404` no session starts and no name is set.
- The checks run in this order: `path` and `environment`, `name`, then the folder.
- The length counts characters (Unicode code points), as SessionNameStore.

## Dependencies

- SessionRegistry, SessionStateTracker, SessionNameStore
- WslPath, WslDistributionAccess (module wsl)

## Requirements served

- `plan-claude_sessions_client/REQ-1`
- `plan-windows_native/REQ-3`, `plan-windows_native/REQ-8`, `plan-windows_native/REQ-9`, `plan-windows_native/REQ-68`, `plan-windows_native/REQ-69`, `plan-windows_native/REQ-75`
- `plan-recent_projects/REQ-16`, `plan-recent_projects/REQ-18`, `plan-recent_projects/REQ-19`, `plan-recent_projects/REQ-22`
