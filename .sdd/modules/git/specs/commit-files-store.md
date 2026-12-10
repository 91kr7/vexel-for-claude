---
module: git
component: useCommitFiles
type: frontend hook
---

# useCommitFiles

**Purpose** → asks the server for the files of one commit.

## Contract

- `useCommitFiles(root, hash, environment?) → state`
  - `environment` → optional, the environment of the open session. When set, each request also carries `&environment=<environment>`; else the request is as before.
  - `{ status: "loading" }` → no answer yet for `hash`.
  - `{ status: "loaded", files }` → `files` are the `CommitFile` entries of HistoryRoute.
  - `{ status: "error", message }` →
    - the route answers with an error → its `message`, else "Could not read the files of the commit.";
    - the request fails or the answer has another shape → "Could not read the files of the commit."
- one request to `GET /api/git/commit-files` with `path=<root>` and `hash` each time `root`, `hash` or `environment` changes; the answer for a previous commit is dropped.

## Dependencies

- HistoryRoute

## Requirements served

- `plan-git_explorer/REQ-18`
- `plan-windows_native/REQ-79`
