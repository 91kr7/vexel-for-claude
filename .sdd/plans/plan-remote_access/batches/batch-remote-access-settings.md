---
batch: remote-access-settings
feature: Remote access settings
closed_req: REQ-1, REQ-2, REQ-3, REQ-4, REQ-5, REQ-6, REQ-7, REQ-8, REQ-9, REQ-10, REQ-11, REQ-15, REQ-16, REQ-17, REQ-18, REQ-19
depends: —
---

# Batch — Remote access settings

The settings popup gets the "Remote access" section. The access switch opens an encrypted port on the PC. In this batch that port refuses every request: the login comes in batch login.

## What this batch builds

- **Remote access store** (backend, remote area) → keeps the settings of remote access in a private file. It is not the RemoteSettingsStore of the desktop app, which belongs to the phone notifications.
- **Password hash** (backend, remote area) → turns a password into a salted slow hash.
- **Remote settings check** (backend, remote area) → accepts the four values or gives a reason for each wrong one.
- **Certificate authority** (backend, remote area) → creates the local authority and the server certificate.
- **Remote listener** (backend, remote area) → the encrypted port for the remote clients.
- **Remote access control** (backend, remote area) → starts and stops the remote listener and knows its status.
- **Remote access settings routes** (backend, remote area) → let the local client read and change the settings.
- **Remote access section** (web frontend, settings area) → the switch, the fields and the status.

## Decisions

"Gatekeeper" marks a gatekeeper decision of 2026-12-25. The others are planner decisions.

- **Remote listener (gatekeeper).** A second server instance, HTTPS only, TLS 1.2 or later, separate from the one on `127.0.0.1`. A request is remote because this listener received it. The local listener and `src/server/local-access-guard.ts` stay as they are.
- **Refusal.** The remote listener refuses every request, static files and WebSocket upgrades included, with `403` and no data. The refusal is one hook that runs before every route and the not-found handler. Batch login replaces it with the gate.
- **Bind address.** All interfaces, IPv6 and IPv4 together, or IPv4 only when the PC has no IPv6. `AI_CLIENT_REMOTE_HOST` replaces it for the tests. Only `127.0.0.1` is accepted there, so the variable can never widen the access.
- **Limits.** At most 200 open connections, and 10 seconds for the TLS handshake and for the request headers. The local listener keeps its own limits.
- **Files (gatekeeper).** Everything is in the folder `remote-access` of the data folder (`dataDirOf`). Folder mode `0700`, file mode `0600`, on Linux and macOS. A file gets its mode when it is created, before it holds data. A save writes a temporary file, then renames it.
- **Broken settings file.** The switch is off, the values are empty and local use works.
- **Password (gatekeeper).** `scrypt` of `node:crypto`, asynchronous, N = 2^17, r = 8, p = 1, a random salt of 16 bytes. The parameters are saved with the hash. The text is normalized to Unicode NFC first.
- **Valid values.**
  - port → a whole number from 1 to 65535, other than the port of the local listener.
  - username → not empty, at most 100 characters.
  - password → 12 to 128 characters. An empty field keeps the saved password.
  - public address → an IPv4 address, an IPv6 address or a domain name in ASCII. No scheme, port or path. `0.0.0.0` and `::` are not valid.
- **One check.** Only the backend checks the values. It answers one reason per wrong field, and the section shows it. A reason never repeats the password.
- **Refused save.** A save with a wrong value changes nothing, whether the switch is on or off.
- **Section.** The "Save" button is a gatekeeper decision: the rest of the popup saves at each change.
  - Fields "Port", "Username", "Password" (`type="password"`, `autocomplete="new-password"`) and "Public address", then "Save".
  - Next to "Password": "Password set" or "No password set".
  - The switch "Allow remote access" applies at once and works on the saved values. While it is off and a saved value is missing, or an edit is not saved, it is disabled and the section says why.
  - The switch can always be turned off.
  - Status: "Off", "Active" with the full address, or "Not active: <reason>".
  - The address is `https://<public address>:<port>`. An IPv6 address is in brackets. Port 443 is left out.
