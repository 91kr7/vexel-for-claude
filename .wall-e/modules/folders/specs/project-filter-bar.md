---
module: folders
component: ProjectFilterBar
type: UI component
---

# ProjectFilterBar

**Purpose** → the filters over the project list, as the `.chips` of `.wall-e/mockups/unified_ui/mock.html`.

## Contract

Props:
- `filter` → the chosen ProjectFilter: `all` or `favorites`.
- `onChoose(filter)` → a filter was pressed.

Shows:
- a group "Filter Projects" with two buttons, "All" and "Favorites", with no count.
- the chosen one has `aria-pressed="true"`, the other `false`. It has the look of the SessionFilterBar chips, touch area included.

Actions:
- press → `onChoose(filter)`.

## Rules and invariants

- It holds no state: AppLayout keeps the choice.

## Dependencies

- SessionFilterBar (module sessions), for the shared look

## Requirements served

- `plan-unified_ui/REQ-37`, `plan-unified_ui/REQ-88`, `plan-unified_ui/REQ-89`
