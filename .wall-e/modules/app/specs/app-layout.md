---
module: app
component: AppLayout
type: UI page
---

# AppLayout

**Purpose** → the page: top bar, navigation rail, list panel and main area with the open session. Its grid comes from `.ui`, `.list` and `.main` of `.wall-e/mockups/unified_ui/mock.html`.

## Contract

Description:
- the page fills the window edge to edge, on `--role-canvas` with a soft `--page-glow` light at the top. From top: the TopBar, then one row with the NavigationRail, the list panel and the main area.
- the side view → `sessions` or `projects`; `sessions` at page load. It sets the content of the list panel and the `shownView` of the NavigationRail.
- the list panel → a `section` with the label "Session List", in both views. It stands in one frame with the NavigationRail: `--role-list`, 1 px `--role-border-subtle` border, `--radius-frame` corners, no shadow, and a line between the two. Padding 12 px, one column with a 10 px gap. A line as wide as the panel divides the title, the search and the filters from the rows, also while the list loads, is empty or has an error. The rows scroll down to the bottom of the frame, with 14 px under the last one.
- the list hidden (ListHiddenState) → no list panel and no ListPanelEdge: neither on screen, nor in the Tab order, nor for assistive technology. The NavigationRail stays in its place with a frame of its own, and the main area takes the free room. View `projects` → the ProjectList. View `sessions` →
  - the title row → the `h1` "Sessions" (17/24 px, weight 700), with the HideListButton and the hidden status of the NeedsInputCounter.
  - the SessionFilterBar.
  - the SessionList.
- the session filter → `all` at page load, not saved. It stays through a change of side view. A session started or resumed in this page sets it back to `all`; nothing else does. It narrows only the SessionList: the rail badge, the open session, the snackbar and the navigation shortcuts use the whole list.
- the project filter → `all` at page load, not saved. It stays through a change of side view and each time "Projects" opens.
- the list panel width → `shownListWidth` of the ListWidthStore width and the window width: the stored width, narrowed so that the main area keeps 700 px, never under 180 px. A window resize computes it again; the stored width does not change.
- the ListPanelEdge on the right border of the list panel, after the list in the Tab order → it gets the shown width and `listWidthLimit` of the window width. A drag move calls the store `preview`; the end of a drag and an arrow key call `commit`.
- the main area (`main`) → a frame that takes the rest of the width, 12 px from everything around it: `--role-chrome`, 1 px `--role-border-subtle` border, `--radius-frame` corners, no shadow. Its content is cut at the corners.

Shows:
- the rail badge always, in both views. The filters and the list in the `sessions` view. All three stay also while a session is open. All follow LiveSessionStore (`useLiveSessions`). The rail badge gets `countNeedsInput` of the list. The list also gets its load status, and the order of `useSessionOrder` for the live sessions and their status. Its `onReorder` is the `move` of the same hook.
- no open session → the EmptyState in the main area.
- an open hosted session → its SessionView, with the summary (folder, label, state) of that session from LiveSessionStore. No summary while the store does not list it yet. The SessionView and the ConversationView also get the whole session list.
- an open session, hosted or external, that the store listed and then no longer lists (dismissed, or resumed in the client) → no open session: the EmptyState. Only that session closes: a session that became the open one in the meantime (e.g. the new hosted session of a resume in the client) stays open, whatever the order of the list update and of its opening.
- an open external session → its ConversationView with its summary, in place of the SessionView.
- an open session, hosted or external, that the list no longer has when LiveSessionStore goes from `error` to `ready` (a reload after a reconnection) → it stays open, with its last summary and the state `ended`. If the list has it again later, the view uses the listed summary.
- one RequestFollower (`useRequestFollower`) for the life of the page, whatever list shows. The SessionList gets its requests.
- the NeedsInputSnackbar with the request of `useNeedsInputSnackbar` → above the session footer at the right, whatever the main area and the list panel show.
- the ShortMessageToast of `useShortMessage`, at the bottom right of the window; above the NeedsInputSnackbar while that shows.
- the NewerVersionNotice, while it has a version and the user has not closed it in this page. The version is the last `newer` result of the user's check in the SettingsDialog, else the one of `useNewerVersion`. The session list does not wait for it.
- the SettingsDialog, while it is open. It is a dialog over the page: the open SessionView or ConversationView stays mounted under it, with its size, its scroll position and its session running.

