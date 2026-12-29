---
module: sessions
component: KeptSelection
type: frontend service
---

# KeptSelection

**Purpose** → resizes a terminal and keeps its selection on the same text. xterm.js drops the selection when the rows change, and leaves it on the old cells when the columns change. The search needs it: the selection marks the current match.

## Contract

- `resizeWithSelection(terminal, cols, rows)` → the terminal has the new size, and the same characters are selected.
  - the text wraps in another way, wide characters included → the selection follows the text, over several rows when needed.
  - rows leave the scrollback → the selection follows its row. Its own row leaves → no selection.
  - the resize cuts the selected text (the line of the cursor, which xterm.js does not wrap again) → no selection.
  - no selection before → only the resize.
  - the size is the current one → nothing changes.

## Rules and invariants

- SessionView uses it only while the search has a text. A selection made with the mouse and no search behaves as before.

## Requirements served

- `plan-unified_ui/REQ-55`, `plan-unified_ui/REQ-92`
