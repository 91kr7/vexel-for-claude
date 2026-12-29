---
module: app
component: NeedsInputSnackbar
type: UI component
---

# NeedsInputSnackbar

**Purpose** → the amber notice in the window when a session that is not open needs input, with a button that opens it.

## Contract

`markOpened(opened, requests, openSessionId) → ReadonlySet<number>` → the arrivals of the requests that the user has opened.
- it adds the arrival of the request of the open session. With nothing to add, it gives the same set.

`latestUnopenedRequest(requests, sessions, opened) → { session, arrival } | undefined` → the request that the snackbar shows:

```
requests, from the latest to the earliest arrival
  → the first one whose session is in the list, is in needs_input, and whose arrival is not in opened
none → undefined
```

`useNeedsInputSnackbar(sessions, requests, openSessionId) → { session, arrival } | undefined` → React hook: the two rules on the live list. `requests` comes from the RequestFollower.

`NeedsInputSnackbar` props:
- `request` → the result of the hook. `undefined` → no snackbar.
- `onOpen(sessionId)` → called by the button.

Description:
- a `role="status"` region that is always on the page, also when it is empty. The snackbar shows inside it.
- the snackbar is a box on the popup glass (`.vx-popup-glass`) with the amber tint `--waiting-glass-bg`, an amber border and a 6 px amber band at its left side.

Shows:
- a decorative bell.
- "<project> needs your input". "<project>" is the last segment of the session folder, in bold.
- under it, the text of the request (RequestText), only for a hosted session whose request is known (`isRequestKnown`). One line, cut with "…".
- a primary button → "Reply" for a hosted session, "Open" for an external one.

Place:
- on the PC → above the session footer, at the right side of the main area, whatever the main area shows. It is 370 px wide, and never wider than the window minus 40 px. A long project name wraps.
- in the phone layout → a row at the top of the page (AppLayout). Each text is one line, cut with "…". The button is 44 px high. The row ends above the place of the ShortMessageToast.
- above the page (z-index 50) and below the dialogs.

Actions:
- the button → `onOpen(session.id)` with the session that the snackbar shows.
- a double click on the button opens only the first session, also when the snackbar of another one takes its place at once.

Assistive technology:
- each new request is announced, also when its text is the same as before.
- the snackbar never takes the focus.

Motion (MotionTokens):
- on open → it slides up a few pixels from below on the spring curve while it fades in. The button works from the first frame of the effect.
- leaving (`useLeaving()` of ExitPresence is `true`) → the reverse: it slides down while it fades out. The leaving snackbar:
  - takes no pointer input: clicks reach the page below;
  - its button does nothing;
  - is hidden from assistive technologies (`aria-hidden`).
- reduced motion → no slide and no fade: it appears and goes at once.
- another request takes its place → the content changes, with no new enter effect. The focus stays on the button if it was there.

## Rules and invariants

- One snackbar at a time.
- It has no time limit.
- A request counts as opened when its session is open, also if the session was already open when the request arrived. Its snackbar does not come back when the user leaves the session with no answer.
- A session that waits when the page loads has no snackbar until its next request (RequestFollower).
- Its text reaches 4.5:1 in the three themes over a terminal full of text.
- It may cover the corner of the terminal. The terminal does not resize for it.

## Dependencies

- LiveSessionStore (`SessionSummary`), RequestFollower (`ArrivedRequest`), RequestText (module sessions)
- WebEntry (`.vx-surface-2`, `.vx-popup-glass`, `.button-primary`), ThemeTokens
- MotionTokens, ExitPresence

## Requirements served

- `plan-claude_sessions_client-ui_redesign-material3_mock/REQ-13`
- `plan-claude_sessions_client-ui_redesign-material3_mock/REQ-15`
- `plan-claude_sessions_client-ui_redesign-material3_mock-studio_dark/REQ-41`, `plan-claude_sessions_client-ui_redesign-material3_mock-studio_dark/REQ-42`
- `plan-claude_sessions_client-ui_redesign-material3_mock-studio_dark-english_ui/REQ-3`, `plan-claude_sessions_client-ui_redesign-material3_mock-studio_dark-english_ui/REQ-5`
- `plan-dark_blue_theme/REQ-3`
- `plan-ui_transitions/REQ-3`, `plan-ui_transitions/REQ-4`, `plan-ui_transitions/REQ-26`, `plan-ui_transitions/REQ-28`
- `plan-popup_glass/REQ-3`, `plan-popup_glass/REQ-10`
- `plan-unified_ui/REQ-7`
- `plan-needs_input_signal/REQ-17`, `plan-needs_input_signal/REQ-18`, `plan-needs_input_signal/REQ-20`, `plan-needs_input_signal/REQ-21`, `plan-needs_input_signal/REQ-22`, `plan-needs_input_signal/REQ-23`, `plan-needs_input_signal/REQ-24`, `plan-needs_input_signal/REQ-25`, `plan-needs_input_signal/REQ-26`, `plan-needs_input_signal/REQ-27`, `plan-needs_input_signal/REQ-28`, `plan-needs_input_signal/REQ-29`, `plan-needs_input_signal/REQ-30`
