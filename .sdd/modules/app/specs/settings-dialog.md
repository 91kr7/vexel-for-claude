---
module: app
component: SettingsDialog
type: UI component
---

# SettingsDialog

**Purpose** → the modal "Settings" popup. A vertical menu on the left chooses one of the menus, "Appearance", "Shortcuts", "Processes", "Remote access" (in the local client only), "Notifications" (in the desktop window only) and "Updates"; the chosen menu shows on the right.

## Contract

Props:
- `initialTab` → `appearance` (default), `shortcuts`, `processes`, `remote-access`, `updates` or, in the desktop window, `sound` (the "Notifications" menu): the menu shown on open.
- `accessKind` → optional, `local`, `remote` or `null` (useAccessKind). "Remote access" shows only when it is `local`.
- `onClose()` → called by the close button of the header and the Esc key.
- `onLogOut()` → optional, called by "Log Out". AppLayout gives it only in the phone layout of a remote client.
- `themeStore`, `lookStore` → optional stores passed to the sections. Default: the page stores.
- `onNewerVersion(version)` → optional, passed to UpdatesSection: called when the user's check finds a newer version.

Description:
- a Dialog titled "Settings", with no primary action, so with no footer. The frame has the class `settings-dialog`.
- the frame is 780 × 560 px; at most the window minus 32 px wide and 88 % of its height. The size does not change with the menu.

Shows:
- on the left, a vertical tab list named "Settings sections" (`aria-orientation="vertical"`) with the items, in this order:
  - in the desktop window (`isDesktopWindow()` of useDesktopBridge is `true`) → "Appearance", "Shortcuts", "Processes", "Remote access", "Notifications", "Updates".
  - in a browser → "Appearance", "Shortcuts", "Processes", "Remote access", "Updates". There is no "Notifications" item.
  - "Remote access" is absent in both lists unless `accessKind` is `local`.
  - "Updates" is always the last item. Each item is 36 px high with `--radius-icon-button`, in `--text-muted`; hover → `--role-row-hover`. The chosen item has `aria-selected="true"`, `--role-card-active`, `--accent-text` and weight 600. The menu column has no fill of its own: the frame glass of Dialog shows through it, as through the panel header.
- on the right, one tab panel, labelled by its item. It has a header with the menu title and an optional action, and a body that scrolls on its own when the content does not fit. A control that Tab scrolls to the edge of the body shows its whole focus ring; the focused body shows its ring inside its own edge. The popup itself never scrolls.
  - "Appearance" → title "Appearance"; the body holds ThemeSection, then LookSection. With `onLogOut`, the last row is the button "Log Out": the log-out icon and the text on `--role-raised`, `--radius-row` corners, 52 px high in the phone layout; hover → `--role-hover`.
  - "Shortcuts" → ShortcutsSection: title "Shortcuts" and the action "Restore All" in the header, the "Shortcut List" region as body.
  - "Updates" → title "Updates"; the body holds UpdatesSection.
  - "Processes" → ProcessesSection: title "Processes", the action "Refresh" in the header, the "Process List" region as body.
  - "Remote access" → title "Remote access"; the body holds RemoteAccessSection.
  - "Notifications" → title "Notifications"; the body holds SoundSection, then RemoteNotificationSection.
- the other panels are hidden.
- UpdatesSection stays mounted while the popup is open, also behind another menu: its result and a running check survive a menu change. A new opening starts with no result.
- ProcessesSection is mounted only while its menu shows: each time the menu shows, the list loads again.
- RemoteAccessSection is mounted only while its menu shows: each time the menu shows, the settings load again.
- the colours and the look follow the active theme and look, as every Dialog. A change made in a section restyles the popup at once.

Actions:
- click on a menu item → that menu shows.
- click on "Log Out" → `onLogOut()`. The popup stays open.

Keyboard:
- on open → the focus is on the chosen menu item.
- the menu is one Tab stop: the chosen item. Down and Up arrows → the next or previous item, wrapping; Home and End → the first or last item. The new menu shows and its item takes the focus.
- Tab and Shift+Tab → the close button, the chosen menu item, the focusable items of the menu (the checked card of each group, and "Log Out" when it shows; "Restore All", the "Shortcut List" region and the row buttons; "Check for Updates" and "View Release"; "Refresh" and the "Process List" region; the access switch when it is enabled, "Port", "Username", "Password", "Public address" and "Save"; or the sound switch, the remote switch when it is enabled, "Topic URL" and "Access token (optional)"), inside the dialog only (Dialog).
- Esc → `onClose()`. Enter adds nothing (no primary action).
- on close → the focus goes back where it was before the popup opened (Dialog).

