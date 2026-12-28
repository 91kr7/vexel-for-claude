---
batch: public-port
feature: Public port
closed_req: REQ-46, REQ-47, REQ-48, REQ-49, REQ-50, REQ-51, REQ-52, REQ-53
depends: login
---

# Batch — Public port

The user can open on the router a port that differs from the one Vexel opens on the PC. A new optional field, "Public port", holds it. The full address and the Origin check then use it.

## Decisions

The need is a human decision of 2026-12-25. "Gatekeeper" marks a gatekeeper decision of the same day. The others are planner decisions.

- **Two ports (gatekeeper).** "Port" is the one the remote listener opens on the PC. "Public port" is the one the user opens on the router. Vexel never opens the public port on the PC.
- **Empty field (gatekeeper).** The public port is then the same number as "Port", and follows it when "Port" changes. The saved value stays empty: "Port" is not copied into it.
- **Older settings (gatekeeper).** A settings file without the public port is valid and means the same as an empty field. Nothing is rewritten at load.
- **Valid values (gatekeeper).** Empty, or a whole number from 1 to 65535. It may equal the port of the local listener. Spaces around it are ignored. The reason for a wrong value is "The public port must be a whole number from 1 to 65535."
- **Never missing.** An empty public port does not lock the access switch and is not in the list of missing values. An edit that is not saved locks the switch, as for the other fields.
- **Full address and Origin (gatekeeper).** Both are `https://<public address>:<public port>`, with the port left out when it is 443. The Origin with "Port" is refused when the two ports differ. RemoteGate already takes its Origin from the full address of RemoteAccessControl, so it does not change.
- **Change with the switch on (gatekeeper).** It applies at once. The listener closes and opens again on the same port, as for a change of the public address. The logins stay valid, and the sessions keep running.
- **Failed start.** The reasons about a port in use or not allowed keep naming "Port", because only that one is opened on the PC.
- **Routes.** The view has `publicPort`, a number or `null`. The save body takes `publicPort` as text, and an empty text clears the saved value. A body without `publicPort` keeps the saved value.
- **Section.**
  - "Public port" comes right after "Public address". The label "Port" does not change.
  - Under "Port": "Vexel opens this port on this PC."
  - Under "Public port": "The port you open on the router. Leave it empty if it is the same as Port."
  - With a saved port, one line shows the saved values: "On the router, forward port <public port> to port <port> of this PC."
  - The help texts are part of the description of their fields, together with the reason of a wrong value.
- **Tests.**
  - A listener on one port with another public port: a login with the Origin of the public port passes, and one with the Origin of "Port" gets `403`. The same for a WebSocket upgrade.
  - The public port 443 is left out of the address and of the Origin.
  - An e2e test puts a small TCP forwarder in front of the listener, from the public port to "Port", both free ports on 127.0.0.1. The browser opens the full address, logs in and gets a live update.
  - A settings file saved without the field loads, and gives the same address as before.
  - The tests of the certified batches stay green with no change of meaning.
  - `AI_CLIENT_DATA_DIR`, free ports and `AI_CLIENT_REMOTE_HOST=127.0.0.1`, with an own server that the test stops by its PID. The forwarder is stopped too. No test needs Electron.

## Interventions

| ID | Type | Where | What | REQ | Depends |
|----|------|-------|------|-----|---------|
| INT-1 | modify | `src/server/remote/remote-access-store.ts` | Keep the optional public port. A save can set it, clear it or leave it as it is. Decision "Older settings". | REQ-47, REQ-53 | — |
| INT-2 | modify | `src/server/remote/remote-settings-check.ts` | Check the public port as in decision "Valid values". Empty is valid and gives no value. | REQ-47, REQ-48 | — |
| INT-3 | modify | `src/server/remote/remote-access-control.ts` | Use the public port, or "Port" when it is empty, in the full address and in the origin given to `serve`. A change of it alone restarts the listener. | REQ-47, REQ-49, REQ-50, REQ-51 | INT-1, INT-2 |
| INT-4 | modify | `src/server/remote/remote-access-settings-route.ts` | Read and save `publicPort` as in decision "Routes". It is never in `missing`. | REQ-46, REQ-48 | INT-1, INT-2, INT-3 |
| INT-5 | modify | `src/web/settings/remote-access-client.ts` | Load and send `publicPort`, with its reason when it is refused. | REQ-46 | INT-4 |
| INT-6 | modify | `src/web/settings/RemoteAccessSection.tsx` | Add the field, the two help texts and the router line of decision "Section". It is saved with the other fields. | REQ-46, REQ-48, REQ-52 | INT-5 |

The developer updates the specs of the six components and their rows in `.wall-e/modules/remote/index.md`.

## Human acceptance

### Scenario: The user opens a different port on the router

- REQ → REQ-46, REQ-49, REQ-50, REQ-52
- Given → "Port" is 8443, the router forwards port 50443 to port 8443 of the PC, and the iPhone trusts the certificate
- When → the user saves 50443 as "Public port", turns the switch on and opens the shown address on the iPhone
- Then → the address ends with `:50443`, and the user can log in and see the sessions
- And → the section says to forward port 50443 to port 8443 of this PC

### Scenario: An empty public port means the same port

- REQ → REQ-47
- Given → remote access was set before the field existed, and is active
- When → the user opens the "Remote access" section after the update
- Then → "Public port" is empty, and the address is the same as before

### Scenario: A wrong public port is refused

- REQ → REQ-48
- Given → the section is open, with valid saved values
- When → the user types 70000 in "Public port" and presses "Save"
- Then → "The public port must be a whole number from 1 to 65535." shows under the field, and the saved values stay

### Scenario: A new public port applies at once and stays after a restart

- REQ → REQ-51, REQ-53
- Given → remote access is active
- When → the user saves another public port
- Then → the status stays "Active" and shows the address with the new port at once
- And → after a restart of Vexel the section shows the same public port and address
