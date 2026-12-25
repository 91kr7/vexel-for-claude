---
module: remote
component: InstalledApp
type: frontend service
---

# InstalledApp

**Purpose** → the one rule that says when the page runs in the app installed on the phone, for the components and for the styles.

## Contract

- `INSTALLED_APP_QUERY` → `(display-mode: standalone) and (pointer: coarse)`.
- `useInstalledAppRule(kind) → boolean` → React hook, used once, by AppLayout. The rule is true while the window matches the query and `kind` is not `local`. `null` counts as not `local`, so the rule also works while the PC does not answer. It follows each change of the window and of `kind`.
- `useInstalledApp() → boolean` → React hook: the same value. A server render gives `false`.
- `isInstalledApp() → boolean` → the value now.
- `data-installed-app` on the root element while the rule is true, for the styles. Else the attribute is absent.

Styles of the installed app wider than 600 px. The layout is the one of the PC, with these changes:
- the page has the visible height. The safe areas stay free on the four sides, also around the dialogs, the notices and the plan usage popover. With the on-screen keyboard open the bottom one is 0.
- the pull gesture does not load the page again.
- the toast shows under the top bar.
- the terminal follows the rule of SessionView (module sessions) for the installed app.
- a dialog stays above the keyboard, and its content scrolls.
- with the keyboard open the snackbar, the session header and the session footer hide.

## Rules and invariants

- no AppLayout on the page, or no `matchMedia` → `false`.
- a browser tab, the desktop app and the local client → `false`.
- the login page writes the same query in its script and in its style. The copies must stay the same.

## Dependencies

- useAccessKind (`AccessKind`)
- PhoneLayout, VisibleHeight, WebEntry (module app)

## Requirements served

- `plan-android_install/REQ-5`, `plan-android_install/REQ-12`, `plan-android_install/REQ-14`
