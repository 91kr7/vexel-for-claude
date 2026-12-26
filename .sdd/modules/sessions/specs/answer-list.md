---
module: sessions
component: showsAnswerList, readAnswerList
type: backend function
---

# showsAnswerList, readAnswerList

**Purpose** → says whether the screen of a session shows a list of answers or a panel of Claude Code. A message must never reach one. It also reads the options of the list.

## Contract

- `showsAnswerList(screen) → boolean` → `screen` is the visible rows, from top to bottom, as plain text.

```
the prompt is on screen:
  its lower rule is on screen        → true only when a hint is under that rule
  its lower rule is off screen       → true only when it starts with a chosen option and the last two rows hold a hint
the prompt is not on screen:
  a panel border ("▔▔▔") is on screen → true
  a hint is on screen                 → true
  two or more numbered options, one of them chosen ("❯ 1. Yes") → true
  anything else                       → false
```

- prompt → a row that starts with `❯` or `>` right under a rule (`───`). A long text can show "─── ↑ 8 more ───" as its first row instead.
- hint → "esc to cancel", "esc to close", "esc to go back", "enter to confirm", "enter to select", "enter to submit" or "ctrl+o to toggle", in any case, also broken over two rows.
- the left line of a frame (`│`) does not count as text.

- `readAnswerList(screen) → { text, options } | undefined` → `undefined` when `showsAnswerList` gives `false`.
  - `options` → the text of each option from number 1 up to the highest number on screen, 9 at most. Empty text for a number that is not on screen. No numbered option → an empty array.
  - an option that goes on in the next rows, further right than its number, gives one text.
  - only the last list on the screen counts, not a numbered text above it.
  - `text` → the rows from the last rule above the list to the end, without spaces and without the mark of the chosen option. A move of the choice keeps it. Another request changes it.

## Rules and invariants

- A text typed in the prompt never counts as a list, e.g. "1. one", or "press enter to confirm". It also holds when the text is taller than the screen.
- An old message above the prompt never counts, e.g. "❯ 1. one".
- A screen it cannot recognize gives `false`.

## Seen on the real Claude Code

Version 2.1.358, 2026-12-26, at 100 × 40 and at 40 × 11 (a phone with the keyboard open). In 595 recorded screens, each one but the empty start screen showed the prompt or a list, never both.

- Permission → "❯ 1. Yes", the other options, "tab to amend · esc to cancel". On a low screen the top is cut, the options and the hint stay.
- Question → numbered options and "enter to select · esc to cancel". On a low screen it can show one option and "+4 more options".
- The last step of several questions → "❯ 1. Submit answers", "2. Cancel".
- Folder trust question → no numbers, "❯ No, exit" and "enter to confirm · esc to cancel".
- Plan approval → "▔▔▔" border, numbered options, "esc to cancel".
- `/help`, `/resume`, `/permissions`, `/mcp`, `/config` → "▔▔▔" border. On a low screen the hint can be out of view and only the border tells it.

- In the recordings of 16 permissions, the options read are the ones on the screen: 14 lists of three options (two of them at 40 × 11) and 2 of four. No recording has four options at 40 × 11, or a permission with two.

## Requirements served

- `plan-unified_ui/REQ-67`, `plan-unified_ui/REQ-68`, `plan-unified_ui/REQ-71`, `plan-unified_ui/REQ-72`
