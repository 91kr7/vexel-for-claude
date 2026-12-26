---
module: sessions
component: SessionMenu
type: UI component
---

# SessionMenu

**Purpose** → the "⋯" button at the end of the session header, and its menu: the actions of the session with no button of their own.

## Contract

Props:
- `sessionId` → the session, hosted or external.
- `session` → its summary. Optional.
- `stopping` → given for a hosted session only: `true` while its stop runs.
- `phoneParts` → given in the phone layout only: `onToggleGit` (absent when the session has no Git button), `onToggleSubagents`, `textSize` (the TerminalZoomControls, for a hosted session).

Shows:
- the button "More actions" (accessible name and tooltip), `aria-haspopup="dialog"`, `aria-expanded`. While the stop runs it shows the Spinner and has `aria-busy="true"`.
- an ActionMenu named as the session folder ("Session" without `session`), with, in this order:
  - phone only: the label and the full path, "Git changes" (with `onToggleGit`), "Subagents", "Text size" with `textSize`, "Tokens and cost" with its figures (SessionFigures `TokensAndCost`, only when one exists).
  - "Rename session", disabled without `session`.
  - "Terminate session", in rose, for a hosted session that is not `ended`. While the stop runs it is busy.

Actions:
- "Git changes", "Subagents" → the function of `phoneParts`: the panel opens, or closes.
- "Rename session" on the PC → the command `rename` of the ShortcutChannel: the SessionNameEditor opens in the card.
- "Rename session" on a phone, or on the PC with no card on screen (e.g. the Projects view) → the RenameSessionDialog.
- "Terminate session" → the command `stop` of the ShortcutChannel: StopSessionButton runs, with its confirmation.

## Dependencies

- ActionMenu, ExitPresence, ShortcutChannel, IconSet, ProgressIndicator (module app)
- RenameSessionDialog, SessionFigures, StopSessionButton, Avatar (`folderNameOf`)

## Requirements served

- `plan-unified_ui/REQ-48`, `plan-unified_ui/REQ-49`, `plan-unified_ui/REQ-50`
