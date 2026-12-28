---
module: sessions
component: TerminalKeyBar
type: UI component
---

# TerminalKeyBar

**Purpose** → touch keys for the terminal of a phone, as `.keys` of `.wall-e/mockups/unified_ui/mock.html`.

## Contract

Props:
- `applicationCursorKeys() → boolean` → whether the terminal is in application cursor mode. Read at each tap.
- `answers` → optional, `{ list, options }` of the open permission. Shows its answer keys.
- `onAnswer(list, option)` → called at a tap on an answer key.
- `onKey(data)` → called at each tap with the text to send.

Shows:
- a group named "Terminal Keys" with one row of buttons, in this order: "Esc", "Tab", "Enter", "Send now", "↑", "↓", "←", "→", "Ctrl+C". In the phone layout the buttons are 44 px high and at least 46 px wide. The row scrolls sideways when it is wider than the screen; the page does not.
- with `answers` → first one key for each option, "1", "2" and so on, in the warning colours. With no option read: "1", "2" and "3".
  - the accessible name is the number and the text of the option, e.g. "3, Yes, and switch to auto mode". The text is cut to 60 characters. Without a text it is the number.
  - a new `list` → the keys follow and the row goes back to its start.

Actions:

| Button | `data`, normal mode | `data`, application cursor mode |
|--------|---------------------|---------------------------------|
| "Esc" | `\x1b` | `\x1b` |
| "Tab" | `\t` | `\t` |
| "Enter" | `\r` | `\r` |
| "Send now" | `\x18\x13` | `\x18\x13` |
| "←" | `\x1b[D` | `\x1bOD` |
| "↑" | `\x1b[A` | `\x1bOA` |
| "↓" | `\x1b[B` | `\x1bOB` |
| "→" | `\x1b[C` | `\x1bOC` |
| "Ctrl+C" | `\x03` | `\x03` |

## Rules and invariants

- A tap does not move the focus: an open on-screen keyboard stays open, a closed one stays closed.
- One tap calls `onKey` once, also "Send now", which gives its two keys together.
- An answer key calls `onAnswer`, never `onKey`.
- A tap on an answer key does nothing in the first 500 ms after a new `list` and after another answer, with no visible change. The keys push the others away or change their meaning, and a tap on its way must not answer. A keyboard press always works.

## "Send now" in Claude Code (tried on 2026-12-26, version 2.1.358)

The keys are Ctrl+X, then Ctrl+S. They need Claude Code 2.1.275 or later; the client does not check the version. Both keys in one input work as in two.

| State of Claude Code | Effect |
|----------------------|--------|
| a queued message, Claude writes a response | the response stops where it is, and Claude answers the message at once |
| a queued message, a long command runs | the message goes at once. The command goes on in the background |
| no queued message, empty input line | nothing |
| no queued message, text on the input line of Claude Code | that text is sent, as with Enter |
| a queued message and text on that input line | both are sent |
| an open permission, with or without a queued message | nothing: the request stays open and gets no answer. The message stays in the queue |
| the open panel of `/help` | nothing: the panel stays open |

The input line of Claude Code is not the "Message Claude" field: the text of the field never moves.

## Dependencies

- PhoneLayout, WebEntry (module app)

## Requirements served

- `plan-remote_access/REQ-43`
- `plan-unified_ui/REQ-66`, `plan-unified_ui/REQ-67`, `plan-unified_ui/REQ-68`, `plan-unified_ui/REQ-89`, `plan-unified_ui/REQ-104`
