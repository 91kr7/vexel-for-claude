---
module: history
component: PastSessionListRoute
type: REST endpoint
---

# PastSessionListRoute

**Purpose** → gives the page the past sessions it can resume, grouped by project folder.

## Contract

- `GET /api/past-sessions` → `200`. Body: array of groups.
  - group → `{ folder, available, sessions, environment?, stopped? }`.
  - `available` → `true` when `folder` exists on disk and is a folder, checked at each request. Else `false`: a missing path, a file, or a path that cannot be read.
  - session → `{ id, label, lastActivity, runningElsewhere, favorite? }`.
    - `id` → the Claude Code session id (SessionHistory).
    - `label` → the name of `id` in SessionNameStore when it has one. Else the first user message, cut with the label rule of SessionStateTracker (one space per whitespace run, trimmed, first 80 characters).
    - `lastActivity` → the last change of the session file, ISO-8601 UTC string.
    - `favorite` → `true` when SessionFavoriteStore has the mark of `id`. Otherwise the field is absent. A session dismissed or ended in the list keeps it.
    - `runningElsewhere` → `true` when ExternalSessionCheck lists the id. The hosted pids it gets are those of the registry sessions whose process has not ended.
- `registerPastSessionListRoute(app, { history, externalCheck, registry, tracker, names?, favorites?, environment?, wsl? })` → on a Windows backend `environment` is `"Windows"` and `wsl` is `{ distributions(), isFolder(d, path) }` (a fresh WslDistributionList, WslDistributionAccess `isFolder`).
- with `environment` → every group of a local session has `environment: "Windows"`. Without it (Linux, macOS) no group has `environment` and no `stopped` group exists: the answer is as before.
- with `wsl`, no query:
  - the local sessions, plus `listDistribution(d)` (SessionHistory) of each running distribution, each group with `environment: <d>`. A distribution whose list fails gives no group.
  - `available` of a distribution group → `wsl.isFolder(<d>, folder)`.
  - each stopped distribution → one empty group `{ folder: "", available: false, sessions: [], environment: <d>, stopped: true }`, after the other groups, in the order of the list. Its history is not read: the read would start it.
- `?environment=<d>` with `wsl` → the groups of distribution `<d>` only, read with `listDistribution`: it starts a stopped distribution (the user opened its group). `?environment=Windows` → the local groups only. A name that is not valid, or any `environment` without `wsl` → `400` `{ error: "invalid_environment" }`.

## Rules and invariants

- Sessions without a folder or without a first user message are left out.
- Sessions that the client hosts and that have not ended are left out (SessionStateTracker `liveClaudeSessionIds()`).
- Inside a group, the most recent session comes first. Groups come in the order of their most recent session, the `stopped` groups last.
- One group per environment and folder: the same path in two environments is two groups. No empty group, except a `stopped` one.

## Dependencies

- SessionHistory, ExternalSessionCheck
- WslDistributionList, WslDistributionAccess, WslPath (module wsl)
- SessionRegistry, SessionStateTracker, SessionNameStore, SessionFavoriteStore (module sessions). The name store and the favorite store are optional: without them, no names and no favorites.

## Requirements served

- `plan-claude_sessions_client/REQ-25`, `plan-claude_sessions_client/REQ-26`, `plan-claude_sessions_client/REQ-27`
- `plan-favorite_session/REQ-4`, `plan-favorite_session/REQ-5`, `plan-favorite_session/REQ-10`
- `plan-session_list_improvements/REQ-29`, `plan-session_list_improvements/REQ-30`
- `plan-recent_projects/REQ-10`
- `plan-windows_native/REQ-71`, `plan-windows_native/REQ-74`, `plan-windows_native/REQ-77`
