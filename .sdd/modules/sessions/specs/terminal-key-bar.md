---
module: sessions
component: TerminalKeyBar
type: UI component
---

# TerminalKeyBar

**Purpose** → touch keys for the keys that the keyboard of a phone does not have.

## Contract

Props:
- `applicationCursorKeys() → boolean` → whether the terminal is in application cursor mode. Read at each tap.
- `onKey(data)` → called at each tap with the text to send.

Shows:
- a group named "Terminal Keys" with one row of buttons, in this order: "Esc", "←", "↑", "↓", "→", "Ctrl+C". In the phone layout the buttons have the same width and are 44 px high.

Actions:

| Button | `data`, normal mode | `data`, application cursor mode |
|--------|---------------------|---------------------------------|
| "Esc" | `\x1b` | `\x1b` |
| "←" | `\x1b[D` | `\x1bOD` |
| "↑" | `\x1b[A` | `\x1bOA` |
| "↓" | `\x1b[B` | `\x1bOB` |
| "→" | `\x1b[C` | `\x1bOC` |
| "Ctrl+C" | `\x03` | `\x03` |

## Rules and invariants

- A tap does not move the focus: an open on-screen keyboard stays open, a closed one stays closed.
- One tap calls `onKey` once.
- The owner decides when the bar shows (SessionView).

## Dependencies

- PhoneLayout, WebEntry (module app)

## Requirements served

- `plan-remote_access/REQ-43`