Actions:
- "New Session" in the EmptyState, or "New Claude Code Session" in the rail → opens FolderChooser. The top bar has no "New Session".
- FolderChooser starts a session → the chooser closes and the new session becomes the open one.
- FolderChooser cancelled → the chooser closes; the open session does not change.
- "Resume" in the rail, or "Resume Session" in the EmptyState → opens ResumeDialog.
- ResumeDialog resumes a session → the dialog closes and the resumed session becomes the open one.
- ResumeDialog cancelled → the dialog closes; the open session does not change.
- ProjectList `onChoose(project)`, from the row or from its menu → opens SessionNameDialog for that project.
- ProjectList `onResume()` → opens ResumeDialog, as "Resume" in the rail does.
- SessionNameDialog starts a session → the dialog closes and the new session becomes the open one. The side view does not change.
- SessionNameDialog cancelled → the dialog closes; the open session does not change. The focus goes back to the project row or to its menu button (Dialog).
- "Resume" on an ended entry of SessionList, or "Resume session" of the SessionView (`onResumed`) → the new hosted session becomes the open one.
- click on a SessionList entry → that session becomes the open one. The other sessions keep running.
- "Projects" in the rail → the side view becomes `projects`, and ProjectListStore `load()` runs on the page store. From the `sessions` view the ProjectList shows with an empty search. Then the focus moves to the first project row, with the focus ring also after a mouse click. With no row on screen, the focus does not move.
- "Sessions" in the rail, or Ctrl+Shift+L in the terminal of the open SessionView → the side view becomes `sessions`. Then the focus moves to a list entry:

```
if the list has the open session's entry → that entry
else if the list has an enabled entry → the first one
else → "New Claude Code Session" in the rail
```

  The focused element shows the focus ring, also after a mouse click.
