---
module: remote
component: RemoteAccessSettingsRoute
type: REST endpoint
---

# RemoteAccessSettingsRoute

**Purpose** → lets the local client read and change the settings of remote access, and get or replace its certificate.

## Contract

- `GET /api/remote-access/settings` → `200`, the view:
  - `enabled`, `port` (number or `null`), `username`, `passwordSet`, `publicAddress`, `publicPort` (number, or `null` when empty).
  - `missing` → the names of the values not saved yet: `port`, `username`, `password`, `publicAddress`. Never `publicPort`.
  - the fields of the RemoteAccessControl status: `status`, with `address` or `reason`.
  - `certificateNotice` → `"ending"`, `"expired"` or `"unreadable"`, as in CertificateAuthority. Absent when there is nothing to say.
- `PUT /api/remote-access/settings` → one of two bodies:
  - `{ port, username, password, publicAddress, publicPort? }`, all texts → saves the values. An empty password keeps the saved one. An empty `publicPort` clears the saved one, and a body without it keeps the saved one.
    - a new username or any typed password → once the values are saved, every remote login ends.
    - the same username with an empty password → ends no login.
  - `{ enabled }` → sets the access switch, on the saved values.
    - `false` → disconnects every remote client and closes the port first, then saves the switch.
  - `200` → the view, once the listener follows the change. A listener that cannot start is a `200` with `status: "not_active"`.
  - `422` → `{ error: "invalid_values", reasons }`, the reasons of RemoteSettingsCheck. For a wrong value, or for the switch on with a saved value missing or invalid. Nothing changes.
  - `400` → `{ error: "invalid_body" }` for another body. A body over 16 KB gives `413` with the same error.
  - `500` → `{ error: "save_failed" }` when the file cannot be written. Nothing changes, with one exception.
    - `{ enabled: false }` → remote access is closed all the same, and stays closed until the next `{ enabled: true }` or a restart of Vexel. The view then has `enabled: true`, `status: "not_active"` and the reason of RemoteAccessControl, so the user can try again.
- `GET /api/remote-access/certificate` → `200`, the certificate of the authority in DER form, as a download named `vexel-for-claude.cer`. It is never cached.
  - no authority yet → creates it, also with the switch off.
  - `409` → `{ error: "certificate_unusable" }` when the authority is expired or unreadable.
  - `500` → `{ error: "certificate_failed" }` when it cannot be created.
- `POST /api/remote-access/certificate`, no body → creates a new authority, only while the view has a `certificateNotice`. Else it changes nothing.
  - `200` → the view, once the listener uses the new certificate.
  - `500` → `{ error: "certificate_failed" }` when it cannot be created.

## Rules and invariants

- the switch can always be turned off.
- no answer and no log holds the password, its hash, a key or a part of the body.
- registered on the local listener only.

## Dependencies

- RemoteAccessStore, PasswordHash, RemoteSettingsCheck, RemoteAccessControl

## Requirements served

- `plan-remote_access/REQ-4`, `plan-remote_access/REQ-6`, `plan-remote_access/REQ-17`, `plan-remote_access/REQ-20`, `plan-remote_access/REQ-21`, `plan-remote_access/REQ-25`, `plan-remote_access/REQ-38`, `plan-remote_access/REQ-39`, `plan-remote_access/REQ-46`, `plan-remote_access/REQ-48`
