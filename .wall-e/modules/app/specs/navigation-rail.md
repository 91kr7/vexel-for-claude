---
module: app
component: NavigationRail
type: UI component
---

# NavigationRail

**Purpose** → the main navigation: "New Claude Code Session", the destinations "Sessions", "Projects" and "Resume", and the SettingsButton. A column on the left of the PC, a bar attached to the bottom of the phone screen. Its look comes from `.nav` of `.wall-e/mockups/unified_ui/mock.html`.

## Contract

Props:
- `needsInputCount` → the number of sessions in `needs_input`.
- `onNewSession()`, `onShowSessions()`, `onShowProjects()`, `onResume()` → called on a click of the matching button. `onShowProjects` is optional.
- `onOpenSettings()` → optional, called by a click on the SettingsButton.
- `onLogOut()` → optional, called by a click on "Log Out". The button shows only when it is given.
- `newSessionRef` → optional ref that receives the "New Claude Code Session" button.
- `shownView` → `sessions` or `projects`: the side view on screen. Default `sessions`.
- `listHidden` → the list of `shownView` is hidden. Default `false`.
- `shownViewRef` → optional ref that receives the entry of `shownView`.
- `phone` → the phone layout is active. Default `false`.

Description:
- a `nav` with the label "Main Navigation". 72 px wide, 12 px from the top bar, the left edge and the bottom: `--role-list`, 1 px `--role-border-subtle` border, `--radius-frame` corners. Beside a visible list panel its right corners are square and its right border is the line between the two. One column, items centred, 6 px apart. It has no logo and no divider.

Shows, top to bottom:
- "New Claude Code Session" (`.vx-rail-fab`) → 46 px square, `--radius-card` corners, `--brand-fill`, the plus icon at 21 px in `--on-primary`, a blue glow below that grows on hover. No visible text. Scaled to 95 % while pressed.
- "Sessions", "Projects" and "Resume" (`.vx-rail-btn`), in this order → 58 × 54 px, `--radius-card` corners, the icon at 18 px (terminal, folder, history) with the name under it, 11 px weight 500, in `--text-muted`. Hover → `--role-hover` and `--text-primary`.
- the button of `shownView` ("Sessions" or "Projects") → the active style: `aria-current="page"`, `--role-card-active` fill, `--accent-text` icon and name. The other one and "Resume" have none.
- `listHidden` → no entry has the active style nor `aria-current`.
- "Sessions" and "Projects" on the PC → `aria-expanded` is `true` when their list is visible, else `false`. The phone layout has no `aria-expanded`.
- the badge on "Sessions" → shown in both views, also with the list hidden. The number `needsInputCount` at the top right of the icon: at least 16 px wide, 16 px high, 8 px corners, `--amber-400` fill, mono 10 px weight 600 in `--on-accent`. Not shown when the number is 0. Hidden from assistive technology.
- "Log Out", only with `onLogOut` → directly above the SettingsButton, in the style of the other entries, with the Lucide "log-out" icon.
- the SettingsButton → at the bottom, under the free space.
- a tooltip on hover, only where the visible text does not say it all: "New Claude Code Session", and the one of the SettingsButton. It shows 12 px right of the button, on the popup glass (`.vx-popup-glass` of WebEntry), 1 px `--border-strong`, padding 3 × 8 px, 6 px radius, 11 px weight 500, shadow `0 6px 16px` black at 40 %. It fades in and slides 4 px in 0.12 s. Hidden from assistive technology.

Low window:
- the entries get lower, and from 420 px of height the gaps and margins get smaller. So every entry stays on screen down to 260 px of window height.
- in the installed app with the on-screen keyboard open, the column scrolls.

Actions:
- click on "New Claude Code Session" → `onNewSession()`.
- click on "Sessions" → `onShowSessions()`.
- click on "Projects" → `onShowProjects()`.
- click on "Resume" → `onResume()`.
- click on "Settings" → `onOpenSettings()`.
- click on "Log Out" → `onLogOut()`.

