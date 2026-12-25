---
module: remote
component: useAccessKind
type: frontend hook
---

# useAccessKind

**Purpose** → gives the page its access kind, and brings a remote page to the login page when its login is over.

## Contract

- `useAccessKind(listStatus)` → `"local"`, `"remote"`, or `null` while not known. `listStatus` is the load status of the live session list.
  - it reads AccessKindRoute at mount. With no valid answer it asks again every 2 seconds, until the kind is known.
  - kind `remote` and `listStatus` `error` → it asks at once, then every 2 seconds, until the list has its connection again.
  - `401` at any read → the login page `/login` opens in place of the page.
  - no answer, or another one → the page stays and the kind does not change.
- `logOut()` → ends the login on the backend. `true` when the login is over, and the login page then opens in place of the page. `false` when the backend did not answer or refused.

## Rules and invariants

- kind `local` → no further request.
- a request with no answer within 5 seconds ends as "no answer".
- requests never overlap. An unmount stops them.

## Dependencies

- AccessKindRoute, LoginRoute (`POST /api/logout`), LiveSessionStore (`LoadStatus`, module sessions)

## Requirements served

- `plan-remote_access/REQ-13`, `plan-remote_access/REQ-31`, `plan-remote_access/REQ-32`
- `plan-android_install/REQ-16`
