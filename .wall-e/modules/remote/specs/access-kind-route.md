---
module: remote
component: AccessKindRoute
type: REST endpoint
---

# AccessKindRoute

**Purpose** → tells the page whether it is a local or a remote client.

## Contract

- `registerAccessKindRoute(app, kind)` → `GET /api/access-kind` answers `200`, `{ kind }`, with the fixed value of the listener: `local` or `remote`.

## Rules and invariants

- nothing in the request changes the value.
- on the remote listener it needs a login, as every route: `401` without one.
- the value only shows or hides controls. It protects nothing.

## Requirements served

- `plan-remote_access/REQ-13`, `plan-remote_access/REQ-14`
