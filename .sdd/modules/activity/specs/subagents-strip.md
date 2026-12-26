---
module: activity
component: SubagentsStrip
type: UI component
---

# SubagentsStrip

**Purpose** → the Subagents button of the phone layout: a row above the keys that opens the TurnPanel. Its look comes from `.strip` of `.sdd/mockups/unified_ui/mock.html`.

## Contract

Props:
- `open` → whether the Subagents sheet is open.
- `onOpen()` → called on each press.

Shows:
- one button of the full width, 44 px high, on `--role-raised` with a 1 px line above: the `network` icon and the text "Subagents" (mono 12 px). At the right end a muted "Show", hidden from assistive technologies: the accessible name is "Subagents".
- the text never changes: no number and no state.
- a hosted session with the on-screen keyboard open (`data-keyboard` of VisibleHeight) → hidden: its rows go to the terminal. It comes back when the keyboard closes.
- `aria-haspopup="dialog"`; `aria-expanded` follows `open`.

Actions:
- tap, Enter or Space → the button takes the focus, then `onOpen()`. So the focus comes back to it when the sheet closes, also where a tap focuses no button.

## Dependencies

- IconSet, VisibleHeight (module app)

## Requirements served

- `plan-unified_ui/REQ-63`, `plan-unified_ui/REQ-89`
