---
slug: remote_access
date: 2026-12-25
spec: .wall-e/analysis/remote_access.md
status: validated
---

# Requirements — Remote access to Vexel from the iPhone

- "The section" is the "Remote access" section of the settings popup.
- "The access switch" is the on/off switch of the section. It is not called "the remote switch", because `plan-remote_notifications` uses that name for the switch of the phone notifications.
- "The local client" is Vexel on the PC itself, in the desktop app or in a browser opened on the local address.
- "The remote client" is Vexel opened through the port of remote access. "The certificate file" is the file the user moves to the iPhone.
- "The main flow" is: login, session list, open session, reply, answer permissions.

## Feature: Remote access settings

| ID | Requirement |
|----|-------------|
| REQ-1 | The settings popup of the local client has a "Remote access" section, placed immediately before "Notifications", or before "Updates" where "Notifications" is not shown. |
| REQ-2 | The section has the access switch, off by default. |
| REQ-3 | The section has fields for the port, the username, the password and the public address, which is an IP or a domain name. |
| REQ-4 | The access switch does not turn on while one of the four values is missing or invalid, and the section says which one and why. |
| REQ-5 | The section rejects a password shorter than 12 characters and says why. |
| REQ-6 | The section shows whether a password is set, and never shows the saved password. |
| REQ-7 | The section shows whether remote access is active. |
| REQ-8 | The section shows the full address to open on the iPhone. |
| REQ-9 | When remote access cannot start, the section says so and gives the reason, for example a port already in use. |
| REQ-10 | When remote access cannot start, the local client keeps working. |
| REQ-11 | The four values and the state of the access switch survive a restart of Vexel. With the switch on, remote access starts again by itself. |
| REQ-12 | The backend refuses every remote request to read or change the remote access settings, also after login. |
| REQ-13 | The remote client does not show the section. |
| REQ-14 | A remote connection never counts as local, whatever it declares about itself, also when the router forwards it. |
| REQ-15 | With the access switch off, Vexel is reachable from the local machine only. |
| REQ-16 | The password is never stored in readable form. |
| REQ-17 | The password never appears in logs or in error messages. |

## Feature: Certificate

| ID | Requirement |
|----|-------------|
| REQ-18 | Vexel creates its own certificate, with no action from the user. |
| REQ-19 | Vexel never serves remote access over an unencrypted connection. |
| REQ-20 | The user can save the certificate file from the section. |
| REQ-21 | The certificate file contains no secret, and no function of Vexel sends the secret part out of the PC. |
| REQ-22 | The section lists the steps to install and trust the certificate on the iPhone. |
| REQ-23 | After these steps, the iPhone opens Vexel with no security warning and with live updates working. |
| REQ-24 | After a change of the public address, the iPhone opens the new address with no new trust step. |
| REQ-25 | A normal renewal of the certificate needs no new trust step while the certificate trusted on the iPhone is valid. |

## Feature: Login

| ID | Requirement |
|----|-------------|
| REQ-26 | A remote client that logs in with the right username and password gets access to Vexel. |
| REQ-27 | Before login, a remote client gets only the login page: no data, no action and no live stream. |
| REQ-28 | A failed login shows one generic error that does not say which field was wrong. |
| REQ-29 | After 5 failed logins within 15 minutes from one network address, the backend refuses every login from that address for 15 minutes. |
| REQ-30 | Blocked remote logins do not affect the local client. |
| REQ-31 | A remote login expires 24 hours after it was made. The remote client then loses access, live streams included, and shows the login page. |
| REQ-32 | A logged-in remote client has a logout action, which ends its login on the backend. |
| REQ-33 | The local client needs no login. |

## Feature: Remote use of the sessions

| ID | Requirement |
|----|-------------|
| REQ-34 | After login, the remote client can list, open, write to, answer the permissions of, interrupt, start, stop and resume the sessions, as on the PC. |
| REQ-35 | The session list and the open session update live in the remote client, as on the PC. |
| REQ-36 | After a lost connection, for example an iPhone that was locked, the remote client reconnects by itself while its login is valid. |
| REQ-37 | With remote access on, the local access rules of `.wall-e/analysis/claude_sessions_client.md` (lines 102-111) stay in force for local use. |

## Feature: Disconnection of the remote clients

