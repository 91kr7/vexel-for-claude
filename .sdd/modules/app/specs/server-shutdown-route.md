---
module: app
component: ServerShutdownRoute
type: REST endpoint
---

# ServerShutdownRoute

**Purpose** → on Windows, a local request that makes the server stop as it does on `SIGTERM`. Windows ends a Node process at once on `SIGTERM`, with no cleanup. It is named "shutdown" because the client uses "stop" for sessions.

## Contract

- `registerServerShutdownRoute(app, shutdown)`
- `POST /api/server/shutdown` → `202`, body `{ status: "stopping" }`.
  - effect: `shutdown()` runs once, after the answer is sent (or the connection closes).

## Rules and invariants

- LocalAccessGuard covers it: a request whose Host is not local, or with a foreign Origin, gets `403` and nothing stops.
- Only the Server on Windows registers it.

## Dependencies

- LocalAccessGuard

## Requirements served

- `plan-windows_native/REQ-15`
