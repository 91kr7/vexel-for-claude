---
module: sessions
component: SessionFooter
type: UI component
---

# SessionFooter

**Purpose** → the footer bar under the terminal or the conversation of an open session: the place of the session, its figures and, at the right end, the items the view puts there.

## Contract

Props:
- `session` → `{ folder, usage? }` of the open session. Optional.
- `lead` → text shown before the path, e.g. "Open in Another Terminal · ". Optional.
- `end` → items shown at the right end. Optional.

Shows:
- a `footer`, 32 px high (its top line included), padding 0 × 14 px, on `--role-chrome`, 1 px `--role-border-subtle` line above. One row, 10 px gaps. Every number in it uses tabular figures.
- on the left, with `session` → the place, in a pill: padding 2 × 10 px, `--radius-pill` corners, `--border-pill`, on `--role-pill`. Inside, `lead` in `--text-muted` 10.5 px, then the full folder path in mono 10.5 px, `--text-secondary`. One line; text too long ends with "…". The tooltip of the place (`title`) is the full path.
- after the place → the SessionFigures of `session.usage`.
- `end` at the right end of the row.
- without `session` → no place, no lead and no figures. `end` still shows.

Phone layout (PhoneLayout):
- 36 px high, plus the safe area of the home bar below.
- when the row is too narrow, the place shrinks first, down to 72 px. Then the figures scroll sideways inside themselves. `end` is always whole.

## Rules and invariants

- The footer never wraps, never shrinks and is never higher than 32 px, so the area above it keeps its height.
- When the row is too narrow, the place shrinks first. The figures and `end` are never cut.

## Dependencies

- SessionFigures
- ThemeTokens, WebEntry, PhoneLayout (module app)

## Requirements served

- `plan-session_list_width/REQ-19`, `plan-session_list_width/REQ-20`, `plan-session_list_width/REQ-21`, `plan-session_list_width/REQ-25`, `plan-session_list_width/REQ-28`, `plan-session_list_width/REQ-29`
- `plan-dark_blue_theme/REQ-1`, `plan-dark_blue_theme/REQ-2`, `plan-dark_blue_theme/REQ-12`
- `plan-remote_access/REQ-41`
