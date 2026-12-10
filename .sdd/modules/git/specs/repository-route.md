---
module: git
component: RepositoryRoute
type: REST endpoint
---

# RepositoryRoute

**Purpose** → gives the page the covered repositories of a folder.

## Contract

- `GET /api/git/repository?path=<absolute path>` → the detection of the folder `path`, normalized (no trailing slash, no `.` or `..`).
  - `200` → body `{ status: "repositories", repositories: [{ root, name, path, branch | error }] }` or `{ status: "none" }`, as detectRepositories gives them. `none` also when git is not installed.
  - `400` → `path` is missing or not absolute. Body: `{ error: "invalid_path" }`.
- every request takes an optional `environment` → on a Windows backend, the environment of the folder, by GitEnvironment `gitTargetOf`:
  - missing or `Windows` → as before: `path` is a folder of the server's machine.
  - a distribution → `path` is a Linux path of it (normalized), and git runs inside it. A `path` that is not an absolute Linux path → `400` `{ error: "invalid_path" }`.
  - another value (not a valid distribution name) → `400` `{ error: "invalid_environment" }`.
  - on Linux and macOS `environment` is ignored.

## Rules and invariants

- Read only: the route changes nothing in the folder or in the repositories.
- Each request runs detection again. No cache.
- A git error never fails the request: it becomes the `error` of its entry, or `none` when git is missing.
- LocalAccessGuard covers it, as every route.

## Dependencies

- detectRepositories, GitRunner, GitEnvironment

## Requirements served

- `plan-git_explorer/REQ-4`, `plan-git_explorer/REQ-6`
- `plan-windows_native/REQ-79`
- `plan-multi_repo_workspace/REQ-5`, `plan-multi_repo_workspace/REQ-6`, `plan-multi_repo_workspace/REQ-9`, `plan-multi_repo_workspace/REQ-10`
