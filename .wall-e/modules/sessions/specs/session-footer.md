---
module: sessions
component: SessionFooter
type: UI component
---

# SessionFooter

**Purpose** → the footer bar of an open session on the PC, as `.foot` of `.wall-e/mockups/unified_ui/mock.html`: the place of the session, its figures and, at the right end, the items the view puts there. The phone layout has no footer: the views do not mount it.

## Contract

Props:
- `session` → `{ folder, usage? }` of the open session. Optional.
- `lead` → text shown before the path, e.g. "Open in Another Terminal · ". Optional.
- `end` → items shown at the right end. Optional.

Shows:
- a `footer`, 40 px high (32 px in a window at most 420 px high), on `--role-chrome`, 1 px `--role-border-subtle` line above. One row in mono 12 px, `--text-muted`, 14 px gaps, tabular figures.
- on the left, with `session` → the place: `lead`, then the full folder path. One line; text too long ends with "…". Its tooltip (`title`) is the full path.
- after the place → the SessionFigures of `session.usage`.
- `end` at the right end of the row.
- without `session` → no place, no lead and no figures. `end` still shows.

Narrow footer (its own width):
- at most 680 px → the context bar is 40 px wide, with no "of <window>".
- at most 600 px, with "Resume session" → no tokens.
- at most 480 px → no place; with "Resume session" no cost either.
- at most 430 px → no tokens.
- at most 350 px, with "Resume session" → no figures.
- at most 320 px → no cost.
- at most 270 px → "Resume session" shows only its icon, and keeps its accessible name.

## Rules and invariants

- The footer never wraps, and its height does not depend on its content.
- When the row is too narrow, the place shrinks first. Then the figures go, in the order above. `end` is never cut.

## Dependencies

- SessionFigures
- ThemeTokens, WebEntry (module app)

## Requirements served

- `plan-session_list_width/REQ-19`, `plan-session_list_width/REQ-20`, `plan-session_list_width/REQ-21`, `plan-session_list_width/REQ-25`, `plan-session_list_width/REQ-28`, `plan-session_list_width/REQ-29`
- `plan-dark_blue_theme/REQ-1`, `plan-dark_blue_theme/REQ-2`, `plan-dark_blue_theme/REQ-12`
- `plan-remote_access/REQ-41`
- `plan-unified_ui/REQ-53`, `plan-unified_ui/REQ-87`
