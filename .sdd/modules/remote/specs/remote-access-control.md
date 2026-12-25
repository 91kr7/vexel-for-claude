---
module: remote
component: RemoteAccessControl
type: backend service
---

# RemoteAccessControl

**Purpose** → starts, restarts and stops the remote listener to follow the saved settings, and knows its status.

## Contract

- `new RemoteAccessControl({ store, authority, localPort, onFailure?, serve?, logins? })` → `logins` is the LoginRegister to empty. Without it no login ends.
- `apply()` → follows the settings of RemoteAccessStore. It never rejects.
  - switch off → ends every login, closes every connection, then frees the port.
  - switch on, no listener open → opens it with the server certificate of the public address.
  - switch on, port, public address or full address changed → closes the listener and opens it again.
  - switch on, nothing changed → the listener and its connections stay.
- `endLogins()` → ends every login at once. The listener stays.
- `turnOff()` → ends every login and closes the listener at once, before the switch is saved. It does not wait for the clients or for the operations already asked for. It never rejects.
  - it then keeps the listener closed at every `apply()`, also while the saved switch is still on.
- `turnOn()` → cancels `turnOff()`. The next `apply()` can open the listener.
- `status()` → the status after the operations already asked for:
  - `{ status: "off" }`
  - `{ status: "active", address }` → the full address, `https://<public address>:<public port>`. Without a saved public port, it is the port. An IPv6 address is in brackets. The public port 443 is left out.
  - `{ status: "not_active", reason }`
  - between `turnOff()` and the next `apply()` it gives `{ status: "off" }`, also while the saved switch is still on.
- `certificateNotice()` and `certificateFile()` → those of CertificateAuthority.
- `replaceCertificate()` → `replace()` of CertificateAuthority, then:
  - listener open → it takes a server certificate of the current authority, with no restart.
  - switch on, no listener open → tries to start it again.
  - rejects when the new authority cannot be created. The status then stays.
- `stop()` → closes the listener for good: a later `apply()` opens nothing.
- `serve(app, origin)` → called for each new listener, to register what it answers. `origin` is the full address. Without it the listener refuses every request.
- `onFailure(reason, error?)` → called at each failed start and at each failed check of the certificate.

Reasons:
- port in use → "Port <port> is already in use."
- port not allowed → "Port <port> is not allowed for this user. Choose a port above 1023."
- another port error → "Port <port> could not be opened."
- authority expired → "The certificate has expired. Create a new one."
- authority unreadable → "The saved certificate cannot be read. Create a new one."
- no certificate for another cause → "The certificate could not be created."
- `turnOff()` with the saved switch still on → "The switch could not be saved as off, so remote access starts again with Vexel. Turn it off again."
- a saved value that is not valid → the reason of RemoteSettingsCheck.

## Rules and invariants

- a restart of the listener for a new port, public port or public address ends no login.
- the listener opens the port, never the public port. The reasons about a port name the port.
- the operations run one at a time, in the order of the calls.
- while the listener is open, the server certificate is checked every 24 hours. A renewed one is loaded with no restart.
- when that check fails, the listener stays open with its certificate, and the next check tries again.
- after a failed start the saved switch stays on, and the next `apply()` tries again.

## Dependencies

- RemoteAccessStore, CertificateAuthority, RemoteListener, RemoteSettingsCheck, LoginRegister

## Requirements served

- `plan-remote_access/REQ-24`, `plan-remote_access/REQ-25`, `plan-remote_access/REQ-7`, `plan-remote_access/REQ-8`, `plan-remote_access/REQ-9`, `plan-remote_access/REQ-10`, `plan-remote_access/REQ-15`, `plan-remote_access/REQ-39`, `plan-remote_access/REQ-40`, `plan-remote_access/REQ-47`, `plan-remote_access/REQ-49`, `plan-remote_access/REQ-50`, `plan-remote_access/REQ-51`
