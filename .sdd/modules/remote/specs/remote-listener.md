---
module: remote
component: RemoteListener
type: backend service
---

# RemoteListener

**Purpose** → the encrypted port for the remote clients, with its limits.

## Contract

- `openRemoteListener({ port, credentials, serve? }) → { useCredentials(credentials), close() }` → opens the port. Rejects with the system error code when it cannot, e.g. `EADDRINUSE`, `EACCES`.
- `serve(app)` → registers what the listener answers, before the port opens. When it fails, the port does not open.
- no `serve` → every request gets `403`, body `{ error: "forbidden" }`.
- a malformed address → `403` with the same body, also with a login. It has the headers of RemoteGate.
- an address with a part over the length limit:
  - `GET` with no valid login → refused by RemoteGate: `401`, or `302` to `/login` when it accepts `text/html`.
  - `GET` with a valid login → `404`, or `403` with the body of the static files when it is very long.
  - `POST`, with or without a login → `403`, body `{ error: "forbidden" }`.
- bind address → all interfaces, IPv6 and IPv4 together. IPv4 only when the PC has no IPv6.
- `AI_CLIENT_REMOTE_HOST=127.0.0.1` → binds to `127.0.0.1` only. Any other value of the variable is ignored.
- a port that another program uses on all interfaces, on `127.0.0.1` or on `::1` gives `EADDRINUSE`, on macOS too. With `AI_CLIENT_REMOTE_HOST=127.0.0.1` only that address counts.
- `useCredentials(credentials)` → the next connections get this certificate. The port and the open connections stay.
- `close()` → closes every open connection at once, then frees the port.

## Rules and invariants

- HTTPS only, TLS 1.2 or later. Plain HTTP gets no HTTP answer.
- at most 200 open connections. A further one is closed.
- a connection that does not end the TLS handshake in 10 seconds, or then the request headers in 10 seconds, is closed. So is a request that is not complete after 30 seconds. The check runs each second.
- a request that is not valid HTTP gets no answer: the connection is closed.
- a connection error never stops the server process.
- every 30 seconds the listener sends a ping to each open WebSocket. It closes a WebSocket that did not answer the previous ping, so a dead one closes after 30 to 60 seconds.
- the requests are not logged.

## Dependencies

- CertificateAuthority (credentials), RemoteGate (refusal and headers)

## Requirements served

- `plan-remote_access/REQ-15`, `plan-remote_access/REQ-19`, `plan-remote_access/REQ-23`, `plan-remote_access/REQ-25`, `plan-remote_access/REQ-35`, `plan-remote_access/REQ-36`
