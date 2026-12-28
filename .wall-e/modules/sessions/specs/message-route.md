---
module: sessions
component: MessageRoute
type: REST endpoint
---

# MessageRoute

**Purpose** → sends one message to a hosted session, or refuses it when it could answer a request of Claude.

## Contract

- `registerMessageRoute(app, { registry, tracker })` → registers the route below.
- `POST /api/sessions/:id/message` → request: `{ text }`
  - `204` → sent: the text went to the session as a paste, then Enter.
  - `400` `{ error: "invalid_message" }` → `text` is missing or is not a string.
  - `400` `{ error: "empty_message" }` → nothing but white space. Nothing goes to the session.
  - `404` `{ error: "session_not_found" }` → no hosted session with this id. An external session gives this too.
  - `409` `{ error: "session_ended" }` → the process has ended.
  - `409` `{ error: "request_open" }` → Claude waits for an answer. Nothing went to the session.
  - `409` `{ error: "panel_open" }` → no open request, but the screen shows a list or a panel of Claude Code, e.g. `/help` or the folder trust question. Nothing went to the session.
  - `409` with `pasted: true` beside one of these two errors → it opened after the paste. Enter was not sent, so nothing was answered. The text can already be in the prompt.

## Rules and invariants

- sendHoldOf decides the refusal: `request` gives `request_open`, `panel` gives `panel_open`.
- After a refusal the tracker looks at the screen (`lookAtScreen`), so a panel that the pages do not know reaches them.
- The tracker's open request and the screen (showsAnswerList) are both read twice: before the paste, and right before Enter. Enter follows the paste after 300 ms.
- The screen is read after all the output received so far. It covers a request whose hook event has not arrived: the list shows up to 60 ms before that event.
- Two messages for one session go out one after the other, never mixed.
- Control characters leave the text, line ends and tabs excepted. So the text cannot end its own paste.
- The text is added to what the prompt already holds.
- A sent message is user input for the tracker.
- The route changes no terminal size. The page sends its size after a sent message (SessionView).

## Seen on the real Claude Code

Version 2.1.358, 2026-12-26. Each message arrived once and whole:
- a text that starts with "1", several lines, 2,000 characters, a slash command, and a text that ends with a file name after "@".
- a message sent while Claude works waits in the queue of Claude Code and runs after the turn.
- a text left in the prompt goes out before the message, with nothing between them.
- Enter right after the paste, with no delay, also worked. The 300 ms stay for the second check.

## Dependencies

- SessionRegistry, SessionStateTracker, sendHoldOf

## Requirements served

- `plan-unified_ui/REQ-69`, `plan-unified_ui/REQ-70`, `plan-unified_ui/REQ-71`, `plan-unified_ui/REQ-72`, `plan-unified_ui/REQ-73`, `plan-unified_ui/REQ-75`
