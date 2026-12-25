---
module: remote
component: RemoteAccessControl
type: backend service
---

# RemoteAccessControl

**Purpose** → starts, restarts and stops the remote listener to follow the saved settings, and knows its status.

## Contract

- `new RemoteAccessControl({ store, authority, localPort, onFailure? })`
- `apply()` → follows the settings of RemoteAccessStore. It never rejects.
  - switch off → closes the listener.
  - switch on, no listener open → opens it with the server certificate of the public address.
  - switch on, port or public address changed → closes the listener and opens it again.
  - switch on, nothing changed → the listener and its connections stay.
- `status()` → the status after the operations already asked for:
  - `{ status: "off" }`
  - `{ status: "active", address }` → `https://<public address>:<port>`. An IPv6 address is in brackets. Port 443 is left out.
  - `{ status: "not_active", reason }`
- `stop()` → closes the listener for good: a later `apply()` opens nothing.
- `onFailure(reason, error?)` → called at each failed start.

Reasons:
- port in use → "Port <port> is already in use."
- port not allowed → "Port <port> is not allowed for this user. Choose a port above 1023."
- another port error → "Port <port> could not be opened."
- no certificate → "The certificate could not be created."
- a saved value that is not valid → the reason of RemoteSettingsCheck.

## Rules and invariants

- the operations run one at a time, in the order of the calls.
- after a failed start the saved switch stays on, and the next `apply()` tries again.

## Dependencies

- RemoteAccessStore, CertificateAuthority, RemoteListener, RemoteSettingsCheck

## Requirements served

- `plan-remote_access/REQ-7`, `plan-remote_access/REQ-8`, `plan-remote_access/REQ-9`, `plan-remote_access/REQ-10`, `plan-remote_access/REQ-15`
