---
module: remote
component: RemoteAccessSettingsRoute
type: REST endpoint
---

# RemoteAccessSettingsRoute

**Purpose** → lets the local client read and change the settings of remote access.

## Contract

- `GET /api/remote-access/settings` → `200`, the view:
  - `enabled`, `port` (number or `null`), `username`, `passwordSet`, `publicAddress`.
  - `missing` → the names of the values not saved yet: `port`, `username`, `password`, `publicAddress`.
  - the fields of the RemoteAccessControl status: `status`, with `address` or `reason`.
- `PUT /api/remote-access/settings` → one of two bodies:
  - `{ port, username, password, publicAddress }`, all texts → saves the four values. An empty password keeps the saved one.
  - `{ enabled }` → sets the access switch, on the saved values.
  - `200` → the view, once the listener follows the change. A listener that cannot start is a `200` with `status: "not_active"`.
  - `422` → `{ error: "invalid_values", reasons }`, the reasons of RemoteSettingsCheck. For a wrong value, or for the switch on with a saved value missing or invalid. Nothing changes.
  - `400` → `{ error: "invalid_body" }` for another body. A body over 16 KB gives `413` with the same error.
  - `500` → `{ error: "save_failed" }` when the file cannot be written. Nothing changes.

## Rules and invariants

- the switch can always be turned off.
- no answer and no log holds the password, its hash, a key or a part of the body.
- registered on the local listener only.

## Dependencies

- RemoteAccessStore, PasswordHash, RemoteSettingsCheck, RemoteAccessControl

## Requirements served

- `plan-remote_access/REQ-4`, `plan-remote_access/REQ-6`, `plan-remote_access/REQ-17`
