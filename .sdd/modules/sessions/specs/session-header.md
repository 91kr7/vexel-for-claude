---
module: sessions
component: SessionHeader
type: UI component
---

# SessionHeader

**Purpose** → the header of the open session, as `.mh` of `.sdd/mockups/unified_ui/mock.html`: folder name, state and label on the left; the buttons of the session on the right.

## Contract

Props:
- `session` → `{ folder, label, state, usage? }` of the open session. Optional.
- `leadingActions`, `notice`, `actions` → the items of the right group, in this order. Each is optional but `actions`.
- `menu` → the "More actions" button (SessionMenu), always the last item. Optional.
- `line` → the text of the label chip. Optional; default the label.
- `onBackToList()` → optional, given in the phone layout only. It shows "Back to the List".

Shows:
- a `header`, 52 px high (44 px in a window at most 420 px high), on `--role-chrome`, 1 px `--role-border-subtle` line below. One row.
- on the left, with `session`:
  - the `h2` with the folder name (the last segment of `folder`), 15/22 px weight 600. Its tooltip (`title`) is the folder name.
  - the StateBadge `chip`.
  - the label chip: 12.5 px text in `--text-secondary` on `--role-raised`, 1 px line, 8 px corners, at most 300 px wide. Not shown when the text is empty.
- the label chip is focusable with the keyboard (Tab). Hover or keyboard focus → a tooltip under it with the full text, on the popup glass. It is the chip's description (`role="tooltip"`, `aria-describedby`).
- without `session` → the left group is empty. The right group still shows.

Narrow header (its own width, not the width of the window):
- at most 620 px → "Interrupt" and "Resume Here" show only their icon, and keep their accessible name.
- at most 480 px → the chip "Read-only" too.
- at most 380 px → the state is a dot before the name, and the label chip does not show.

Phone layout (PhoneLayout):
- one row, 52 px high: "Back to the List" (`onBackToList()`), the state as a dot, the folder name, the context figure (ContextPill of SessionFigures), the right group. In the installed app the ReloadButton sits before `menu`. "Back to the List" shows also without `session`.
- each button is 44 × 44 px. "Interrupt" is an icon with no frame. "Read-only" shows only its lock when the ReloadButton is there.
- the label chip does not show: SessionMenu holds it.

## Rules and invariants

- Name and label stay on one row each. Text too long ends with "…".
- The label shrinks first, then the folder name. The buttons are never cut, never wrap and never overlap: down to 230 px of header on the PC and 320 px on a phone.
- A state shown as a dot keeps its text for assistive technology.
- The header never shrinks, and it never scrolls with the content below it.
- The tooltip of the label chip never changes the height of the header.
- Tab follows the order on screen. The state takes no focus.

## Dependencies

- StateBadge, SessionFigures (`ContextPill`), Avatar (`folderNameOf`)
- ThemeTokens, WebEntry, PhoneLayout (module app)
- ReloadButton (module remote)

## Requirements served

- `plan-claude_sessions_client-ui_redesign/REQ-17`
- `plan-claude_sessions_client-ui_redesign-material3_mock-studio_dark/REQ-11`, `plan-claude_sessions_client-ui_redesign-material3_mock-studio_dark/REQ-30`, `plan-claude_sessions_client-ui_redesign-material3_mock-studio_dark/REQ-31`, `plan-claude_sessions_client-ui_redesign-material3_mock-studio_dark/REQ-53`
- `plan-session_list_width/REQ-15`, `plan-session_list_width/REQ-16`, `plan-session_list_width/REQ-17`, `plan-session_list_width/REQ-18`, `plan-session_list_width/REQ-30`, `plan-session_list_width/REQ-31`
- `plan-dark_blue_theme/REQ-1`, `plan-dark_blue_theme/REQ-2`, `plan-dark_blue_theme/REQ-25`, `plan-dark_blue_theme/REQ-52`
- `plan-popup_glass/REQ-1`, `plan-popup_glass/REQ-2`
- `plan-remote_access/REQ-41`, `plan-remote_access/REQ-44`
- `plan-android_install/REQ-11`, `plan-android_install/REQ-12`
- `plan-unified_ui/REQ-16`, `plan-unified_ui/REQ-45`, `plan-unified_ui/REQ-46`, `plan-unified_ui/REQ-47`, `plan-unified_ui/REQ-87`, `plan-unified_ui/REQ-88`, `plan-unified_ui/REQ-89`, `plan-unified_ui/REQ-90`
