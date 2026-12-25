---
module: remote
component: RemoteAccessClient
type: frontend function
---

# RemoteAccessClient

**Purpose** → page calls of RemoteAccessSettingsRoute.

## Contract

- `loadRemoteAccess()` → `{ status: "loaded", settings }`, or `{ status: "failed" }`.
- `saveRemoteAccess({ port, username, password, publicAddress })` and `switchRemoteAccess(enabled)`
  - `200` → `{ status: "saved", settings }`
  - `422` → `{ status: "refused", reasons }`
  - else → `{ status: "failed" }`

## Rules and invariants

- any network error, other status or malformed answer gives `failed`. The functions never reject.

## Dependencies

- RemoteAccessSettingsRoute

## Requirements served

- `plan-remote_access/REQ-4`, `plan-remote_access/REQ-6`