- **Failed start.** The switch stays on, the status gives the reason, and the local client works. The next save, switch change or start of Vexel tries again. Known reasons: port already in use, port not allowed for this user, certificate not created.
- **Restart of the listener.** A save that changes the port or the public address while the switch is on closes the listener and opens it again.
- **Certificates (gatekeeper).** Made with `@peculiar/x509` (3.1.0, MIT). All keys are ECDSA P-256 with SHA-256.
  - Authority: name "Vexel for Claude", valid 10 years, marked as an authority that signs only server certificates and no other authority. Created once, when it is first needed.
  - Server certificate: valid 397 days at most, below the iOS limit of 825 days ([Apple](https://support.apple.com/en-us/103769)). It never outlives the authority. The public address is in the subject alternative name, as IP or DNS entry. It has the server authentication purpose.
  - Both start one day in the past, for a phone with a slow clock.
  - Each start of the listener uses the saved server certificate. It issues a new one when the address differs or fewer than 30 days remain.
- **Packages.** The install updates `docs/dependency-licenses.md` from `npm ls --omit=dev --all`, and the count and licence list in `THIRD-PARTY-NOTICES.md`. Every new licence must be permissive.
- **Routes.** `GET` and `PUT /api/remote-access/settings`, on the local listener only. The answer never holds the password, the hash or a key.
- **Tests (gatekeeper).**
  - No test touches the real data of the user. Each uses its own data folder (`AI_CLIENT_DATA_DIR`), its own free ports and `AI_CLIENT_REMOTE_HOST=127.0.0.1`.
  - The e2e tests of this plan start their own server, because the shared e2e server must keep remote access off. Each test stops the server it started, by its PID.
  - The remote listener is checked from the outside: plain HTTP gets no answer, and a known route, an unknown route, a static file and a WebSocket upgrade are refused.
  - File modes are checked on Linux and macOS.
  - No test needs Electron.

## Interventions

| ID | Type | Where | What | REQ | Depends |
|----|------|-------|------|-----|---------|
| INT-1 | create | backend, remote area | Remote access store: switch, port, username, password hash and public address, in the private file of decision "Files". Switch off by default. | REQ-2, REQ-11, REQ-16 | — |
| INT-2 | create | backend, remote area | Password hash: makes the hash of decision "Password". It keeps the password out of logs and errors. | REQ-16, REQ-17 | — |
| INT-3 | create | backend, remote area | Remote settings check: decision "Valid values", with one English reason per wrong or missing field. | REQ-3, REQ-4, REQ-5 | — |
| INT-4 | create | backend, remote area | Certificate authority: creates and saves the authority, and issues the server certificate for a public address. Decisions "Certificates" and "Files". | REQ-18 | — |
| INT-5 | create | backend, remote area | Remote listener: HTTPS server with the refusal, bind address and limits of the decisions. Its stop closes every open connection at once. | REQ-15, REQ-19 | INT-4 |
| INT-6 | create | backend, remote area | Remote access control: starts, restarts and stops the listener from the saved settings, one operation at a time. Gives the status, the reason and the full address. | REQ-7, REQ-8, REQ-9, REQ-10, REQ-15 | INT-1, INT-5 |
| INT-7 | create | backend, remote area | Remote access settings routes: read the settings and the status, save the fields, set the switch. Decisions "Routes" and "One check". | REQ-4, REQ-6, REQ-17 | INT-1, INT-2, INT-3, INT-6 |
| INT-8 | modify | `src/server/main.ts` | Register the routes of INT-7 on the local listener. After the local listen, start remote access when the switch is on; a failure never stops the server. Stop it with the server. | REQ-9, REQ-10, REQ-11 | INT-6, INT-7 |
| INT-9 | create | web frontend, settings area | Remote access section of decision "Section", on the routes of INT-7. | REQ-2, REQ-3, REQ-4, REQ-5, REQ-6, REQ-7, REQ-8, REQ-9, REQ-10 | INT-7 |
| INT-10 | modify | `src/web/settings/SettingsDialog.tsx` | Add the menu item "Remote access" after "Processes", so before "Notifications", or before "Updates" in a browser. Arrow keys and Tab follow the order. "Updates" stays last. | REQ-1 | INT-9 |

The developer creates the module "remote" with its index and specs, and updates the specs of Server and SettingsDialog.

## Human acceptance

### Scenario: The user turns on remote access on the PC

- REQ → REQ-1, REQ-2, REQ-3, REQ-6, REQ-7, REQ-8, REQ-18
- Given → Vexel is open on the PC, and remote access was never set
- When → the user opens "Remote access" in the settings, fills in the four fields, presses "Save" and turns the switch on
- Then → the status reads "Active" with the address `https://<public address>:<port>`
- And → the section says that a password is set and does not show it

### Scenario: A missing or short value keeps remote access off

- REQ → REQ-4, REQ-5
- Given → the switch is off and no value is saved
- When → the user fills in the port and the username, types a password of 8 characters and presses "Save"
- Then → a reason shows for the password and for the public address, and the switch cannot be turned on

### Scenario: The port is already in use

- REQ → REQ-9, REQ-10
- Given → another program uses the chosen port
- When → the user turns the switch on
- Then → the status says that remote access is not active because the port is in use
- And → the sessions on the PC keep working

### Scenario: The settings stay after a restart

- REQ → REQ-11
- Given → remote access is active
- When → the user quits Vexel and starts it again
- Then → the section shows the same values, the switch on and the status "Active"

### Scenario: The port gives nothing without encryption or with the switch off

- REQ → REQ-15, REQ-19
- Given → remote access is active, and another device is on the same network
- When → the user opens `http://<PC address>:<port>` on that device
- Then → no page opens
- And → after the switch is turned off, `https://<PC address>:<port>` does not answer either

### Scenario: The password is not readable on the PC

- REQ → REQ-16, REQ-17
- Given → the user saved a password
- When → the user searches for that password in the data folder and in the log of Vexel
- Then → the search finds nothing