- the HideListButton, or a press of the rail entry of the visible list → the list hides. A focus inside the list moves to that entry. The open session stays mounted, with its panels, and its terminal takes the new size.
- the slide of the list → on the PC, when the user hides or shows it. It slides under the NavigationRail while its content fades, and the main area grows or shrinks with it. It takes `--motion-duration-exit` to hide and `--motion-duration-enter` to show, both with `--motion-ease-enter`. The terminal takes its new size once, at the end (SessionView).
- during the slide that hides → the rail entry is no longer active, and the list takes no input: no click, no keyboard focus, hidden from assistive technology. At the end it leaves the page.
- a press during a slide → it ends in the state of the last press.
- no slide at page load, in the phone layout and with reduced motion: the list goes or comes at once.
- with the list hidden, "Sessions" or "Projects" in the rail → the list shows with its width and its filter, then the actions above. "Projects" keeps the search text when the view was already `projects`.
- with the list hidden, only the two entries, `focus-list` and `onLeaveTerminal` show it. No other event does.
- with the list hidden, the shortcuts rename, resume and dismiss act on the open session, whichever view showed last (SessionList `listHidden`). An error shows in the toast.
- "Reply" or "Open" in the snackbar → that session becomes the open one, hosted or external as for a list click. A hidden list stays hidden.
- ConversationView resumes the session ("Resume Here") → the new hosted session becomes the open one.
- "open this session" from the desktop app (useDesktopBridge) → when LiveSessionStore lists the session, it becomes the open one, hosted or external as for a list click. Else nothing changes.
- each change of the open session is reported to the desktop app (useDesktopBridge).
- a sound request of the desktop app → the needs-input sound plays (useNeedsInputSound, mounted once for the page). Nothing changes on screen.
- the SettingsButton at the bottom of the NavigationRail (`onOpenSettings`) → opens the SettingsDialog on the "Appearance" menu. The popup closes (its close button or Esc) → it goes; the focus goes back to where it was before it opened (Dialog). The side view, the open session and the list scroll do not change.
- the access kind of useAccessKind, read with the load status of the live sessions, goes to the SettingsDialog. When it is `remote`, "Log Out" shows: in the rail on the PC, in the "Appearance" menu of the SettingsDialog in the phone layout. A press ends the login, then the login page replaces the page. On failure the toast shows "Could not log out. Try again."
- a remote client whose login is over → the login page replaces the page (useAccessKind). The local client never does this.
- the access kind also goes to `useWakeSignal`, so the wake signal works only in a remote client.
- when the access kind is `remote`, the page declares the manifest of InstallInformation, so Chrome on Android can install Vexel. The local client never declares it.
- "Close Update Notice" → the notice goes, and nothing else changes. The closed state lives only in this page: a reload or a new tab shows it again.
- a `newer` result of the user's check in the SettingsDialog (`onNewerVersion`) → the notice shows that version and its closed state is cleared, so it shows again, also when the launch check found nothing. It stays under the popup and is visible when the popup closes.
- the PlanUsageButton of the TopBar → opens the PlanUsagePopover, or closes it when it is open. The popover shows the state of `usePlanUsage(open)`: the figures load once when it opens and are not refreshed while it is open. Its close button and Esc close it. It is not a dialog: the open session, its terminal focus and scroll, and any open dialog stay as they are.

Shortcuts (useShortcutKeys, while the page is mounted):
- `focus-list` (Alt+L) → the list shows if it was hidden, in the `sessions` view, then the focus goes to a list entry. It never hides the list.
- `focus-main-view` (Alt+C) → the focus goes to the main view: the terminal of the open SessionView (its writing place on the phone interface), or the message area of the open ConversationView. No open session → nothing.
- `open-session` → sessionToOpen with the live sessions, the order of `useSessionOrder`, the open session and the target:
  - a session other than the open one → it becomes the open one, hosted or external as for a list click.
  - the open session → nothing changes.
  - none, target `next-needs-input` → the open session does not change, and the toast shows "No session needs input".
  - none, any other target → nothing.
- focus after an open by shortcut → it follows the open path of a click. In addition, when the focus was in the main view before the open, the new main view gets it.
- `new-session` (Alt+N) → opens FolderChooser, as "New Session" does.
- `resume-history` (Alt+H) → opens ResumeDialog, as "Resume" in the rail does.
- `toggle-theme` (Alt+A) → switches the theme (ThemeStore `toggle`), as the "Theme" section of the SettingsDialog does.
- `open-shortcut-settings` (Alt+S) → opens the SettingsDialog on the "Shortcuts" menu. With the popup open, Alt+S does nothing (useShortcutKeys).
- `session-command` (Alt+E, Alt+R, Alt+Shift+Q, Alt+Shift+W) → sent to ShortcutChannel. The component that owns the action runs it; with no owner on the page, nothing happens.

