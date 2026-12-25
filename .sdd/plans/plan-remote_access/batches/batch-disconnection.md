---
batch: disconnection
feature: Disconnection of the remote clients
closed_req: REQ-38, REQ-39, REQ-40
depends: public-port
---

# Batch — Disconnection of the remote clients

A new username or password on the PC, or the access switch turned off, ends every remote login at once. The sessions on the PC keep running.

## Decisions

- **What counts as a change.** A saved username that differs from the old one, or any password typed in the field and saved. A save of the same username with an empty password field disconnects nobody.
- **Order.** The new values are saved first, then every login ends. So no client can log in with the old password after the disconnection.
- **Login in progress.** A login whose password check started before the change is refused when the check ends after it.
- **How a client is disconnected.** The register ends the logins and closes their connections, live streams included. It does not wait for the client.
- **Switch off.** Every login ends, every connection closes, then the port is free. The status then reads "Off".
- **Change of port, public port or public address.** It restarts the listener and does not end the logins. A browser sends the same cookie to every port of an address, so the login stays valid after a change of port. The cookie is not sent to a new address, so the user logs in again there.
- **What the phone shows.** After a new password, the login page. After the switch goes off, the backend-disconnected error that exists today.
- **Sessions.** The disconnection only closes connections. SessionRegistry already keeps a session running when its viewers leave.
- **Tests.** Two remote clients with open live streams are both closed within 2 seconds. A session that is working continues, and the local client still sees it. `AI_CLIENT_DATA_DIR`, free ports and `AI_CLIENT_REMOTE_HOST=127.0.0.1`, with an own server that the test stops by its PID.

## Interventions

| ID | Type | Where | What | REQ | Depends |
|----|------|-------|------|-----|---------|
| INT-1 | modify | the login register (backend, remote area) | End all logins in one call, and refuse the logins in progress. Close only connections, never sessions. | REQ-38, REQ-39, REQ-40 | — |
| INT-2 | modify | the remote access settings routes (backend, remote area) | After a change of the username or of the password is saved, end all logins (INT-1). | REQ-38 | INT-1 |
| INT-3 | modify | the remote access control (backend, remote area) | Switch off: end all logins, close every connection and the port, without waiting for the clients. | REQ-39 | INT-1 |

The developer updates the specs of the three components.

## Human acceptance

### Scenario: A new password disconnects the iPhone

- REQ → REQ-38, REQ-40
- Given → the user is logged in from the iPhone, with a working session open
- When → the user saves a new password on the PC
- Then → within 2 seconds the iPhone loses the session, then shows the login page
- And → on the PC the session is still working

### Scenario: The switch off closes the access from outside

- REQ → REQ-39, REQ-40
- Given → the user is logged in from the iPhone
- When → the user turns the access switch off on the PC
- Then → within 2 seconds the iPhone loses the connection, and a reload opens nothing
- And → when the switch is on again, the iPhone must log in again
