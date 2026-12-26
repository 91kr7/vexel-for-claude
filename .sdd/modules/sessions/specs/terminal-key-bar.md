---
module: sessions
component: TerminalKeyBar
type: UI component
---

# TerminalKeyBar

**Purpose** → touch keys for the terminal of a phone, as `.keys` of `.sdd/mockups/unified_ui/mock.html`.

## Contract

Props:
- `applicationCursorKeys() → boolean` → whether the terminal is in application cursor mode. Read at each tap.
- `answers` → optional, `{ list, options }` of the open permission. Shows its answer keys.
- `onAnswer(list, option)` → called at a tap on an answer key.
- `onKey(data)` → called at each tap with the text to send.

Shows:
- a group named "Terminal Keys" with one row of buttons, in this order: "Esc", "Tab", "Enter", "↑", "↓", "←", "→", "Ctrl+C". In the phone layout the buttons are 44 px high and at least 46 px wide. The row scrolls sideways when it is wider than the screen; the page does not.
- with `answers` → first one key for each option, "1", "2" and so on, in the warning colours. With no option read: "1", "2" and "3".
  - the accessible name is the number and the text of the option, e.g. "3, Yes, and switch to auto mode". The text is cut to 60 characters. Without a text it is the number.
  - a new `list` → the keys follow and the row goes back to its start.

Actions:

| Button | `data`, normal mode | `data`, application cursor mode |
|--------|---------------------|---------------------------------|
| "Esc" | `\x1b` | `\x1b` |
| "Tab" | `\t` | `\t` |
| "Enter" | `\r` | `\r` |
| "←" | `\x1b[D` | `\x1bOD` |
| "↑" | `\x1b[A` | `\x1bOA` |
| "↓" | `\x1b[B` | `\x1bOB` |
| "→" | `\x1b[C` | `\x1bOC` |
| "Ctrl+C" | `\x03` | `\x03` |

## Rules and invariants

- A tap does not move the focus: an open on-screen keyboard stays open, a closed one stays closed.
- One tap calls `onKey` once.
- An answer key calls `onAnswer`, never `onKey`.
- A tap on an answer key does nothing in the first 500 ms after a new `list` and after another answer, with no visible change. The keys push the others away or change their meaning, and a tap on its way must not answer. A keyboard press always works.

## Dependencies

- PhoneLayout, WebEntry (module app)

## Requirements served

- `plan-remote_access/REQ-43`
- `plan-unified_ui/REQ-66`, `plan-unified_ui/REQ-67`, `plan-unified_ui/REQ-68`, `plan-unified_ui/REQ-89`