Motion (MotionTokens):
- menu change, by click or keys → the panel that shows fades in with a 4 px rise (enter duration and easing); the hidden one goes at once, so two panels never show together. Each later change plays it again. No effect on the panel shown at open (the Dialog has its own), nor on a click on the chosen item.
- the effect blocks no input: arrows, Home, End and Tab move on at once while it plays; quick presses end on the last menu chosen, with its item focused.
- reduced motion → no effect: the new panel shows at once.

Phone layout (PhoneLayout):
- the frame is a sheet, always 90 % high.
- every button is at least 44 px high, and every row 52 px.
- the menu is one row above the panel, in the same order, with items 44 px high. It scrolls sideways inside itself. It has `aria-orientation="horizontal"`, and the Right and Left arrows take the place of Down and Up.

## Rules and invariants

- the popup has `aria-modal="true"`, so useShortcutKeys runs no shortcut while it is open, Alt+S included.
- the popup changes no session. Its server calls are the update check of UpdatesSection, on the user's request, and the process list of ProcessesSection, each time its menu shows and on "Refresh". RemoteAccessSection reads its settings each time its menu shows, and changes them on the user's request. The settings of the remote notifications go to the desktop app, not to the server.
- the popup stays open after an update check, whatever the result.
- every change applies at once: there is no "Save" and no "Cancel". The only exception is the "Save" of the four fields of RemoteAccessSection.

## Dependencies

- Dialog, MotionTokens, ThemeSection, LookSection, ShortcutsSection, UpdatesSection, ProcessesSection (module processes), RemoteAccessSection (module remote), SoundSection, RemoteNotificationSection, useDesktopBridge (`isDesktopWindow`), ThemeStore, LookStore, useShortcutKeys (reads `aria-modal`), ThemeTokens, Windows11Look, PhoneLayout

## Requirements served

- `plan-settings_dialog/REQ-5`, `plan-settings_dialog/REQ-6`, `plan-settings_dialog/REQ-7`, `plan-settings_dialog/REQ-8`, `plan-settings_dialog/REQ-10`, `plan-settings_dialog/REQ-11`, `plan-settings_dialog/REQ-19`, `plan-settings_dialog/REQ-20`, `plan-settings_dialog/REQ-21`, `plan-settings_dialog/REQ-43`, `plan-settings_dialog/REQ-51`, `plan-settings_dialog/REQ-53`, `plan-settings_dialog/REQ-54`, `plan-settings_dialog/REQ-55`, `plan-settings_dialog/REQ-56`, `plan-settings_dialog/REQ-59`
- `plan-dark_blue_theme/REQ-3`, `plan-dark_blue_theme/REQ-4`, `plan-dark_blue_theme/REQ-47`
- `plan-input_sound/REQ-10`
- `plan-remote_notifications/REQ-1`, `plan-remote_notifications/REQ-2`, `plan-remote_notifications/REQ-3`, `plan-remote_notifications/REQ-4`, `plan-remote_notifications/REQ-13`
- `plan-app_processes/REQ-1`, `plan-app_processes/REQ-10`, `plan-app_processes/REQ-21`
- `plan-ui_transitions/REQ-24`, `plan-ui_transitions/REQ-25`, `plan-ui_transitions/REQ-26`, `plan-ui_transitions/REQ-28`, `plan-ui_transitions/REQ-31`, `plan-ui_transitions/REQ-32`
- `plan-popup_glass/REQ-1`, `plan-popup_glass/REQ-5`, `plan-popup_glass/REQ-9`
- `plan-remote_access/REQ-1`, `plan-remote_access/REQ-13`
- `plan-remote_access/REQ-44`
- `plan-unified_ui/REQ-82`, `plan-unified_ui/REQ-83`, `plan-unified_ui/REQ-85`
- `plan-unified_ui/REQ-86`