Phone layout (PhoneLayout):
- a bar over the list, attached to the two sides and to the bottom of the screen: `--bg-glass`, no round corners and no shadow, in every look, and a line only on top. Its entries take 64 px, and its surface goes on under the bottom safe area. The list behind it is blurred by 18 px. AppLayout hides it while a session is on screen.
- five entries in one row: "Sessions", "Projects", "New Claude Code Session" (48 px), "Resume", "Settings". The other four share the width and are 52 px high. No tooltip.
- AppLayout gives no `onLogOut` here: "Log Out" is in the SettingsDialog.

## Rules and invariants

- The icons are decorative. The accessible names are "New Claude Code Session", "Sessions", "Projects", "Resume" and "Settings".
- The Tab order is the order on screen, in both layouts.
- The rail sits above the list panel, so a tooltip is never hidden by it.

## Dependencies

- IconSet (`PlusIcon`, `TerminalIcon`, `FolderIcon`, `HistoryIcon`, `LogOutIcon`), SettingsButton, ThemeTokens, PhoneLayout

## Requirements served

- `plan-claude_sessions_client-ui_redesign-material3_mock-studio_dark/REQ-6`, `plan-claude_sessions_client-ui_redesign-material3_mock-studio_dark/REQ-14`, `plan-claude_sessions_client-ui_redesign-material3_mock-studio_dark/REQ-17`, `plan-claude_sessions_client-ui_redesign-material3_mock-studio_dark/REQ-18`, `plan-claude_sessions_client-ui_redesign-material3_mock-studio_dark/REQ-19`, `plan-claude_sessions_client-ui_redesign-material3_mock-studio_dark/REQ-20`, `plan-claude_sessions_client-ui_redesign-material3_mock-studio_dark/REQ-53`
- `plan-claude_sessions_client-ui_redesign-material3_mock/REQ-9`
- `plan-claude_sessions_client-ui_redesign-material3_mock-studio_dark-english_ui/REQ-1`, `plan-claude_sessions_client-ui_redesign-material3_mock-studio_dark-english_ui/REQ-3`, `plan-claude_sessions_client-ui_redesign-material3_mock-studio_dark-english_ui/REQ-9`, `plan-claude_sessions_client-ui_redesign-material3_mock-studio_dark-english_ui/REQ-13`, `plan-claude_sessions_client-ui_redesign-material3_mock-studio_dark-english_ui/REQ-15`
- `plan-recent_projects/REQ-1`, `plan-recent_projects/REQ-2`, `plan-recent_projects/REQ-11`, `plan-recent_projects/REQ-13`
- `plan-settings_dialog/REQ-1`, `plan-settings_dialog/REQ-2`, `plan-settings_dialog/REQ-4`
- `plan-dark_blue_theme/REQ-1`, `plan-dark_blue_theme/REQ-2`, `plan-dark_blue_theme/REQ-9`, `plan-dark_blue_theme/REQ-10`, `plan-dark_blue_theme/REQ-11`
- `plan-popup_glass/REQ-1`, `plan-popup_glass/REQ-2`, `plan-popup_glass/REQ-10`
- `plan-remote_access/REQ-32`, `plan-remote_access/REQ-41`, `plan-remote_access/REQ-44`
- `plan-unified_ui/REQ-8`, `plan-unified_ui/REQ-9`, `plan-unified_ui/REQ-13`, `plan-unified_ui/REQ-15`, `plan-unified_ui/REQ-86`, `plan-unified_ui/REQ-88`, `plan-unified_ui/REQ-89`
- `plan-joined_list/REQ-1`, `plan-joined_list/REQ-3`, `plan-joined_list/REQ-8`, `plan-joined_list/REQ-12`, `plan-joined_list/REQ-14`, `plan-joined_list/REQ-15`
