---
module: remote
component: LoginRegister
type: backend service
---

# LoginRegister

**Purpose** → keeps the valid remote logins, with their expiry and their open connections. In memory only, so a restart of Vexel ends every login.

## Contract

- `new LoginRegister({ now? })` → `now` is the clock, the system one by default.
- `LOGIN_MS` → the duration of a login in milliseconds, 24 hours.
- `create()` → a new login. Returns its token: 32 random bytes in base64url.
- `startLogin()` → called before a password check. Returns a function that does `create()`, or gives `undefined` when `endAll()` ran in the meantime.
- `find(token)` → the login of the token, or `undefined` for a missing, wrong or expired token.
- `hold(login, socket)` → binds a connection to the login. Returns a function that releases it. When `end` ended the login already, the connection is closed at once. After the 24-hour expiry, the 1-second check closes it.
- `end(login, keep?)` → ends the login and closes its connections at once, except the socket `keep`.
- `endAll()` → ends every login, closes their connections at once, and refuses the logins in progress. It does not wait for the clients.

## Rules and invariants

- the register closes connections only. It never stops a session.
- a login ends 24 hours after `create()`. Its use does not extend it.
- at the expiry its connections are closed within about 1 second, with no request needed. The check follows the clock, also after a sleep of the PC.
- the register keeps the SHA-256 of the token, never the token.
- one timer serves all the logins. It runs only while a login exists.

## Requirements served

- `plan-remote_access/REQ-31`, `plan-remote_access/REQ-32`, `plan-remote_access/REQ-38`, `plan-remote_access/REQ-39`, `plan-remote_access/REQ-40`
