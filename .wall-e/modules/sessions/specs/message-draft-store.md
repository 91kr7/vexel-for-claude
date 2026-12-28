---
module: sessions
component: MessageDraftStore
type: frontend service
---

# MessageDraftStore

**Purpose** → the text that the user writes to each session, and its sending. It outlives the view, so a rotation or a return to the list loses nothing.

## Contract

- `get(sessionId) → { text, sending, problem? }` → empty text for a session with no draft.
- `write(sessionId, text)` → replaces the text and clears the problem. No effect while the draft is being sent.
- `send(sessionId) → Promise<boolean>` → sends the text to MessageRoute. `true` when it was sent.
  - empty text, white space only, or a send in progress → `false`, with no request.
  - sent → the draft becomes empty.
  - otherwise → the text stays, with a `problem`.
- `release(sessionId)` → removes a `held` problem and keeps the text.
- `onSendAnswer(listener) → unsubscribe` → `listener(sessionId, held)` after each send: `true` with a `held` problem, `false` when it was sent. A `failed` problem calls nothing.
- `subscribe(listener) → unsubscribe` → after each change.
- `pageMessageDraftStore()` → the one store of the page. `useMessageDraft(sessionId)` → its draft, as a React hook.

`problem` → `{ kind, text }`:

| Case | `kind` | `text` |
|------|--------|--------|
| `request_open` | `held` | "Claude is waiting for an answer. Answer first, then send your message." |
| either of the two `held` errors with `pasted` | `held` | "Claude asked for an answer before your message went out. Its text may already be in the terminal prompt." |
| `panel_open` | `held` | "Claude Code shows a list or a panel. Answer or close it in the terminal, then send your message." |
| `session_not_found` | `failed` | "The session no longer exists." |
| `session_ended` | `failed` | "The session has ended." |
| no connection | `failed` | "Cannot reach the PC. Your message is still here." |
| no answer in 10 s | `failed` | "The PC did not answer. Check the terminal before you send your message again." |
| any other answer | `failed` | "Could not send the message." |

## Rules and invariants

- A draft belongs to one session id and never goes to another one.
- The drafts live in the page only: a reload drops them.

## Dependencies

- MessageRoute

## Requirements served

- `plan-unified_ui/REQ-70`, `plan-unified_ui/REQ-71`, `plan-unified_ui/REQ-73`, `plan-unified_ui/REQ-74`, `plan-unified_ui/REQ-75`
