---
batch: remote-use
feature: Remote use of the sessions
closed_req: REQ-23, REQ-34, REQ-35, REQ-36
depends: disconnection
---

# Batch — Remote use of the sessions

The logged-in remote client drives the sessions as the PC does, stays live and reconnects by itself. Most functions already work through the shared routes. This batch adds what a phone on a mobile network needs, and checks the whole path.

## What this batch builds

- **Wake signal** (web frontend, remote area) → tells the live connections of the page that they may be dead, for example after the iPhone was locked.

## Decisions

- **Dead connections.** iOS can stop the page while the iPhone is locked. On return, a WebSocket can look open and receive nothing.
  - Page side: the wake signal fires when the page becomes visible after at least 5 seconds hidden, when Safari restores the page from its cache, and when the network returns. Each live connection then opens again at once, with no 2-second wait. The existing reconnection rules do the rest.
  - Backend side: the remote listener sends a WebSocket ping every 30 seconds and closes a connection that did not answer the previous one.
- **Remote client only.** The wake signal never fires in the local client, so nothing changes on the PC.
- **Login over.** When the login ended in the meantime, the login end check of batch login shows the login page.
- **Terminal size (gatekeeper decision of 2026-12-25).** One session has one terminal size for all its viewers.
  - The size follows the viewer that last sent `resize` or `input`.
  - An `input` from a viewer with another size first applies the size of that viewer.
  - When that viewer leaves, the size goes back to the one of the last other viewer used. So the PC terminal gets its width back when the phone leaves.
  - This also holds for two local viewers. While the phone is in use, the PC shows the same session in the narrow size.
- **Live updates in the page.** The live stores already use `wss` on an `https` page.
- **Tests.**
  - An e2e test drives the page through the remote listener with the fake CLI: list, open, write, answer a permission, interrupt, start, stop and resume.
  - A strict TLS client that trusts only the saved certificate file opens a live stream after the login (REQ-23).
  - A connection is cut and then returns. A connection that is open and silent is replaced after a wake signal.
  - `AI_CLIENT_DATA_DIR`, free ports and `AI_CLIENT_REMOTE_HOST=127.0.0.1`, with an own server that the test stops by its PID.

## Interventions

| ID | Type | Where | What | REQ | Depends |
|----|------|-------|------|-----|---------|
| INT-1 | create | web frontend, remote area | Wake signal of decision "Dead connections", only in the remote client. | REQ-35, REQ-36 | — |
| INT-2 | modify | the remote listener (backend, remote area) | Ping of the open WebSockets of decision "Dead connections", on the remote listener only. | REQ-23, REQ-35, REQ-36 | — |
| INT-3 | modify | `src/web/sessions/live-session-store.ts` | On the wake signal, replace the connection at once and load the list again. | REQ-23, REQ-35, REQ-36 | INT-1 |
| INT-4 | modify | `src/web/sessions/SessionView.tsx` | On the wake signal, attach again at once. The new snapshot replaces the terminal content. | REQ-23, REQ-35, REQ-36 | INT-1 |
| INT-5 | modify | `src/web/external/ConversationBody.tsx` | On the wake signal, open a new stream at once. No item shows twice. | REQ-35, REQ-36 | INT-1 |
| INT-6 | modify | `src/web/folders/project-mark-live-store.ts` | On the wake signal, replace the connection at once. | REQ-35, REQ-36 | INT-1 |
| INT-7 | modify | `src/server/sessions/attach-session-route.ts` | Terminal size rule of decision "Terminal size". | REQ-34 | — |
The developer updates the specs of the modified components and the index of the module "remote".

## Human acceptance

### Scenario: The user drives a session from the iPhone

- REQ → REQ-23, REQ-34, REQ-35
- Given → the user is logged in from the iPhone, and the same session is open on the PC
- When → the user opens the session on the iPhone, sends a message and answers the permission request
- Then → the answer of Claude appears live on both devices, with no security warning

### Scenario: The user starts, stops and resumes a session from the iPhone

- REQ → REQ-34
- Given → the user is logged in from the iPhone
- When → the user starts a session in a project folder, stops it and resumes it
- Then → each step shows in the list on the iPhone and on the PC

### Scenario: The iPhone reconnects after it was locked

- REQ → REQ-36
- Given → a session is open on the iPhone, and the login is still valid
- When → the user locks the iPhone for some minutes and unlocks it
- Then → the page shows the current list and the current session, with no reload and no login
