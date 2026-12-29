---
module: sessions
component: TerminalZoomControls
type: UI component
---

# TerminalZoomControls

**Purpose** → the text size control of the terminal: smaller, default size, larger. It is in the footer on the PC and in the SessionMenu on a phone.

## Contract

Description:
- one row of three buttons in a group named "Terminal text size", in one 1 px frame with 9 px corners on `--role-raised`. Mono 12 px.

Props:
- `size` → the current terminal text size in px.
- `onSmaller()`, `onReset()`, `onLarger()` → called by the actions below.

Shows, in order:
- "Smaller text" → a 28 × 26 px icon button (minus icon), tooltip "Smaller text (<keys>)". Disabled when `size` is 8 or less.
- the default size button → at least 42 px wide, the text "<size> px" (e.g. "13 px"). Accessible name "Default text size (<size> px)", tooltip "Default text size (<keys>)". Never disabled.
- "Larger text" → a 28 × 26 px icon button (plus icon), tooltip "Larger text (<keys>)". Disabled when `size` is 32 or more.
- `<keys>` → `rowKeysText` of the ShortcutMap rows "Smaller text", "Default text size" and "Larger text": by default "Ctrl+-", "Ctrl+0" and "Ctrl+= / Ctrl++". A change of these keys shows at once.
- hover on an enabled button → `--accent-text`.
- phone layout → each button is at least 44 × 44 px.

Actions:
- "Smaller text" → `onSmaller()`. The default size button → `onReset()`. "Larger text" → `onLarger()`.
- a disabled button does nothing.
- Tab reaches each enabled button, in this order. Enter or Space activates it. Each one shows the focus ring when it has the keyboard focus.

## Rules and invariants

- The controls do not change the size themselves. SessionView passes `size` and handles the calls.

## Dependencies

- TerminalFontSizeStore (the 8 and 32 px limits)
- ShortcutMap, UserShortcutKeys (module app)
- IconSet (`MinusIcon`, `PlusIcon`), ThemeTokens (module app)

## Requirements served

- `plan-terminal_addons/REQ-35`, `plan-terminal_addons/REQ-41`, `plan-terminal_addons/REQ-45`
- `plan-settings_dialog/REQ-38`
- `plan-dark_blue_theme/REQ-12`, `plan-dark_blue_theme/REQ-14`
- `plan-unified_ui/REQ-50`, `plan-unified_ui/REQ-53`, `plan-unified_ui/REQ-56`, `plan-unified_ui/REQ-89`
