---
batch: use-without-browser-bars
feature: Use without the browser bars
closed_req: REQ-5, REQ-11, REQ-12, REQ-13, REQ-14, REQ-15, REQ-16
depends: installation
---

# Batch — Use without the browser bars

The browser bars gave the user a reload and showed the connection errors. The installed app gives them itself.

"The installed app" is Vexel opened from its icon on the phone. It is not the desktop app.

## What this batch builds

- **Installed app rule** (web frontend, remote area) → tells the styles and the components when the page runs in the installed app.
- **Reach check** (web frontend, remote area) → tells whether the PC answers.
- **Safe reload** (web frontend, remote area) → loads the page again only when the PC answers.
- **Unreachable message** (web frontend, remote area) → says that the PC cannot be reached, with "Try Again".
- **Reload button** (web frontend, remote area) → the visible control that starts the safe reload.

## Decisions

Gatekeeper decisions of 2026-12-25:

- **Reload.** The app checks that the PC answers before it loads the page again. No service worker.
- **Where the new controls appear.** Only in the installed app. A browser tab, the desktop app and the PC layout do not change.

Planner decisions:

- **Installed app rule.** The display mode is `standalone`, the main pointer is touch, and the access kind is not `local`. The login page uses the first two conditions, because it is always remote.
- **Reach check.**
  - It asks the address of AccessKindRoute, `GET /api/access-kind`. Any HTTP answer means that the PC answers, `401` included. So the login page can use it with no new open request.
  - No answer within 5 seconds is a failure.
  - In the installed app it runs every 10 seconds while the page is visible, and at once when the page becomes visible. The live connection alone is not enough: when the PC loses power, it can stay open for minutes.
  - Two failures in a row mean that the PC cannot be reached. One failure is common when the phone wakes up.
  - Checks never overlap.
- **Unreachable message.** "Cannot reach the PC." with the button "Try Again".
  - It covers the page, also over an open dialog, and respects the safe areas.
  - The page stays mounted under it, so the open session and typed text are kept.
  - It goes by itself when a check gets an answer.
- **"Try Again" and the reload button.** Both use the safe reload, and one failed check is enough here.
  - During the check the button shows that it is busy, and a second press does nothing.
  - The PC answers → the page loads again.
  - It does not → the message shows, or stays.
- **Place of the reload button.** Its accessible name is "Reload".
  - In the TopBar, next to the plan usage button. This covers the list view, and every view in landscape.
  - In the first row of the SessionHeader in the phone layout, where the TopBar is hidden. This covers hosted and external sessions.
  - On the login page.
  - It has a touch area of at least 44 px on its width, and it pushes no other control out of a 375 px screen.
- **Way back.** "Back to the List" already exists in the session view of the phone layout. In landscape the list is always on screen. Dialogs and side panels have their own close button. This batch keeps them and tests them.
- **Pull to reload.** The installed app turns off the pull gesture of Chrome that loads the page again, because it skips the check.
- **Login page.** It is a static page with its own script, and does not share code with the frontend. It gets a small version of the same behaviour, with the same texts. "Log In" with no answer from the PC also shows the message.
- **Landscape.** In the installed app, the page height follows the visible height also outside the phone layout. So the on-screen keyboard does not cover the terminal. The safe areas stay free in both orientations.
- **New version.** The remote pages are sent with `no-store`, so a reload takes the new version. An update restarts Vexel, so the login page shows first.

Tests:

- The e2e tests use the browser group, with a phone size and touch in chromium. No Electron test.
- Chromium in the tests has no real installed app, so the tests simulate the display mode.
- A test stops the remote listener, or blocks its answers, then checks the message, "Try Again" and the return. It also covers a PC that never answers, not only a refused connection.
- A test checks that the same phone page in a browser tab shows no reload button and no message.
- The existing layout tests of the PC and of the phone stay unchanged and green.
- The Android bars and the real keyboard are a manual check of the user.

## Interventions

| ID | Type | Where | What | REQ | Depends |
|----|------|-------|------|-----|---------|
| INT-1 | create | web frontend, remote area | Installed app rule of its decision, for styles and components. | REQ-5, REQ-12, REQ-14 | — |
| INT-2 | create | web frontend, remote area | Reach check of its decision. It stops when the page goes and does nothing outside the installed app. | REQ-14, REQ-15, REQ-16 | INT-1 |
| INT-3 | create | web frontend, remote area | Safe reload of decision "“Try Again” and the reload button". | REQ-12, REQ-13, REQ-15 | INT-2 |
| INT-4 | create | web frontend, remote area | Unreachable message of its decision. | REQ-14, REQ-15, REQ-16 | INT-2, INT-3 |
| INT-5 | create | web frontend, remote area | Reload button, shown only in the installed app. | REQ-12 | INT-1, INT-3 |
| INT-6 | modify | `src/web/TopBar.tsx`, `src/web/sessions/SessionHeader.tsx` | Show the reload button as decision "Place of the reload button" says. "Back to the List" stays visible next to it. | REQ-11, REQ-12 | INT-5 |
| INT-7 | modify | `src/web/AppLayout.tsx` | Run the reach check, and show the unreachable message over every view and dialog. | REQ-14 | INT-2, INT-4 |
| INT-8 | modify | `src/server/remote/login-page/` | Reload button, reach check and message of decision "Login page". The policy of the page does not change. | REQ-12, REQ-14, REQ-15, REQ-16 | — |
| INT-9 | modify | `src/web/visible-height.ts`, `src/web/phone-layout.css`, `src/web/styles.css` | Decisions "Landscape" and "Pull to reload", in the installed app only. | REQ-5 | INT-1 |
| INT-10 | modify | `src/web/remote/access-kind.ts` | Each request gets a limit of 5 seconds. Today a request with no answer blocks the next one, and the page would not recover. | REQ-16 | — |

The developer writes the specs of the new components and updates the specs of the modified ones and the indexes. The spec of TopBar says that the bar holds no other control: this rule gains the reload button of the installed app.

## Human acceptance

### Scenario: The PC goes off and comes back while the app is open

- REQ → REQ-14, REQ-16
- Given → the installed app shows an open session, and Vexel on the PC cannot be reached
- When → the PC can be reached again and the user presses "Try Again" on the message "Cannot reach the PC."
- Then → Vexel works again in the app, with the login page first if Vexel restarted

### Scenario: The PC is still off

- REQ → REQ-14, REQ-15
- Given → the installed app is open and the PC cannot be reached
- When → the user presses "Try Again"
- Then → the message "Cannot reach the PC." stays, with no error page of the browser

### Scenario: The user reloads from every screen

- REQ → REQ-12
- Given → the installed app shows the login page, the session list or an open session
- When → the user presses "Reload"
- Then → the page loads again inside the app

### Scenario: The user gets a new version

- REQ → REQ-13
- Given → the installed app is open, and Vexel on the PC was updated and started again
- When → the user presses "Reload" and logs in
- Then → the top bar shows the new version

### Scenario: The user goes back to the list

- REQ → REQ-11
- Given → a session is open in the installed app, with the phone in portrait
- When → the user presses "Back to the List"
- Then → the session list shows

### Scenario: The bars and the keyboard hide nothing

- REQ → REQ-5
- Given → a session is open in the installed app, with the phone in portrait or in landscape
- When → the user taps the terminal and types a message
- Then → the line where the user types stays visible above the keyboard
- And → no button is under the Android bars
