---
module: sessions
component: SessionStateTracker
type: backend service
---

# SessionStateTracker

**Purpose** → keeps state, label and last activity of every hosted session, and tells its listeners about each change and each removal.

## Contract

- `new SessionStateTracker(options?)` → `options.now` gives the current time. Default: the system clock. `options.names` → the SessionNameStore. Default: none, so no names. `options.favorites` → the SessionFavoriteStore. Default: none, so no favorites.
- `track(session)` → `session` is `{ id, cwd, onExit(listener), resumedFrom?, answerList?(), showsAnswerList?(), onScreenChange?(listener) }` (a registry Session fits).
  - adds the session: state `idle`, label = last segment of `cwd`, last activity = now.
  - `resumedFrom` given → Claude Code session id = `resumedFrom.sessionId`. When `resumedFrom.firstUserMessage` gives a non-empty label (label rule below), that is the label and it is final.
  - notifies the new summary.
  - when the session process exits → state `ended`, last activity = now, notified.
- `applyHookEvent(id, event) → boolean` → `false` when the id is unknown, `true` otherwise (also when the event changes nothing).
- `applyUserInput(id, data)` → user input typed in the session (see rules).
- `offersAnswer(id, list, option) → boolean` → whether that list of an open permission is still the one on the screen, and has that option. It reads the screen now.
- `lookAtScreen(id)` → brings the open panel up to date with the screen (rule below). It also runs after each screen change of the session.
- `get(id) → SessionSummary | undefined`.
- `waitingDetail(id) → WaitingDetail | undefined` → a copy of the waiting detail of the session (rule below). `undefined` when the id is unknown or no detail is known.
- `claudeSessionId(id) → string | undefined` → the Claude Code session id of the session (rule below). `undefined` when the id is unknown or no Claude Code session id is known yet.
- `liveClaudeSessionIds() → Set<string>` → the Claude Code session ids of the tracked sessions that have not ended. A session with no known id adds nothing.
- `list() → SessionSummary[]` → every tracked session, in start order, ended ones included.
- `dismiss(id) → boolean` → removes an ended session.
  - `true` → the session was `ended`. It leaves `get`, `list` and `claudeSessionId`, and each removal listener gets its id.
  - `false` → unknown id, or a session that has not ended. Nothing changes and no listener is called.
  - it notifies no change listener. It reads and writes no Claude Code file.
- `onChange(listener) → unsubscribe` → `listener(summary, cause)` after every change.
- `onRemove(listener) → unsubscribe` → `listener(id)` after every `dismiss` that removes a session.

`ChangeCause` → what caused the change:

- `{ type: "track" }` → `track(session)`.
- `{ type: "hook", hookEventName }` → `applyHookEvent`, with the `hook_event_name` of the event.
- `{ type: "input" }` → `applyUserInput`.
- `{ type: "request" }` → the open request closed because its list of answers left the screen, or a permission shows another list (rules below).
- `{ type: "panel" }` → the open panel appeared or went.
- `{ type: "exit" }` → the session process exited.
- `{ type: "name" }` → the label changed because of a name (rules below).
- `{ type: "favorite" }` → the favorite mark changed (rules below).

`SessionSummary` → `{ id, folder, label, state, lastActivity, waitingTool?, requestKind?, requestMark?, openRequest?, openPanel?, resumable?, favorite? }`.

- `folder` → the session `cwd`.
- `state` → `working` | `needs_input` | `idle` | `ended`.
- `lastActivity` → ISO-8601 UTC string.
- `waitingTool` → the tool that waits for permission. Present only in `needs_input`, and only when known (rule below).
- `requestKind` → what the session waits for: `permission` or `question`. Present only in `needs_input`, and only when known (rule below).
- `requestMark` → a number that changes with each new request, and only then (rule below). Present in `needs_input`, absent otherwise. It never follows the `list` of `openRequest`.
- `openRequest` → `{ kind, list, options }`: Claude asks something and has no answer yet (rules below). Absent otherwise. `kind` is `permission` or `question`.
- `openPanel` → `true` while sendHoldOf gives `panel` (rules below). Absent otherwise, so never beside `openRequest`.
- `resumable` → `true` when the session has a saved conversation: it was tracked with `resumedFrom.sessionId`, or it got a `UserPromptSubmit` before it ended. Otherwise the field is absent. Once set, it stays.
- `favorite` → `true` when SessionFavoriteStore has the name key of the session. Otherwise the field is absent.

Hook event → state (`event.hook_event_name`):

