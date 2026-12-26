---
module: app
component: PlanUsageButton
type: UI component
---

# PlanUsageButton

**Purpose** → the gauge icon button of the top bar that opens and closes the PlanUsagePopover.

## Contract

Props:
- `open` → the PlanUsagePopover is open.
- `onToggle()` → called by a press.

Shows:
- one round-ended button with the gauge icon and no figure: 30 px high, padding 0 × 11 px, `--radius-pill`, `--role-raised`, 1 px border; hover → `--accent-primary` border. The focus ring sits inside the button edge, so the 38 px top bar never cuts it.
- phone layout → 36 px high, and its touch area reaches 44 px where the top bar allows it.
- accessible name "Plan Usage", tooltip (`title`) "Plan Usage".
- `aria-haspopup="dialog"`, and `aria-expanded` is `open`.
- desktop window → `no-drag`, as every control of the TopBar.

Actions:
- click, Enter or Space → `onToggle()`.
- Esc while `open` → `onToggle()`, which closes the popover.
- a mouse press does not take the focus: the focus stays where it was, the terminal included.

## Rules and invariants

- The icon is decorative: the name stays "Plan Usage".
- It has no keyboard shortcut: the spec asks for none.

## Dependencies

- IconSet (`GaugeIcon`), ThemeTokens

## Requirements served

- `plan-usage_limits/REQ-1`, `plan-usage_limits/REQ-2`, `plan-usage_limits/REQ-15`, `plan-usage_limits/REQ-16`
- `plan-dark_blue_theme/REQ-4`
- `plan-unified_ui/REQ-18`, `plan-unified_ui/REQ-20`
