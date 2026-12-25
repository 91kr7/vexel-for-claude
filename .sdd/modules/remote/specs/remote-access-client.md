---
module: remote
component: RemoteAccessClient
type: frontend function
---

# RemoteAccessClient

**Purpose** → page calls of RemoteAccessSettingsRoute.

## Contract

- `loadRemoteAccess()` → `{ status: "loaded", settings }`, or `{ status: "failed" }`.
- `CERTIFICATE_URL` → the address of the certificate file.
- `saveRemoteAccess({ port, username, password, publicAddress, publicPort? })`, `switchRemoteAccess(enabled)` and `createRemoteCertificate()`
  - `200` → `{ status: "saved", settings }`
  - `422` → `{ status: "refused", reasons }`
  - else → `{ status: "failed" }`

## Rules and invariants

- `settings.publicPort` is a number, or `null` when empty.
- any network error, other status or malformed answer gives `failed`. The functions never reject.

## Dependencies

- RemoteAccessSettingsRoute

## Requirements served

- `plan-remote_access/REQ-4`, `plan-remote_access/REQ-6`, `plan-remote_access/REQ-20`, `plan-remote_access/REQ-25`, `plan-remote_access/REQ-46`
