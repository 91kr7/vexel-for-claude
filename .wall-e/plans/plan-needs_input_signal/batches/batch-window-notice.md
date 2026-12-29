---
batch: window-notice
feature: Notice in the window
closed_req: [REQ-17, REQ-18, REQ-19, REQ-20, REQ-21, REQ-22, REQ-23, REQ-24, REQ-25, REQ-26, REQ-27, REQ-28, REQ-29, REQ-30]
depends: [request-text, session-card-state]
---

# Batch — Notice in the window

Requirements → `../requirements.md`. Open the mock first, in `.wall-e/mockups/needs_input_signal/`:
- `mock.html`, look "Proposta" → "Simula una richiesta di input" shows the notice. The comment "PROPOSAL 3" holds the sizes, the colours and the place.
- `proposal.png`, `proposal-light.png` → the look in Dark Blue and in Light.

Two things differ from the mock. The notice keeps the popup glass, with the amber tint, border and band of the mock. And an earlier notice comes back after the latest one goes (REQ-22).

"The notice" is the component NeedsInputSnackbar. NewerVersionNotice is a different thing and does not change.

The two earlier batches give:
- the request text of a hosted session (batch request-text);
- the request follower, with the requests that arrived since the page loaded, in order (batch session-card-state).

## Interventions

| ID | Type | Where | What | REQ | Depends |
|----|------|-------|------|-----|---------|
| INT-1 | modify | `src/web/NeedsInputSnackbar.tsx` | The rule that picks the session: the latest request that still waits and that the user has not opened. It takes the requests from the request follower. | REQ-20, REQ-21, REQ-22, REQ-23 | — |
| INT-2 | modify | `src/web/NeedsInputSnackbar.tsx` | The content: icon, project name, request text when known, "Reply" or "Open". Assistive technology announces each new notice, and the focus stays where it is. | REQ-17, REQ-18, REQ-25, REQ-26, REQ-27 | INT-1 |
| INT-3 | modify | `src/web/AppLayout.tsx` | The notice gets the requests of the page and the open session. It shows whatever list shows, and never changes the list. | REQ-19, REQ-23, REQ-27 | INT-1 |
| INT-4 | modify | `src/web/styles.css`, `src/web/theme/tokens.css`, `src/web/theme/windows11.css` | The amber glass, the band and the button of the notice, its place above the session footer, and the short message above it. | REQ-17, REQ-24, REQ-25, REQ-26, REQ-28, REQ-30 | INT-2 |
| INT-5 | modify | `src/web/phone-layout.css` | The new look in the row at the top of the page, where the notice covers nothing. The short message stays clear of it. | REQ-24, REQ-29, REQ-30 | INT-4 |

## Points to watch

Which session:
- The time of a request is its arrival in the page. `lastActivity` also changes when the user types, so it does not give the order.
- A session that was open when its request arrived counts as opened for that request.
- If the user opens a waiting session and leaves it with no answer, its notice does not come back for that request.
- When the notice of one session takes the place of another, the button must open the session that the notice shows.

Assistive technology:
- A status box that appears together with its text is often not announced. The announcing element should be on the page before the text.
- A second request of the same session can have the same text. It must be announced too.
- The leaving notice stays hidden from assistive technology and takes no click, as today.

Look:
- The text colours of the popup glass are tuned for a neutral glass. The amber tint changes the result, so check the contrast again over dense terminal text, in the three themes.
- At a width of 1280 px, a long project name wraps and the notice stays inside the window, as today. The request text is one line, cut with an ellipsis.
- The short message already sits above the notice through a CSS anchor. The notice is now taller and higher.

Phone and installed app:
- The notice is hidden while the on-screen keyboard is open, as today.
- The button keeps a touch area 44 px high.
- The short message has a fixed place, 60 px from the top. A taller notice can go under it.
- `src/web/styles.css` has rules of its own for the notice and the short message in the installed app at every width.

## Notes for the tester

These tests change by design, because the button of a hosted session is now "Reply" and the notice has more text:
- `e2e/page-frame.spec.ts` → the group "needs-input snackbar".
- `e2e/popover-transitions.spec.ts` → the test on "Open" while the notice slides in.
- `src/web/NeedsInputSnackbar.test.tsx`, `src/web/popover-motion.test.tsx`.

These tests must keep passing, with a change only in how they find the button or the text:
- `e2e/hosted-session.spec.ts`, `e2e/external-session.spec.ts` → the notice stays inside the window.
- `e2e/window-frame.spec.ts` → the short message above the notice (REQ-30).
- `e2e/phone-screen.spec.ts` → the notice covers nothing (REQ-29).
- `e2e/list-hidden.spec.ts` → the notice shows with the list hidden (REQ-19).
- `e2e/light-theme.spec.ts` → contrast.

Limits:
- No test on colours, sizes or place in pixels. The gatekeeper compares screenshots with the mock.
- This batch is the last of the plan. The closing run is the whole unit suite, then the complete browser e2e suite, then the build. At most 4 Vitest workers and 3 Playwright workers.
- The Electron group does not run. Only the human starts it.

## Human acceptance

### Scenario: The user answers a waiting session from the notice, with the list hidden

- REQ → REQ-17, REQ-18, REQ-19
- Given → the list is hidden, and a session in Vexel that is not open asks a question
- When → the user presses "Reply" in the amber notice, which shows the project name, "needs your input" and "Claude has a question"
- Then → that session opens and the notice goes
- And → the list stays hidden

### Scenario: The notice waits for the user

- REQ → REQ-20, REQ-25
- Given → the notice shows while the user types in the open session
- When → the user goes on typing for some minutes
- Then → the text goes to the terminal, and the notice is still there

### Scenario: Two sessions wait

- REQ → REQ-21, REQ-22
- Given → two sessions that are not open ask for input, one after the other
- When → the user opens the second one from its notice
- Then → the notice of the first session shows

### Scenario: The open session has no notice

- REQ → REQ-23
- Given → a session is open and works
- When → Claude asks for something in it
- Then → no notice shows

### Scenario: A session in another terminal needs input

- REQ → REQ-17, REQ-18
- Given → a session runs in another terminal and is not open
- When → it starts to need input
- Then → the notice says only that the project needs input, and its button is "Open"

### Scenario: The user works with the keyboard and a screen reader

- REQ → REQ-26, REQ-27
- Given → the screen reader has announced the notice
- When → the user moves to its button with Tab and presses Enter
- Then → the button showed a visible focus, and the session opens

### Scenario: The notice is easy to read over a busy terminal

- REQ → REQ-24, REQ-28, REQ-30
- Given → reduced motion is on, in any theme, and the terminal is full of text
- And → the short message "No session needs input" shows
- When → a session that is not open starts to need input
- Then → the notice shows with no movement and is easy to read
- And → the notice and the short message do not cover each other

### Scenario: The notice on the phone

- REQ → REQ-29
- Given → the user has a session open on the phone
- When → another session starts to need input
- Then → the amber notice shows at the top of the page, and the message field, the key row and the bottom bar stay free
