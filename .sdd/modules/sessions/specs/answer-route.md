---
module: sessions
component: AnswerRoute
type: REST endpoint
---

# AnswerRoute

**Purpose** → sends the number of an option to a permission request, only while its list is still on the screen.

## Contract

- `registerAnswerRoute(app, { registry, tracker })` → registers the route below.
- `POST /api/sessions/:id/answer` → request: `{ list, option }`. `list` is the value of the open request that the page shows. `option` is the number of the option.
  - `204` → the digit went to the session as typed input. It counts as user input for the tracker.
  - `400` `{ error: "invalid_answer" }` → one of the two is missing or is not an integer.
  - `404` `{ error: "session_not_found" }` → no hosted session with this id.
  - `409` `{ error: "answer_not_offered" }` → nothing went to the session: it has ended, no permission is open, another list or none is on the screen, or the list has no such option.

## Rules and invariants

- The screen is read at that moment, after all the output received so far (`offersAnswer` of SessionStateTracker).

## Dependencies

- SessionRegistry, SessionStateTracker

## Requirements served

- `plan-unified_ui/REQ-67`, `plan-unified_ui/REQ-68`
