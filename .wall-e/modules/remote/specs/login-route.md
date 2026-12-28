---
module: remote
component: LoginRoute
type: REST endpoint
---

# LoginRoute

**Purpose** → the login page, the login action and the logout action of the remote listener.

## Contract

- `LOGIN_OPEN_ROUTES` → the requests that need no login: `GET /login`, `GET /login.css`, `GET /login.js`, `POST /api/login`.
- `GET /login`, `/login.css`, `/login.js` → `200`, the login page and its own files.
- `POST /api/login`, JSON `{ username, password }` →
  - `204` → right username and password. Sets the cookie `__Host-vexel-login` with `HttpOnly`, `Secure`, `SameSite=Strict`, `Path=/` and `Max-Age=86400`, and clears the attempts of the address.
  - `401` → `{ error: "wrong_credentials" }`, the same for a wrong username, a wrong password, and a login in progress when LoginRegister ended all the logins. The new values do not matter: the user logs in again.
  - `429` → `{ error: "too_many_attempts" }`, with no password check: the address is blocked, or the queue of the checks is full. A full queue does not count as an attempt.
  - `400` → `{ error: "invalid_body" }` for another body. `413` or `415` with the same error for a body over 4 KB or of another type. These are not attempts.
  - `500` → `{ error: "login_failed" }` when the check cannot run.
- `POST /api/logout`, no body, with a login → `204`. Ends the login, removes the cookie, and closes the connections of the login. The connection of this request closes after the answer.

Login page:
- fields "Username" and "Password" and the button "Log In", with the autofill hints of iOS. It fits a phone in portrait. The fields have 16 px text. The page has the dark colours and the shapes of ThemeTokens (module app), with the system font.
- with touch as main pointer, it declares as `theme-color` the colour seen at its top edge, the soft light included: one opaque colour, `#101924`, near the middle of the values along that edge. A change of the page background changes it too. The zoom gesture does not enlarge it.
- `204` → opens `/` in place of the login page.
- `401` → "Wrong username or password."
- `429` → "Too many attempts. Try again later."
- another answer or no answer → "Could not log in. Try again."
- during a request a second press does nothing.
- in the installed app, by INSTALLED_APP_QUERY alone (the page is always remote):
  - the button "Reload", 44 × 44 px, beside the title. The pull gesture does not load the page again.
  - the page checks the PC with the rules and times of ReachCheck. When the PC cannot be reached, the message "Cannot reach the PC." with "Try Again" covers the page, with the rules of UnreachableMessage.
  - "Reload" and "Try Again" follow useSafeReload. While busy they have `aria-busy` and `aria-disabled`.
  - "Log In" with no answer within 5 seconds, or with a network error → the message, in place of "Could not log in. Try again." The typed text stays.
- elsewhere → no "Reload", no check, no message and no time limit for "Log In".
- with no script, the form never puts the values in the address.
- it declares the manifest of InstallInformation, so Chrome on Android can install Vexel before the login.
- it shows no version, folder or session name. It loads nothing from another site: its policy allows only its own script, style, manifest, images and requests.

## Rules and invariants

- registered on the remote listener only.
- the address of the attempt is the peer address of the connection. No header changes it.
- the cookie lasts as long as a login of LoginRegister (`LOGIN_MS`), so it survives a restart of the browser. LoginRegister alone decides the expiry.
- the token is only in the cookie. No answer and no log holds the token or a part of the body.

## Dependencies

- AccessKindRoute (the check of the page), InstalledApp, ReachCheck, useSafeReload and UnreachableMessage (same behaviour, no shared code)
- RemoteGate (`loginTokenOf`), InstallInformation, LoginBlock, LoginRegister, PasswordHash (`CredentialCheck`)

## Requirements served

- `plan-remote_access/REQ-26`, `plan-remote_access/REQ-27`, `plan-remote_access/REQ-28`, `plan-remote_access/REQ-29`, `plan-remote_access/REQ-32`, `plan-remote_access/REQ-38`, `plan-remote_access/REQ-39`
- `plan-android_install/REQ-1`, `plan-android_install/REQ-12` to `plan-android_install/REQ-16`, `plan-android_install/REQ-18`, `plan-android_install/REQ-19`
- `plan-unified_ui/REQ-7`, `plan-unified_ui/REQ-94`, `plan-unified_ui/REQ-97`
