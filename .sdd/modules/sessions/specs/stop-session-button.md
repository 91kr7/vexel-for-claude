---
module: sessions
component: StopSessionButton
type: UI component
---

# StopSessionButton

**Purpose** → the terminate action of the open session, with its confirmation and its error. "Terminate session" of the SessionMenu and the shortcut start it.

## Contract

Props:
- `sessionId` → the session to stop.
- `state` → its current state, or `undefined` when the page does not know it yet.
- `folderName` → the name of the session folder, optional. The confirmation shows it.
- `onBusyChange(busy)` → optional. `true` when a stop request leaves, `false` when it fails.

Shows:
- no button of its own. `state` `ended` → nothing: an open confirmation closes too.
- a stop request that left → busy. It stays so after a `2xx` answer, until `state` becomes `ended`.
- a failed stop → no longer busy, and the ErrorMessage row "Could not terminate the session.". The next stop request hides it.

Actions:
- shortcut command `stop` (ShortcutChannel), `state` is `working` → opens a WarningDialog in the `error` tone (rose primary action), the title "Terminate the Session?", the buttons "Cancel" (focused) and "Terminate" (primary action). No request yet.
  - its text → "**<folderName>** is still working. The current turn will be interrupted. You can resume the conversation from the history." The folder name is bold, in `--text-primary`. Without `folderName` the text starts with "The session", not bold.
  - "Cancel" or Esc → the dialog closes. No request.
  - "Terminate" → the dialog closes and the stop request leaves.
- the command, any other `state` → the stop request leaves at once.
- stop request → `POST /api/sessions/:id/stop`, no body. A network error or a non-`2xx` answer is a failed stop.
- the command does nothing while a stop runs, or with `state` `ended`.

## Dependencies

- StopSessionRoute
- WarningDialog, ErrorMessage, ShortcutChannel, WebEntry (module app)

## Requirements served

- `plan-claude_sessions_client/REQ-23`, `plan-claude_sessions_client/REQ-24`
- `plan-claude_sessions_client-ui_redesign/REQ-25`, `plan-claude_sessions_client-ui_redesign/REQ-26`, `plan-claude_sessions_client-ui_redesign/REQ-27`, `plan-claude_sessions_client-ui_redesign/REQ-28`, `plan-claude_sessions_client-ui_redesign/REQ-30`, `plan-claude_sessions_client-ui_redesign/REQ-31`, `plan-claude_sessions_client-ui_redesign/REQ-32`
- `plan-claude_sessions_client-ui_redesign-material3_mock/REQ-29`, `plan-claude_sessions_client-ui_redesign-material3_mock/REQ-31`, `plan-claude_sessions_client-ui_redesign-material3_mock/REQ-34`
- `plan-claude_sessions_client-ui_redesign-material3_mock/REQ-47`, `plan-claude_sessions_client-ui_redesign-material3_mock/REQ-48`, `plan-claude_sessions_client-ui_redesign-material3_mock/REQ-52`
- `plan-claude_sessions_client-ui_redesign-material3_mock-studio_dark/REQ-32`, `plan-claude_sessions_client-ui_redesign-material3_mock-studio_dark/REQ-48`
- `plan-claude_sessions_client-ui_redesign-material3_mock-studio_dark-english_ui/REQ-3`, `plan-claude_sessions_client-ui_redesign-material3_mock-studio_dark-english_ui/REQ-4`, `plan-claude_sessions_client-ui_redesign-material3_mock-studio_dark-english_ui/REQ-5`, `plan-claude_sessions_client-ui_redesign-material3_mock-studio_dark-english_ui/REQ-15`
- `plan-keyboard_shortcuts/REQ-14`, `plan-keyboard_shortcuts/REQ-15`, `plan-keyboard_shortcuts/REQ-43`
- `plan-unified_ui/REQ-49`, `plan-unified_ui/REQ-51`