| ID | Requirement |
|----|-------------|
| REQ-38 | A change of the username or of the password disconnects every remote client within 2 seconds and ends its login. |
| REQ-39 | Turning the access switch off disconnects every remote client within 2 seconds, ends its login and stops every answer from outside. |
| REQ-40 | The disconnection of a remote client stops no session on the PC. |

## Feature: Phone screen

| ID | Requirement |
|----|-------------|
| REQ-41 | The main flow is usable on an iPhone in portrait, with touch, with no zoom and no sideways scroll of the page. |
| REQ-42 | With the on-screen keyboard open, the field or the terminal where the user types stays visible. |
| REQ-43 | In an open session, the phone screen has touch controls that send Esc, the four arrow keys and Ctrl+C. |
| REQ-44 | The screens outside the main flow stay reachable on the phone. |
| REQ-45 | The layout on the PC does not change. |

## Feature: Public port (withdrawn)

REQ-46 to REQ-53 are withdrawn by the human decision of 2026-12-25 on the router port. They are no longer in force. The feature "Any router port" replaces them.

"The public port" was a setting for the port that the user opens on the router. "The port" is the one of REQ-3, which Vexel opens on the PC.

| ID | Requirement |
|----|-------------|
| REQ-46 | **Withdrawn.** The section has an optional field for the public port, next to the public address. |
| REQ-47 | **Withdrawn.** With no public port, the public port is the same number as the port. This also holds for settings saved before the field existed. |
| REQ-48 | **Withdrawn.** The section rejects a public port that is not a whole number from 1 to 65535, and says why. It accepts the port that Vexel uses for the local client. |
| REQ-49 | **Withdrawn.** The full address of REQ-8 uses the public port. |
| REQ-50 | **Withdrawn.** A remote client that opens the full address through a router that forwards the public port to the port can log in and use Vexel. |
| REQ-51 | **Withdrawn.** With the access switch on, a change of the public port alone applies at once. |
| REQ-52 | **Withdrawn.** The section says which port Vexel opens on the PC and which port the user opens on the router. |
| REQ-53 | **Withdrawn.** The public port survives a restart of Vexel. |

## Feature: Any router port

"The router port" is the port that the user opens on the router. It can differ from the port of REQ-3.

| ID | Requirement |
|----|-------------|
| REQ-54 | A remote client can log in and use Vexel, live updates included, through any router port that forwards to the port. Vexel has no setting for the router port. |
| REQ-55 | The full address of REQ-8 uses the port of REQ-3. The section says to forward a router port to it, and to open the address with the router port when the two differ. |
| REQ-56 | The backend refuses a login, a request that changes something and a live stream when they come from a page of another address, or of another port of the same address. |
| REQ-57 | Settings saved with a public port by an earlier version still load, and that value has no effect. |

## Assumptions

The spec gives no value for these points. "Login block", "Login duration" and "Restart" are gatekeeper decisions of 2026-12-25. In "Router port", the need is a human decision of 2026-12-25 and the details are gatekeeper decisions. The others are planner defaults.

- **Login block (REQ-29).** The block counts for each network address. For IPv6 it counts for each /64 network. Reason: a block for everybody would let any attacker keep the user out. The blocked client is told to try again later.
- **Login duration (REQ-31).** The 24 hours count from the login, and use does not extend them. Reason: a lost iPhone loses access within one day.
- **Restart.** A restart of Vexel ends every remote login. Reason: no login is stored on disk.
- **"At once" (REQ-38, REQ-39).** The spec says "at once". The limit of 2 seconds makes it verifiable.
- **Invalid change with the switch on.** The section refuses an invalid value and says why. The last valid value stays in use and remote access stays active.
- **Change of port or public address with the switch on.** The change applies at once. The remote clients can lose the connection and must open the new address.
- **Router port (REQ-54 to REQ-57).** The router port can differ from the port on the PC, and Vexel does not need to know it. Reason: the page calls the address that is in the browser bar.
- **Public address opened on the PC.** A browser on the PC that opens the public address is a remote client and needs the login. Reason: REQ-14.
- **Username.** Any text that is not empty is valid. The comparison is case-sensitive.

## Constraints on the whole plan

These are not REQs. They apply to every REQ above.

- Every new text is in English, like the rest of the UI.
- "Updates" stays the last section of the settings popup.
- No batch may leave Vexel reachable from outside without encryption and login, not even between two batches.
- Out of scope: what the spec lists under "Out of scope".
- Every requirement of the earlier plans stays true, except the exclusion of remote access and authentication, which the spec removes.
