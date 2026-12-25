---
batch: login
feature: Login
closed_req: REQ-12, REQ-13, REQ-14, REQ-26, REQ-27, REQ-28, REQ-29, REQ-30, REQ-31, REQ-32, REQ-33, REQ-37
depends: certificate
---

# Batch — Login

The remote listener shows a login page. After the login it gives the Vexel page and its functions. The local client needs no login and does not change.

## What this batch builds

- **Login block** (backend, remote area) → counts the failed logins for each network address.
- **Login register** (backend, remote area) → keeps the valid remote logins in memory, with their expiry and their open connections.
- **Remote gate** (backend, remote area) → refuses every remote request without a valid login.
- **Login page and login routes** (remote area) → the page, the login action and the logout action.
- **Access kind** (backend route and page hook, remote area) → tells the page whether it is a local or a remote client.
- **Login end check** (web frontend, remote area) → brings the page to the login page when the login is over.

## Decisions

"Gatekeeper" marks a gatekeeper decision of 2026-12-25. The others are planner decisions.

- **Remote gate (gatekeeper).** One hook on the whole remote listener. It runs before every route, static file, WebSocket upgrade and the not-found handler, and before the body is read. Everything needs a valid login, except an explicit list of method and exact path: the login page, its own files, and the login action. A route added later is protected with no other change.
- **Refused request.** A page load → redirect to the login page. Anything else → `401` with no data. A WebSocket never opens.
- **Origin check (gatekeeper).** On the remote listener, every WebSocket upgrade and every request other than `GET` and `HEAD`, the login included, needs an `Origin` equal to `https://<public address>:<port>`. The port is left out when it is 443. A missing or different Origin → `403`.
- **Login token (gatekeeper).** 32 random bytes in the cookie `__Host-vexel-login`, `HttpOnly`, `Secure`, `SameSite=Strict`, `Path=/`. The register keeps only its SHA-256, in memory. The token is never in an address, a log or a response body.
- **End of a login.** The expiry of REQ-31, a logout or a restart of Vexel. The register closes the open connections of that login at once, live streams included. It binds each WebSocket upgrade to its login at the gate, so a new live stream is covered too.
- **Password check (gatekeeper).** Every attempt runs one `scrypt` check, also with an unknown username. Username and hash are compared in constant time. One check runs at a time, and at most 10 wait. A further attempt gets "Too many attempts. Try again later." at once.
- **Login block (gatekeeper).** The rule of REQ-29. The key is the IPv4 address, or the /64 network of an IPv6 address. An IPv4 address written in IPv6 form counts as IPv4.
  - An attempt counts before its password check starts, so parallel attempts cannot pass the limit. A successful login clears the count of its address.
  - A blocked address gets `429` and "Too many attempts. Try again later.", with no password check.
  - The register of addresses is bounded to 10,000 entries. The oldest entry leaves first.
  - The peer address only counts attempts. It never decides whether a request is local.
- **Login page.** A self-contained page with its own files, so the list of the gate stays short. It has "Username", "Password" and "Log In", with the autofill hints of iOS. Its fields use 16 px text, so iOS does not zoom, and it fits a phone in portrait. The generic error is "Wrong username or password.". It shows no version, folder or session name.
- **Login request.** At most 4 KB. The body is never logged.
- **Response headers.** Every remote answer forbids framing. API answers and the login page are not cached.
- **Application routes.** One function registers the routes of the application. The server calls it for the local listener and for each new remote listener, with the same shared services, so both see the same sessions.
- **Local only (gatekeeper).** HookEventRoute, the health check, the remote access settings routes and the certificate file route are registered on the local listener only. On the remote listener they do not exist.
- **Access kind.** Each listener answers with its own fixed value, `local` or `remote`. The page uses it only to show or hide controls. The protection is in the backend.
- **Section on the remote client.** The menu item "Remote access" is absent. While the access kind is not known, the item is absent too.
- **Logout.** "Log Out" in the navigation rail, above "Settings", in the remote client only. The page then shows the login page.
- **Login end on the page.** When the live session list loses its connection, the page asks for its access kind. A `401` → the login page. No answer → the page keeps trying, as today.
- **Tests.**
  - One test lists every route registered on the remote listener and checks that each one refuses a request with no login, with a wrong token and with an expired token. It fails for a new route that is open.
  - A request with a false `Host`, `Origin`, `X-Forwarded-For` or `Forwarded` header stays remote.
  - The settings routes and the hook route are refused also after login.
  - Every rule of LocalAccessGuard gives the same result on the local listener while remote access is on (REQ-37).
  - A flood of logins runs while the local client lists and drives a session.
  - The time of the block and of the expiry comes from a clock that the test sets.
  - `AI_CLIENT_DATA_DIR`, free ports and `AI_CLIENT_REMOTE_HOST=127.0.0.1`, with an own server that the test stops by its PID.