```
UserPromptSubmit                                  → working
PreToolUse,  tool_name = "AskUserQuestion"         → needs_input
PreToolUse,  any other tool_name                   → working
PostToolUse                                       → working
PermissionRequest                                 → needs_input
Notification, notification_type permission_prompt → needs_input
Notification, notification_type elicitation_dialog → needs_input
Notification, notification_type idle_prompt       → idle
Stop                                              → idle
any other event or notification_type              → no change at all
```

## Rules and invariants

- An event that maps to a state sets that state and last activity = now, and notifies. This holds also when the state does not change.
- `idle_prompt` is only a correction. It does not touch last activity. When the session is already idle, it changes nothing and notifies nothing.
- Default label: the first `UserPromptSubmit` with a non-empty `prompt` sets it. Whitespace runs become one space, the ends are trimmed, and the first 80 characters are kept. After that the default label never changes.
- Name key of a session → its Claude Code session id, else its hosted id.
- `label` → the name of the name key in SessionNameStore when it has one, else the default label. This holds for `track`, `get`, `list` and every notification.
- A name change of a key → each tracked session with that name key whose label changes is notified with `{ type: "name" }`. Ended sessions too.
- When the Claude Code session id is set or changes, the name of the old name key moves to the new one (SessionNameStore `move`). When the label then changes (the new key already had a name), it notifies `{ type: "name" }`.
- `favorite` follows the name key. This holds for `track`, `get`, `list` and every notification.
- A favorite change of a key → each tracked session with that name key whose `favorite` changes is notified with `{ type: "favorite" }`. Ended sessions too. State and last activity stay as they are.
- When the Claude Code session id is set or changes, the favorite mark of the old name key moves to the new one (SessionFavoriteStore `move`). When `favorite` then changes, it notifies `{ type: "favorite" }`.
- User input → last activity = now, notified. When `data` is exactly `\x1b` (Esc) or `\x03` (Ctrl+C) and the state is `working` or `needs_input`, the state becomes `idle`. Longer input that starts with `\x1b` (an arrow key) is not an interrupt.
- Claude Code session id: each hook event with a non-empty string `session_id` sets it, the last one wins. This holds for every event, also one that changes no state. It notifies nothing.
- Waiting tool:

  ```
  PreToolUse with a non-empty tool_name             → remembered as the last PreToolUse tool (no notification by itself)
  PermissionRequest with a non-empty tool_name      → waitingTool = that tool_name
  Notification permission_prompt                    → waitingTool kept if already set, else the last PreToolUse tool, else none
  any other event that keeps needs_input            → waitingTool unchanged
  the state leaves needs_input (event, input, exit) → waitingTool removed
  ```

  A PreToolUse of AskUserQuestion or an `elicitation_dialog` gives no waiting tool.
- Request kind. It lasts as long as the state, also after the open request closes:

  ```
  PreToolUse of AskUserQuestion                     → question
  PermissionRequest with a non-empty tool_name      → question for AskUserQuestion, else permission
  Notification elicitation_dialog                   → question
  Notification permission_prompt                    → kept if already set, else from the waiting tool: question for AskUserQuestion, permission for another tool, none without a tool
  any other event that keeps needs_input            → unchanged
  the state leaves needs_input (event, input, exit) → removed
  ```
- Request mark. Two different requests of a session never share a mark:

  ```
  PreToolUse of AskUserQuestion           → new request
  PermissionRequest of AskUserQuestion    → the question of the PreToolUse before it; new request when there was none
  any other PermissionRequest             → new request, also when the state is already needs_input
  Notification elicitation_dialog         → new request
  Notification permission_prompt          → the last request; new request when none came since the last PreToolUse or UserPromptSubmit
  any other event                         → no new request
  ```
  - a PreToolUse while a list of answers is on the screen comes from a subagent: a later `permission_prompt` still speaks of the last request.
  - an event that brings the session back to `needs_input` for the same request gives the same mark again.
- Waiting detail (`waitingDetailOf`), kept next to the waiting tool and never in the summary:

  ```
  PreToolUse with a non-empty tool_name             → its detail remembered as the last PreToolUse detail (none included)
  PreToolUse of AskUserQuestion                     → waiting detail = that detail (its questions)
  PermissionRequest with a non-empty tool_name      → waiting detail = its detail, or none
  Notification permission_prompt                    → waiting detail kept if already set, else the last PreToolUse detail, else none
  any other event that keeps needs_input            → waiting detail unchanged
  the state leaves needs_input (event, input, exit) → waiting detail removed
  ```
