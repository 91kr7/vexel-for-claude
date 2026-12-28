---
module: sessions
component: SessionFilterBar
type: UI component
---

# SessionFilterBar

**Purpose** → the filters over the session list, as the `.chips` of `.wall-e/mockups/unified_ui/mock.html`.

## Contract

Props:
- `sessions` → the whole list. Absent while it loads: the filters then show no count.
- `filter` → the chosen SessionFilter.
- `onChoose(filter)` → a filter was pressed.

Shows:
- a group "Filter Sessions" with four buttons, in this order: "All <n>", "Needs input <n>", "Running <n>", and a filled star with the accessible name and the tooltip "Favorites", with no count.
- each count covers the whole list, whatever filter is on.
- the chosen one has `aria-pressed="true"`, the others `false`. It also has a bright border and a heavier text, so it does not depend on the hue.
- 30 px high pills. Too narrow for one row → they wrap.
- in the phone layout, 36 px high with a touch area 44 px high, on one row that scrolls sideways when it does not fit. From 320 px of width, one-digit counts fit. A window at most 420 px high has one row that scrolls too.

Actions:
- press → `onChoose(filter)`.

## Rules and invariants

- It holds no state: AppLayout keeps the choice.

## Dependencies

- SessionFilter
- IconSet (`StarIcon`), ThemeTokens (module app)

## Requirements served

- `plan-unified_ui/REQ-22`, `plan-unified_ui/REQ-23`, `plan-unified_ui/REQ-88`, `plan-unified_ui/REQ-89`