## Interventions

| ID | Type | Where | What | REQ | Depends |
|----|------|-------|------|-----|---------|
| INT-1 | create | backend, remote area | Login block of decision "Login block". In memory only. | REQ-29, REQ-30 | — |
| INT-2 | create | backend, remote area | Login register: creates, finds and ends logins, with the 24-hour expiry and the open connections of each. Decisions "Login token" and "End of a login". | REQ-31, REQ-32 | — |
| INT-3 | modify | the password hash (backend, remote area) | Add the check of a username and password, with the constant time and the bounded queue of decision "Password check". | REQ-26, REQ-28, REQ-30 | — |
| INT-4 | create | backend, remote area | Remote gate: replaces the full refusal of the remote listener. Decisions "Remote gate", "Refused request", "Origin check" and "Response headers". | REQ-12, REQ-14, REQ-27, REQ-31 | INT-2 |
| INT-5 | create | remote area, backend and web frontend | Login page, login action and logout action, on the remote listener only. | REQ-26, REQ-27, REQ-28, REQ-29, REQ-32 | INT-1, INT-2, INT-3, INT-4 |
| INT-6 | modify | `src/server/main.ts` | Move the registration of the application routes and static files into one function. Call it for the local and the remote listener. Keep the routes of decision "Local only" out of the remote one, and LocalAccessGuard on the local one only. | REQ-12, REQ-26, REQ-33, REQ-37 | INT-4 |
| INT-7 | create | remote area, backend and web frontend | Access kind: a route with the fixed value of its listener, and a page hook that reads it once. | REQ-13, REQ-14 | INT-6 |
| INT-8 | modify | `src/web/settings/SettingsDialog.tsx` | Show the "Remote access" item only when the access kind is `local`. | REQ-13 | INT-7 |
| INT-9 | modify | `src/web/NavigationRail.tsx` | Add "Log Out" of decision "Logout", with its tooltip, only when the access kind is `remote`. | REQ-32 | INT-5, INT-7 |
| INT-10 | create | web frontend, remote area | Login end check of decision "Login end on the page", mounted in `src/web/AppLayout.tsx`. It does nothing in the local client. | REQ-31 | INT-7 |
| INT-11 | modify | `README.md` | Correct the "Local only" point: local by default, with no login on the PC, and optional remote access with encryption and login. | REQ-33 | INT-6 |

The developer writes the specs of the new components and updates the specs of Server, HookEventRoute, SettingsDialog, NavigationRail and AppLayout, and the indexes.

## Human acceptance

### Scenario: The user logs in from the iPhone

- REQ → REQ-26, REQ-27
- Given → remote access is active, the iPhone trusts the certificate, and no login was made
- When → the user opens the address in Safari and logs in with the right username and password
- Then → before the login only the login page shows, and after it the session list of the PC shows

### Scenario: A wrong login says nothing about the wrong field

- REQ → REQ-28
- Given → the login page is open on the iPhone
- When → the user logs in once with a wrong username and once with a wrong password
- Then → both times the page shows "Wrong username or password."

### Scenario: Repeated failed logins are blocked

- REQ → REQ-29, REQ-30, REQ-33
- Given → the login failed 5 times on the iPhone within 15 minutes
- When → the user logs in with the right username and password
- Then → the page shows "Too many attempts. Try again later."
- And → Vexel on the PC works with no login

### Scenario: The remote client cannot see or change the remote access settings

- REQ → REQ-12, REQ-13, REQ-14
- Given → the user is logged in from the iPhone, through the router
- When → the user opens the settings, then opens `/api/remote-access/settings` at the same address
- Then → the settings have no "Remote access" item, and the address gives no settings

### Scenario: Local use keeps its rules

- REQ → REQ-33, REQ-37
- Given → remote access is active
- When → the user opens Vexel on the PC at its local address
- Then → Vexel works as before, with no login
- And → a page of another local site still cannot use Vexel

### Scenario: The user logs out

- REQ → REQ-32
- Given → the user is logged in from the iPhone
- When → the user taps "Log Out"
- Then → the login page shows, and going back in Safari shows no session

### Scenario: The login expires

- REQ → REQ-31
- Given → the user logged in from the iPhone 24 hours ago, and the page is open
- When → the user looks at the page
- Then → the login page shows