- Open request, a value apart from the state. It never changes the state:

  ```
  PermissionRequest                       → opens, permission (question for AskUserQuestion)
  PreToolUse of AskUserQuestion           → opens, question
  Notification permission_prompt          → opens when none is open, permission (question when the waiting tool is AskUserQuestion)
  Notification elicitation_dialog         → opens when none is open, question
  any other event that sets a state       → sign of an answer
  input with a digit, Enter or Ctrl+C, or a lone Esc → sign of an answer
  exit                                    → closes at once
  ```
  - after a sign of an answer the request closes when two screen checks in a row, 250 ms apart, show no list of answers. The checks go on while the list is there. So a second request or question that follows at once keeps the request open.
  - without `answerList` it closes at once.
  - options of a permission → read from the screen when it opens, then every 250 ms while it is open. `options` holds their texts. It stays empty while none was read, and for a question.
  - `list` → grows when a request opens, when the list on the screen changes, and when a list comes back after it left the screen. So two requests never share a value, also with the same options.
  - `offersAnswer` → `false` when the list left the screen. With no option read, the options are 1, 2 and 3.
  - a screen that shows no known list counts as "no list": a hold always ends.
  - pasted text, arrow keys and the reports of the terminal are no sign of an answer.
  - a notification after a closed request opens a new one only when the screen shows a list, until the next PreToolUse or UserPromptSubmit. It can still speak of the closed one.
  - seen on Claude Code 2.1.358 (2026-12-26):

    | Answer | Events after it | List gone after | Request closed after |
    |--------|-----------------|-----------------|----------------------|
    | "Yes", with 1 or Enter | PostToolUse in 0.1 s, then Stop | 30 to 60 ms | 0.5 s |
    | "No", with its digit or the arrows and Enter | none: the state stays `needs_input` until the next message, also after 75 s | 30 to 50 ms | 0.5 s |
    | Esc | none, the input sets `idle` | 80 to 90 ms | 0.5 s |
    | last answer of a question | PostToolUse in 0.1 s, then Stop | 20 ms | 0.5 s |

    - PermissionRequest comes up to 60 ms after the list shows; `permission_prompt` 6 s after it, only while the list is still there.
    - several questions → one PreToolUse, one list after the other, then a list to submit them.
    - two requests in one answer → one after the other. The events of the second one come after the answer to the first, and its list shows 0.2 s after the first one goes.
    - a digit with no option → no answer: the list stays, at most the choice moves to the last option.
- Open panel, a value apart from the state:
  - a look that finds a panel sets it at once.
  - a look that finds none → a second look 250 ms later. Still none → it goes. A screen that is being drawn again can miss its panel for a moment.
  - an open request or the exit removes it at once.
  - it notifies only when it changes. It changes no state, last activity, waiting tool or open request.
  - with no `showsAnswerList` it is never set.
  - it ends about 0.4 s after the key that closes the panel.
- `ended` is final: later hook events and input change nothing and notify nothing. Only a name change still changes the label, and only a favorite change still changes `favorite`.
- Sessions stay in the list until `dismiss` removes them or the server stops. Only ended sessions can be removed.
- A removed session is unknown from then on: its hook events give `false` and its input changes nothing.

## Dependencies

- SessionNameStore, SessionFavoriteStore, waitingDetailOf, sendHoldOf

## Requirements served

- `plan-claude_sessions_client/REQ-12`, `plan-claude_sessions_client/REQ-13`, `plan-claude_sessions_client/REQ-14`, `plan-claude_sessions_client/REQ-20`, `plan-claude_sessions_client/REQ-25`
- `plan-claude_sessions_client-ui_redesign-material3_mock/REQ-22`
- `plan-session_notifications/REQ-14`, `plan-session_notifications/REQ-15`, `plan-session_notifications/REQ-16`
- `plan-session_list_improvements/REQ-2`, `plan-session_list_improvements/REQ-4`, `plan-session_list_improvements/REQ-5`, `plan-session_list_improvements/REQ-6`
- `plan-favorite_session/REQ-3`, `plan-favorite_session/REQ-7`, `plan-favorite_session/REQ-8`, `plan-favorite_session/REQ-9`
- `plan-remote_notifications/REQ-31`, `plan-remote_notifications/REQ-32`
- `plan-session_list_improvements/REQ-26`, `plan-session_list_improvements/REQ-27`, `plan-session_list_improvements/REQ-28`, `plan-session_list_improvements/REQ-36`, `plan-session_list_improvements/REQ-37`
- `plan-unified_ui/REQ-67`, `plan-unified_ui/REQ-68`, `plan-unified_ui/REQ-71`, `plan-unified_ui/REQ-72`, `plan-unified_ui/REQ-75`, `plan-unified_ui/REQ-101`
- `plan-needs_input_signal/REQ-5`, `plan-needs_input_signal/REQ-6`, `plan-needs_input_signal/REQ-12`, `plan-needs_input_signal/REQ-14`, `plan-needs_input_signal/REQ-16`
