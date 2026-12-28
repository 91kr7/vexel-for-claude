---
module: activity
component: TurnPanelButton
type: UI component
---

# TurnPanelButton

**Purpose** → the session header icon button that opens and closes the Subagents panel (TurnPanel).

## Contract

Props:
- `open` → whether the Subagents panel is open.
- `onToggle()` → called on each click.

Shows:
- always, for every session, with no number → an `.icon-button` with the `network` icon, as GitExplorerButton: accessible name "Subagents", tooltip "Subagents", the global focus ring on keyboard focus.
- `aria-expanded` follows `open`. While open, the button has the accent glow, line and colour.

Actions:
- click, or Enter or Space on the focused button → `onToggle()`.

In the phone layout, the entry "Subagents" of the SessionMenu (module sessions) takes its place.

## Dependencies

- IconSet (module app)

## Requirements served

- `plan-session_activity/REQ-27`, `plan-session_activity/REQ-47`
- `plan-subagent_panel/REQ-21`
- `plan-unified_ui/REQ-45`
- `plan-unified_ui/REQ-62`
