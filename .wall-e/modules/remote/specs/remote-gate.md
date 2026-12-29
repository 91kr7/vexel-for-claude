---
module: remote
component: RemoteGate
type: backend service (request hook)
---

# RemoteGate

**Purpose** → refuses every remote request with no valid login.

## Contract

- `registerRemoteGate(app, { publicAddress, logins, openRoutes })` → adds the check to every request of the app: routes, static files, WebSocket upgrades and the not-found handler. It runs before the body is read. It must be registered before every plugin and route.
- `openRoutes` → the requests that need no login, each as `<method> <path>`. The method and the raw address must be equal to one of them. Another case, an encoded character, a query, a double or trailing slash, `HEAD` and a WebSocket upgrade never match.
- `publicAddress` → the public address in the form that RemoteSettingsCheck gives.
- `hostNameOf(publicAddress)` → the public address as a browser writes it in `Host` and `Origin`: an IPv6 address is in brackets.
- `loginTokenOf(request)` → the token of the cookie `__Host-vexel-login`. `undefined` when the cookie is missing, is not in the form of a token, or is there more than once.

The check, in this order:

```
if the request is an upgrade, or its method is not GET or HEAD:
    not from the own page         → 403 { error: "forbidden" }
if the request is in openRoutes   → passes
if it has no valid login          → refused:
    GET that accepts text/html, not an upgrade → 302 to /login
    anything else                              → 401 { error: "login_required" }
else → passes, and its connection is bound to the login
```

A request is from the own page only when all these rules hold:
- it has exactly one `Host` and one `Origin`.
- `Host` is `hostNameOf(publicAddress)`, alone or with `:<port>`. The port is any number from 1 to 65535, with no leading zero. It is never 443, because a browser leaves it out.
- `Origin` is exactly `https://` followed by `Host`.

So a page of another address, or of another port of the same address, is refused. The comparison is case-sensitive, because a browser writes both headers in lower case.

- the connection of a normal request is bound until its answer ends. The connection of an upgrade is bound until it closes.
- a refused upgrade never opens, and its connection is closed after the answer.

Headers of every answer:
- no framing: `X-Frame-Options: DENY`, and a `Content-Security-Policy` with `frame-ancestors 'none'`.
- `X-Content-Type-Options: nosniff`.
- `Cache-Control: no-store`, except for a file under `/assets/` that is served.

## Rules and invariants

- `Host` is read only for the check of the own page. It never makes a request local or logged in.
- no other header and no peer address changes the result. `Forwarded` and `X-Forwarded-For` are not read.
- a new route needs a login with no other change.

## Dependencies

- LoginRegister

## Requirements served

- `plan-remote_access/REQ-12`, `plan-remote_access/REQ-14`, `plan-remote_access/REQ-27`, `plan-remote_access/REQ-31`, `plan-remote_access/REQ-54`, `plan-remote_access/REQ-56`
