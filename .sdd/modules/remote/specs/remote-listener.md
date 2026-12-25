---
module: remote
component: RemoteListener
type: backend service
---

# RemoteListener

**Purpose** → the encrypted port for the remote clients. In this version it refuses every request.

## Contract

- `openRemoteListener({ port, credentials }) → { useCredentials(credentials), close() }` → opens the port. Rejects with the system error code when it cannot, e.g. `EADDRINUSE`, `EACCES`.
- every request → `403`, body `{ error: "forbidden" }`: known and unknown routes, static files, malformed addresses and WebSocket upgrades. No header of the request changes this.
- bind address → all interfaces, IPv6 and IPv4 together. IPv4 only when the PC has no IPv6.
- `AI_CLIENT_REMOTE_HOST=127.0.0.1` → binds to `127.0.0.1` only. Any other value of the variable is ignored.
- a port that another program uses on all interfaces, on `127.0.0.1` or on `::1` gives `EADDRINUSE`, on macOS too. With `AI_CLIENT_REMOTE_HOST=127.0.0.1` only that address counts.
- `useCredentials(credentials)` → the next connections get this certificate. The port and the open connections stay.
- `close()` → closes every open connection at once, then frees the port.

## Rules and invariants

- HTTPS only, TLS 1.2 or later. Plain HTTP gets no HTTP answer.
- at most 200 open connections. A further one is closed.
- a connection that does not end the TLS handshake in 10 seconds, or then the request headers in 10 seconds, is closed. The check runs each second.
- a connection error never stops the server process.
- the requests are not logged.

## Dependencies

- CertificateAuthority (credentials)

## Requirements served

- `plan-remote_access/REQ-15`, `plan-remote_access/REQ-19`, `plan-remote_access/REQ-25`