Phone layout (PhoneLayout), in place of the frame above:
- one view at a time: the list view or the session view. `data-phone-view` on the page root says which one (`list` or `session`). On the PC the attribute is absent.
- the list view → the TopBar with the title of the shown list, the list panel at full width with no ListPanelEdge and no title of its own, and the NavigationRail as a bar attached to the bottom of the screen. The last row of the list scrolls free of the bar, and a focused row is never under it. It shows at page load and whenever no session is open. So the EmptyState never shows.
- the session view → the SessionView or the ConversationView takes the page. The TopBar, the list panel and the rail are hidden.
- a session that becomes the open one, from any place, or a tap on the entry of the open session → the session view.
- "Back to the List" in the SessionHeader, `focus-list` and `onLeaveTerminal` → the list view. The session stays the open one and stays mounted: its connection, its text and its panels are kept.
- a change of view plays no cross-fade.
- the saved hidden state of the list is neither read nor changed. The list has no frame. "Projects" empties the search at each press, also when the view is already `projects`.
- the snackbar → a row at the top of the page, above the view: it covers nothing. Each of its texts is one line, cut with "…". While the on-screen keyboard is open it is hidden.
- the toast → under the top bar, above any dialog, so the error of "Log Out" shows. It takes no tap.
- a change between the phone layout and the PC layout (a rotation) → the open session stays open and mounted, and its terminal takes the new size.
- the page height follows VisibleHeight.
- StatusBarColor gets the shown view: `session` in the session view, else `list`. On the PC layout it is always `list`, because the TopBar is always there.

Installed app (InstalledApp, module remote):
- ReachCheck runs. While the PC cannot be reached, the UnreachableMessage covers every view and every dialog. The page stays mounted under it.
- the page height follows VisibleHeight at every width.
- PortraitRequest runs.

## Rules and invariants

- the top bar, the rail and the head of the list panel stay in place. Only the SessionList, or the rows of the ProjectList, scroll when they do not fit.
- at 1440 × 900 px with no saved width → top bar 44 px high, rail 72 px wide with 12 px on its left, list panel 316 px wide.
- a window at most 420 px high → 8 px above and below the rail, the list panel and the main area.
- the first frame already shows the stored width and the stored hidden state: no jump at start or after a reload.
- from 1280 px to 3840 px of window width → no horizontal scroll and no overlapping elements, except the snackbar and the NewerVersionNotice, which may cover part of the main area.
- the list panel has no brand, no "New Session", no "Resume Session" and no settings button.
- a change of the main view (another session, a session opened from the EmptyState, or back to the EmptyState) → cross-fade. The old view fades out (`--motion-duration-exit`) while the new one fades in (`--motion-duration-enter`), both in the same place and at the same size. SessionView, ConversationView and EmptyState are all covered. The old view stays mounted, with its state, until the end of the fade; then it goes. No cross-fade at page load, and none with reduced motion: the new view replaces the old one at once.
- the leaving view takes no input: no click, no keyboard focus, hidden from assistive technology. If it holds the focus, it loses it. It gets no `focusRef`: `focus-main-view` reaches only the new view.
- a new change during a cross-fade ends it: the views on screen go at once and only the last selected view shows, with no fade. Going back to the leaving view during the fade keeps that view, with its state.
- the PlanUsagePopover, the snackbar, the NewerVersionNotice and the toast are mounted through ExitPresence: when one closes, it plays its exit effect before it goes. Opening it again during the exit shows a new one at once.

## Dependencies

- TopBar, SettingsDialog, PlanUsagePopover, PlanUsageStore, NewerVersionNotice, useNewerVersion, NavigationRail, NeedsInputSnackbar, EmptyState, WebEntry, ExitPresence (`motionDurationMs`), MotionTokens, useDesktopBridge, useNeedsInputSound, ListWidthStore, ListPanelEdge, ListHiddenState, HideListButton
- useShortcutKeys, ShortcutMap, ShortcutChannel, ShortMessageToast, ThemeStore
- ExitPresence, PhoneLayout, VisibleHeight, StatusBarColor
- FolderChooser, ProjectList, ProjectListStore, SessionNameDialog (module folders)
- ResumeDialog (module history)
- SessionView, SessionList, SessionFilterBar, NeedsInputCounter, LiveSessionStore, RequestFollower, SessionOrderStore, sessionToOpen (module sessions)
- ConversationView (module external)
- useAccessKind, WakeSignal, InstallInformation, InstalledApp, PortraitRequest, ReachCheck, UnreachableMessage (module remote)

