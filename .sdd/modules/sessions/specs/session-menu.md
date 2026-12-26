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
- `phoneParts` → given in the phone layout only:
  - `onInterrupt` → absent when there is nothing to interrupt.
  - `onSearch` → for a hosted session.
  - `onToggleGit` → absent when the session has no Git button.
  - `onOpenSubagents` → for every session.
  - `textSize` → the TerminalZoomControls, for a hosted session.
- `buttonRef` → optional, gets the "⋯" button.

Shows:
- the button "More actions" (accessible name and tooltip), `aria-haspopup="dialog"`, `aria-expanded`. While the stop or the check of "Reload" runs it shows the Spinner and has `aria-busy="true"`.
- an ActionMenu named as the session folder ("Session" without `session`), with, in this order:
  - phone only: the label and the full path, "Interrupt" (with `onInterrupt`), "Search" (with `onSearch`), "Git changes" (with `onToggleGit`), "Subagents" (with `onOpenSubagents`, no number), "Text size" with `textSize`, "Tokens and cost" with its figures (SessionFigures `TokensAndCost`, only when one exists).
  - phone only, in the installed app: "Reload", for a hosted and an external session. While its check runs it is busy.
  - "Rename session", disabled without `session`.
  - "Terminate session", in rose, for a hosted session that is not `ended`. While the stop runs it is busy.

Actions:
- "Interrupt" → `onInterrupt()`. The focus stays on the "⋯" button.
- "Search" → `onSearch()`, in the same press. The focus stays where `onSearch()` puts it.
- "Reload" → the menu closes, then `reload()` of useSafeReload.
- "Git changes" → `onToggleGit()`: the sheet opens.
- "Subagents" → `onOpenSubagents()`: the sheet opens. The focus was given back to the "⋯" button first, so it returns there when the sheet closes.
- "Rename session" on the PC → the command `rename` of the ShortcutChannel: the SessionNameEditor opens in the card.
- "Rename session" on a phone, or on the PC with no card on screen (e.g. the Projects view) → the RenameSessionDialog.
- "Terminate session" → the command `stop` of the ShortcutChannel: StopSessionButton runs, with its confirmation.

## Dependencies

- ActionMenu, ExitPresence, ShortcutChannel, IconSet, ProgressIndicator (module app)
- InstalledApp, useSafeReload (module remote)
- RenameSessionDialog, SessionFigures, StopSessionButton, Avatar (`folderNameOf`)

## Requirements served

- `plan-unified_ui/REQ-48`, `plan-unified_ui/REQ-49`, `plan-unified_ui/REQ-50`
- `plan-unified_ui/REQ-16`, `plan-unified_ui/REQ-63`, `plan-unified_ui/REQ-98`, `plan-unified_ui/REQ-99`
