---
module: sessions
component: ResumeSessionButton
type: UI component
---

# ResumeSessionButton

**Purpose** → "Resume session" inside an open ended session. It does the same as "Resume" of EndedEntryActions, with the same request.

## Contract

`useSessionResume(sessionId, onResumed)` → `{ busy, error, start, warning }`:
- `start()` → `POST /api/sessions/:id/resume` with body `{}`. While a request runs it does nothing.
  - `201` → `onResumed(id)` with the new id.
  - `409` `running_elsewhere` → `warning` holds the RunningElsewhereWarning. "Resume Anyway" sends `{ force: true }`; "Cancel" sends nothing.
  - `404` `session_not_found` → `error` "The session no longer exists.". `404` `folder_not_found` → "The project folder does not exist.". Any other failure → "Could not resume the session.".
- a new request clears `error`.

`ResumeSessionButton({ resume })` → the button "Resume session" (`.button-primary`). While the request runs it shows the Spinner, with `aria-busy="true"` and `aria-disabled="true"`: it keeps the focus.

## Rules and invariants

- The view decides when it shows: only for an ended session with `resumable`.

## Dependencies

- ResumeEndedSessionRoute, RunningElsewhereWarning (module history)
- ProgressIndicator, IconSet (module app)

## Requirements served

- `plan-unified_ui/REQ-52`
