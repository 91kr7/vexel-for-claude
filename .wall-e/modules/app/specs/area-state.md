---
module: app
component: AreaState
type: UI component
---

# AreaState

**Purpose** → the one block for an empty, loading or error state that fills an area.

## Contract

Props:
- `kind` → `empty`, `loading` or `error`.
- `title` → the text of the state.
- `text` → optional second text.
- `icon` → optional icon of the tile. Default: SquareTerminalIcon (`empty`), the rotating Spinner (`loading`), CircleXIcon (`error`).
- `size` → `full` (default) or `compact`.
- `actions` → optional buttons under the texts.
- `className` → extra class.

Shows:
- a `.vx-surface-1` block, items centred in one column, text centred.
- role: `loading` → `status`, `error` → `alert`, `empty` → none. Its text is `title`, then `text` when given. The tile adds no text.
- the tile → decorative, no border, `--role-card-active` with the icon in `--accent-primary`; for `error` `--rose-500-15` with `--rose-400`.
- `title`, then `text` (13/19 px, `--text-muted`, at most 448 px wide, 4 px below the title), then `actions` (centred, 8 px apart, 16 px below).

| | `full` | `compact` |
|-|--------|-----------|
| block | 40 px padding, `--radius-frame`, at most 528 px wide, centred in its area by auto margins | 28 × 10 px padding, `--radius-card` |
| tile | 48 px, `--radius-card`, 24 px icon, 14 px below | 32 px, `--radius-icon-button`, 16 px icon, 10 px below |
| title | 17/24 px, weight 700 | 13/18 px, weight 500 |

## Rules and invariants

- It sends nothing and holds no state.
- Inline errors (under a field, next to a button, in a tool card) do not use it: they stay ErrorMessage.

## Dependencies

- ProgressIndicator (`Spinner`), IconSet, ThemeTokens, WebEntry

## Requirements served

- `plan-claude_sessions_client-ui_redesign-material3_mock-studio_dark/REQ-50`
- `plan-unified_ui/REQ-7`