## Requirements served

- `plan-claude_sessions_client/REQ-1`, `plan-claude_sessions_client/REQ-17`, `plan-claude_sessions_client/REQ-18`, `plan-claude_sessions_client/REQ-19`, `plan-claude_sessions_client/REQ-23`, `plan-claude_sessions_client/REQ-25`, `plan-claude_sessions_client/REQ-33`, `plan-claude_sessions_client/REQ-35`, `plan-claude_sessions_client/REQ-51`, `plan-claude_sessions_client/REQ-53`
- `plan-claude_sessions_client-ui_redesign/REQ-4`, `plan-claude_sessions_client-ui_redesign/REQ-8`, `plan-claude_sessions_client-ui_redesign/REQ-9`, `plan-claude_sessions_client-ui_redesign/REQ-10`, `plan-claude_sessions_client-ui_redesign/REQ-14`, `plan-claude_sessions_client-ui_redesign/REQ-17`
- `plan-claude_sessions_client-ui_redesign-material3_mock-studio_dark/REQ-12`, `plan-claude_sessions_client-ui_redesign-material3_mock-studio_dark/REQ-13`, `plan-claude_sessions_client-ui_redesign-material3_mock-studio_dark/REQ-14`, `plan-claude_sessions_client-ui_redesign-material3_mock-studio_dark/REQ-15`, `plan-claude_sessions_client-ui_redesign-material3_mock-studio_dark/REQ-21`, `plan-claude_sessions_client-ui_redesign-material3_mock-studio_dark/REQ-22`, `plan-claude_sessions_client-ui_redesign-material3_mock-studio_dark/REQ-42`, `plan-claude_sessions_client-ui_redesign-material3_mock-studio_dark/REQ-53`
- `plan-claude_sessions_client-ui_redesign-material3_mock-studio_dark-english_ui/REQ-1`, `plan-claude_sessions_client-ui_redesign-material3_mock-studio_dark-english_ui/REQ-9`, `plan-claude_sessions_client-ui_redesign-material3_mock-studio_dark-english_ui/REQ-15`
- `plan-claude_sessions_client-ui_redesign-material3_mock-studio_dark-english_ui-history_search-fixed_order/REQ-1`, `plan-claude_sessions_client-ui_redesign-material3_mock-studio_dark-english_ui-history_search-fixed_order/REQ-5`, `plan-claude_sessions_client-ui_redesign-material3_mock-studio_dark-english_ui-history_search-fixed_order/REQ-6`, `plan-claude_sessions_client-ui_redesign-material3_mock-studio_dark-english_ui-history_search-fixed_order/REQ-9`
- `plan-session_notifications/REQ-12`, `plan-session_notifications/REQ-13`, `plan-session_notifications/REQ-20`
- `plan-session_list_improvements/REQ-7`, `plan-session_list_improvements/REQ-10`
- `plan-session_list_width/REQ-3`, `plan-session_list_width/REQ-4`, `plan-session_list_width/REQ-5`, `plan-session_list_width/REQ-6`, `plan-session_list_width/REQ-9`, `plan-session_list_width/REQ-11`
- `plan-usage_limits/REQ-3`, `plan-usage_limits/REQ-4`
- `plan-keyboard_shortcuts/REQ-1`, `plan-keyboard_shortcuts/REQ-3`, `plan-keyboard_shortcuts/REQ-4`, `plan-keyboard_shortcuts/REQ-5`, `plan-keyboard_shortcuts/REQ-6`, `plan-keyboard_shortcuts/REQ-7`, `plan-keyboard_shortcuts/REQ-8`, `plan-keyboard_shortcuts/REQ-9`, `plan-keyboard_shortcuts/REQ-10`, `plan-keyboard_shortcuts/REQ-11`, `plan-keyboard_shortcuts/REQ-12`, `plan-keyboard_shortcuts/REQ-13`, `plan-keyboard_shortcuts/REQ-21`, `plan-keyboard_shortcuts/REQ-30`, `plan-keyboard_shortcuts/REQ-31`, `plan-keyboard_shortcuts/REQ-43`
- `plan-git_explorer/REQ-25`
- `plan-ui_transitions/REQ-4`, `plan-ui_transitions/REQ-10`, `plan-ui_transitions/REQ-11`, `plan-ui_transitions/REQ-26`, `plan-ui_transitions/REQ-28`
- `plan-recent_projects/REQ-2`, `plan-recent_projects/REQ-8`, `plan-recent_projects/REQ-11`, `plan-recent_projects/REQ-14`, `plan-recent_projects/REQ-17`, `plan-recent_projects/REQ-21`
- `plan-project_list_actions/REQ-7`
- `plan-update_check/REQ-4`, `plan-update_check/REQ-7`, `plan-update_check/REQ-8`, `plan-update_check/REQ-10`
- `plan-wsl_support/REQ-9`, `plan-wsl_support/REQ-13`, `plan-wsl_support/REQ-42`, `plan-wsl_support/REQ-43`, `plan-wsl_support/REQ-44`, `plan-wsl_support/REQ-45`, `plan-wsl_support/REQ-46`, `plan-wsl_support/REQ-47`
- `plan-ui_restyle/REQ-1`, `plan-ui_restyle/REQ-2`, `plan-ui_restyle/REQ-3`
- `plan-settings_dialog/REQ-1`, `plan-settings_dialog/REQ-4`, `plan-settings_dialog/REQ-9`, `plan-settings_dialog/REQ-18`, `plan-settings_dialog/REQ-24`, `plan-settings_dialog/REQ-25`, `plan-settings_dialog/REQ-49`, `plan-settings_dialog/REQ-53`
- `plan-dark_blue_theme/REQ-1`, `plan-dark_blue_theme/REQ-2`, `plan-dark_blue_theme/REQ-16`
- `plan-input_sound/REQ-1`
- `plan-remote_access/REQ-31`, `plan-remote_access/REQ-32`, `plan-remote_access/REQ-36`, `plan-remote_access/REQ-41`, `plan-remote_access/REQ-42`, `plan-remote_access/REQ-44`, `plan-remote_access/REQ-45`
- `plan-android_install/REQ-1`, `plan-android_install/REQ-5`, `plan-android_install/REQ-14`
- `plan-unified_ui/REQ-10`, `plan-unified_ui/REQ-11`, `plan-unified_ui/REQ-14`, `plan-unified_ui/REQ-15`, `plan-unified_ui/REQ-17`, `plan-unified_ui/REQ-86`, `plan-unified_ui/REQ-91`, `plan-unified_ui/REQ-92`
- `plan-unified_ui/REQ-52`
- `plan-unified_ui/REQ-26`, `plan-unified_ui/REQ-27`, `plan-unified_ui/REQ-35`
- `plan-unified_ui/REQ-37`, `plan-unified_ui/REQ-42`, `plan-unified_ui/REQ-43`
- `plan-unified_ui/REQ-94`, `plan-unified_ui/REQ-95`, `plan-unified_ui/REQ-96`
- `plan-joined_list/REQ-1`, `plan-joined_list/REQ-3`, `plan-joined_list/REQ-6`, `plan-joined_list/REQ-7`, `plan-joined_list/REQ-8`, `plan-joined_list/REQ-9`, `plan-joined_list/REQ-10`, `plan-joined_list/REQ-11`, `plan-joined_list/REQ-12`, `plan-joined_list/REQ-13`, `plan-joined_list/REQ-14`, `plan-joined_list/REQ-15`
- `plan-needs_input_signal/REQ-6`, `plan-needs_input_signal/REQ-19`, `plan-needs_input_signal/REQ-23`, `plan-needs_input_signal/REQ-29`
