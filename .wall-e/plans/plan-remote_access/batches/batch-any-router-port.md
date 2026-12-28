---
batch: any-router-port
feature: Any router port
closed_req: REQ-54, REQ-55, REQ-56, REQ-57
depends: remote-use
---

# Batch — Any router port

Vexel works behind any port of the router with no setting for it. The page already calls the address in the browser bar, so only the Origin check has to accept any port. This batch replaces batch public-port and removes its "Public port" setting.

## Decisions

The need is a human decision of 2026-12-25. "Gatekeeper" marks a gatekeeper decision of the same day. The others are planner decisions.

- **What goes away (gatekeeper).** The field "Public port" with its help text and its reason, and `publicPort` in the store, the check, the routes and the page calls. "Port", with its help text, and "Public address" stay.
- **Older settings (gatekeeper).** A settings file that holds `publicPort` loads normally, also when that value is wrong. The value is ignored, and the next save leaves it out.
- **Origin check (gatekeeper).** It covers the same requests as today: every WebSocket upgrade, and every method other than `GET` and `HEAD`, the login included. Such a request passes only when both rules hold:
  - `Origin` is exactly `https://` followed by the `Host` header.
  - the host name in `Host` is the public address, as a browser writes it. An IPv6 address is in brackets. The port is free, and it is absent for 443.
- **What it refuses (gatekeeper).** A page of another site, and a page served from another port of the same address. The second case matters because a browser sends the login cookie to every port of an address.
- **Missing, repeated or malformed header (gatekeeper).** A `Host` or `Origin` like this → `403`. The check must see repeated headers: the parsed headers of Node keep only the first `Host`. Node itself refuses an HTTP/1.1 request with no `Host`, with `400`, before the gate runs. That answer is fine, because no data and no action pass.
- **Host is not trusted for anything else (gatekeeper).** It never decides whether a request is local or logged in. The listener and the login decide that. The rest of the gate does not change.
- **What the gate receives.** The public address, in place of the full origin. It arrives from the remote access control through `serve`.
- **Full address (gatekeeper).** `https://<public address>:<port>`, with the port left out when it is 443.
- **Restart of the listener (gatekeeper).** A change of "Port" or of the public address restarts it, as today. The logins stay valid.
- **Router line.** Under the fields, only with a saved port: "Forward a port of the router to port <port> of this PC. If the router uses another port, open the address with that port."
- **Tests.**
  - An e2e test puts a TCP forwarder in front of the listener, on a free port that Vexel does not know. The browser opens the public address with that port, logs in, gets a live update and writes to a session.
  - The same works at the same time through a second forwarder on another port.
  - An `Origin` with another port of the same address, with a valid cookie, gets `403` for the login, for a request that changes something and for a WebSocket upgrade. The same for another host name, and for `Host` and `Origin` that agree on an address that is not the public one.
  - Missing, repeated and malformed `Host` and `Origin`, `null` and `http://` are refused. IPv4, IPv6 and domain addresses pass, with a port and without.
  - A settings file with a valid or a wrong `publicPort` loads, and the switch, the values and the address are right.
  - The tests of batch public-port that check a withdrawn requirement are removed or rewritten for the new ones, `e2e/remote-public-port.spec.ts` included. The other tests of the certified batches keep their meaning.
  - `AI_CLIENT_DATA_DIR`, free ports and `AI_CLIENT_REMOTE_HOST=127.0.0.1`, with an own server that the test stops by its PID. The forwarders are stopped too. No test needs Electron.

## Interventions

| ID | Type | Where | What | REQ | Depends |
|----|------|-------|------|-----|---------|
| INT-1 | modify | `src/server/remote/remote-gate.ts` | Replace the fixed origin with the rules of decisions "Origin check" and "Missing, repeated or malformed header". It takes the public address. | REQ-54, REQ-56 | — |
| INT-2 | modify | `src/server/remote/remote-application.ts` | Take the public address in place of the origin, and pass it to the gate. | REQ-54, REQ-56 | INT-1 |
| INT-3 | modify | `src/server/remote/remote-access-control.ts` | Build the full address with "Port". Give the public address to `serve`. Restart the listener only for a new port or public address. | REQ-54, REQ-55 | — |
| INT-4 | modify | `src/server/main.ts` | Pass the public address from the remote access control to the remote application. | REQ-54 | INT-2, INT-3 |
| INT-5 | modify | `src/server/remote/remote-access-store.ts` | Remove the public port, as in decision "Older settings". | REQ-57 | INT-3 |
| INT-6 | modify | `src/server/remote/remote-settings-check.ts` | Remove the check of the public port and its reason. | REQ-54 | INT-3 |
| INT-7 | modify | `src/server/remote/remote-access-settings-route.ts` | Remove `publicPort` from the view and from the save body. | REQ-54 | INT-5, INT-6 |
| INT-8 | modify | `src/web/settings/remote-access-client.ts` | Remove `publicPort` from the settings that it loads and saves. | REQ-54 | INT-7 |
| INT-9 | modify | `src/web/settings/RemoteAccessSection.tsx` | Remove the field "Public port" and its help text. Replace the router line with the one of decision "Router line". | REQ-54, REQ-55 | INT-8 |

The developer updates the specs of the components above and their rows in `.wall-e/modules/remote/index.md`. In the specs, the citations of the withdrawn requirements give way to those of this batch.

## Human acceptance

### Scenario: The user opens any port on the router

- REQ → REQ-54
- Given → "Port" is 8443, remote access is active, the router forwards port 50443 to port 8443 of the PC, and the iPhone trusts the certificate
- When → the user opens `https://<public address>:50443` on the iPhone, logs in and opens a session
- Then → the session shows and updates live, and nothing about port 50443 was set in Vexel

### Scenario: The section says what to do on the router

- REQ → REQ-55
- Given → "Port" is 8443 and the settings are saved
- When → the user opens the "Remote access" section
- Then → there is no "Public port" field, and the shown address ends with `:8443`
- And → one line says to forward a port of the router to port 8443 of this PC, and to open the address with the router port if it is another one

### Scenario: A page from another place cannot use the login

- REQ → REQ-56
- Given → the user is logged in from a browser, and another program serves a page on another port of the same address
- When → that page tries to stop a session of Vexel
- Then → the request is refused, and the session keeps running

### Scenario: Settings with a public port still work

- REQ → REQ-57
- Given → the user saved a public port with the earlier version, and remote access was active
- When → the user starts the new version and opens the "Remote access" section
- Then → the status is "Active", the other values are the same, and the address uses "Port"
