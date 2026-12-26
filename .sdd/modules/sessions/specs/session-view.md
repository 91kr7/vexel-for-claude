---
module: sessions
component: SessionView
type: UI component
---

# SessionView

**Purpose** → the open hosted session in the main area, as `#screen-session` of `.sdd/mockups/studio-dark/mock.html`: the header, the framed terminal panel and the footer.

## Contract

Description:
- one column that fills the main area, on `--bg-canvas` at 75 % over the dot grid: the SessionHeader with, from left to right in its right group, GitExplorerButton, TurnPanelButton and "Search" (as `leadingActions`), the state pill, "Interrupt" and "Terminate" (StopSessionButton), the terminal panel with the xterm.js terminal inside, and the SessionFooter.
- the panel takes all the height the header and the footer leave.
- the GitExplorerPanel or the TurnPanel, while open, sits at the right of the terminal panel, in the same row, past the panel's 12 px gap. The terminal panel takes the width it leaves, and the terminal fits it.

Props:
- `sessionId` → the session to show.
  - a new `sessionId` → closes the connection of the previous session. The terminal is empty, then shows the snapshot of the new session, then its live output. It fits the panel and sends `resize`.
  - the terminal never shows output of the previous session after a switch.
  - a new `sessionId` closes the search box, with its text and its count.
- `sessions` → optional, the session list of LiveSessionStore, passed to the GitExplorerPanel.
- `onLeaveTerminal()` → called when the user presses the keys of the terminal row "Focus the list" (Ctrl+Shift+L by default) in the terminal.
- `onBackToList()` → optional, given in the phone layout only. Passed to the SessionHeader. With it the view has its phone parts.
- `focusRef` → optional. Gets `{ focus() }`: puts the keyboard focus in the terminal. Before the terminal opens it does nothing.
- `session` → `{ folder, label, state, usage? }` of the session, optional. It goes to the SessionHeader and the SessionFooter, and its `state` and folder name to StopSessionButton. A change of `session` does not reconnect the terminal.

Shows:
- the terminal panel → a frame with `role="region"` named "Terminal: <folder name>" ("Terminal" without `session`). 12 px gap on all four sides (it keeps the frame off the header, the SessionFooter and the GitExplorerPanel), `--radius-frame` corners, 1 px `--term-frame` border, `--shadow-frame` shadow, `--term-bg` background, padding 12 px. The terminal fills the box inside the padding. Nothing of the frame or its shadow paints outside its 12 px gap.
- the terminal → Roboto Mono at the size of TerminalFontSizeStore (12 px by default), line height 1.2. Background `--term-bg`, default text `--term-fg`, cursor `--term-cursor`, selection `--term-selection`. Each ANSI colour takes its `--term-ansi-*` token when the token is set (Light); an unset token keeps the xterm.js default (Dark, Dark Blue). So the terminal is light in the Light theme and dark in the others; Dark Blue has its own terminal background. The font is loaded before the terminal opens and fits; if it fails to load, the terminal opens with the next font of `--font-mono`.
- minimum contrast → in the Light theme, any text drawn under 4.5:1 against its background (selection included) is shown at 4.5:1. In the other themes the text keeps the colours Claude Code writes.
- on a theme change the open terminal takes the new colours, ANSI colours, minimum contrast and search highlight colours at once, with no new connection and no lost output.
- while the terminal or the search box has the keyboard focus, the frame shows an accent border (`--role-accent` at 75 %) and a 1 px accent ring outside it (`--role-accent` at 22 %), around its rounded edge. The ring stays inside the 12 px gap: it touches neither the header nor the SessionFooter nor the GitExplorerPanel.
- the SessionFooter with `session` (path and figures). Its end holds the TerminalZoomControls, at the right end.
- no on-screen hint for Ctrl+Shift+L (human decision, 2026-11-07).
- a ProgressIndicator "Loading…" centred over the panel, on surface 2 with an 8 px radius, from the start until the first frame (the snapshot) arrives or the connection closes. A click goes through it to the terminal.
- the session snapshot, then its live output, from AttachSessionRoute.
- `[Session disconnected]` in the terminal when the connection closes.
- links in the terminal → the web addresses of WebAddressLinks and the terminal hyperlinks (OSC 8) with an `http` or `https` address. An OSC 8 hyperlink with another scheme is not a link.
  - pointer over a link → the link is underlined in its own text colour and the pointer is a hand.
  - the text under a resting pointer changes → the next move or click of the pointer uses the links now on screen, also on the same row. A link that is no longer on screen is not underlined and does not open.
  - pointer over a hyperlink whose visible text on that row differs from its address → a tooltip (`role="tooltip"`) 12 px right of and below the pointer shows the full address, kept 12 px inside the window's left and right edges. Mono 11 px, `--text-primary` on the popup glass (`.vx-popup-glass` of WebEntry, module app) with a `--border-strong` border, at most 480 px wide, long addresses break. It does not take the pointer. It hides when the pointer leaves the link and when the session changes.
- the connection closes, between the header and the panel → an ErrorMessage on surface 1:
  - code `1000` (the session process ended) → no message. The header shows "Ended".
  - code `4404` → "The session no longer exists."
  - any other code (e.g. the server stopped) → "Connection to the session lost." The view then attaches again (see "Reconnection").
- "Search" → an icon button (search icon, 26 px, `--text-secondary`) with the accessible name "Search" and the tooltip "Search (<keys>)": `rowKeysText` of the ShortcutMap row "Search", "Ctrl+Shift+F" by default. A change of these keys shows at once. It shows in every state, `ended` included, before the state pill. Tab goes from "Search" to "Interrupt", then to "Terminate".
- the TerminalSearchBox at the top right of the panel, while the search is open. Its count follows the search, also while new output arrives.
- the search matches → every match on a `--term-match-bg` background. The current match has a 1 px `--term-match-current-border` outline over the selection colour, so it looks different from the others.
- the TerminalZoomControls → at the right end of the footer, in every state, `ended` included. They show the size of TerminalFontSizeStore.
- while files are dragged over the panel, in the desktop app (useDesktopBridge gives a path lookup) and the session is not `ended` (`undefined` included) → the panel shows that it accepts the drop: the `drop-target` class, a 2 px dashed `--accent-primary` outline and an `--accent-primary` border. It goes when the drag leaves the panel or the files are dropped. In the browser client and on an ended session the panel never shows it.
- after a drop on the panel in the browser client (no path lookup) → the message "Paths can be dropped only in the desktop app." (`role="status"`) at the bottom centre of the panel, for 4 seconds; a new drop starts the 4 seconds again. It does not take the pointer.
- "Interrupt" → `.button-interrupt` (warning colours) with the decorative CirclePauseIcon before the text. Its accessible name is "Interrupt" and it has no tooltip. It shows in every state except `ended`, `undefined` included. "Terminate" keeps its rose look.

Reconnection:
- after a close with a code other than `1000` and `4404`, the view attaches again 2 s later, and again every 2 s while the attempts fail. The error stays during the attempts.
- a failed attempt adds no `[Session disconnected]` line and changes no message.
- an attempt that gets its first frame → the error goes, the new snapshot replaces the whole terminal content, then the live output follows. The view sends `resize` when it connects, and typed input goes to the new connection.
- an attempt closed with `4404` → no more attempts and no error message. The terminal keeps its content.
- an attempt closed with `1000` → no more attempts and no error message.
- a connection that got its snapshot and then closes behaves like the first connection: the line, the message by code, and the attempts again.
- a new `sessionId` or the removal of the view ends the attempts.
- WakeSignal → the view closes its connection and attaches again at once, also during the 2 s wait. The new snapshot replaces the terminal content.
  - no `[Session disconnected]` line and no message, unless the new connection fails. If it fails, the normal rules apply.
  - input typed while the connection opens is kept and sent.
  - after a close with `1000` or `4404` the signal does nothing.

Actions:
- every key typed in the terminal → sent to the pty as `input`, Esc included. The keys of the ShortcutMap, terminal rows included, are the only exceptions.
- keys typed while the connection is still opening (first attach or a new attempt) → kept, then sent as `input` in typing order right after the `resize` of the open connection. A new `sessionId` drops the kept input: it never reaches another session. Input typed after a connection has closed, while no new attempt is opening, is lost as before.
- the terminal rows "Search", "Larger text", "Smaller text", "Default text size" and "Focus the list" run on their active keys (`terminalShortcutOf`). The default keys match as below, by the typed character. A user key matches by physical key, Ctrl, Alt, Shift and Meta exactly, no AltGr. The action is the same either way: nothing goes to the pty and the browser default is prevented.
- a key of the ShortcutMap (`shortcutCommandOf` gives a command) in the terminal → the terminal does not process it and nothing goes to the pty.
- Ctrl+click on a link → LinkOpener `openLink` with the full address (a wrapped address included). The session stays on screen. On macOS (PagePlatform) Cmd+click does it, and Ctrl+click opens nothing.
- a plain click on a link (no Ctrl; on macOS no Cmd) → opens nothing; focus and text selection work as on any other text.
- default keys: Ctrl+Shift+L in the terminal (no Alt, no Meta, either case of L) → `onLeaveTerminal()`. The terminal does not process it, nothing goes to the pty, and the browser default is prevented.
- Ctrl+Shift+F in the terminal (no Alt, no Meta, either case of F) → opens the search box and focuses its field. Nothing goes to the pty and the browser default is prevented. Outside the terminal the key does nothing here.
- the zoom keys in the terminal → Ctrl, without Alt or Meta, with a key that produces `=` or `+` → `larger()`, `-` → `smaller()`, `0` → `reset()` of TerminalFontSizeStore. Shift does not matter: the produced character decides (on an Italian keyboard Ctrl+Shift+0 produces `=`). Nothing goes to the pty and the browser default (page zoom) is prevented. Outside the terminal these keys do nothing here.
  - Ctrl+Shift+- produces `_` (undo) → not a zoom key: it goes to the pty as today.
- on macOS (PagePlatform) the default terminal keys above use Cmd in place of Ctrl, and Ctrl must not be pressed: ⇧⌘L, ⇧⌘F, ⌘= or ⌘+, ⌘-, ⌘0. The same keys with Ctrl in place of Cmd go to the pty. Every other map key is its Mac key too (ShortcutMap), and none reaches the pty.
- typing on macOS, in the desktop app and in the browser client:
  - Ctrl with a key → goes to the pty as on Linux, e.g. Ctrl+C sends `\x03`.
  - Option with a key → types the character of the keyboard layout, as the macOS Terminal does (Option is not Meta). e.g. on the Italian layout Option+ò → `@`.
  - ⌘C → copies the terminal selection to the clipboard. Nothing goes to the pty.
  - ⌘V → pastes the clipboard text as a paste (bracketed paste marks when Claude Code turned them on).
  - ⌘C, ⌘V, ⌘X, ⌘Z and ⌘A (useShortcutKeys `isMacEditingKey`) are never taken by a map key, a user key included.
- "Smaller text", the default size button and "Larger text" of the TerminalZoomControls → `smaller()`, `reset()` and `larger()` of TerminalFontSizeStore.
- a change of the TerminalFontSizeStore size → the terminal shows its text at the new size and fits the panel again. A new number of rows or columns goes to the pty as `resize`. This also holds for the terminal of an ended session.
- "Search" → opens the search box and focuses its field.
- opening the search while it is open → focuses the field and selects its text.
- a change of the search text → searches the whole terminal buffer, scrollback included. Plain text, case ignored.
  - empty text → no highlight, no selection, empty count.
  - otherwise → all matches highlighted. The current match is the first one from the current match (or the buffer start), going down and wrapping. The terminal scrolls to it when it is off screen. The count shows its position and the total, or "No results".
- Enter or "Next match" → the next match becomes current; after the last one comes the first. Shift+Enter or "Previous match" → the previous one; before the first comes the last. Each one scrolls to it and updates the count. With empty text they do nothing.
- Esc in the box or "Close search" → the box closes, the highlights and the selection go, the text is cleared, and the terminal gets the focus.
- the search also works on the terminal of an ended session.
- drop of files on the panel (a drag whose data types include `Files`) → the page default is prevented (the file never opens). Then:
  - desktop app, session not `ended` → the absolute path of each file and folder, in drop order, from the path lookup; files with an empty path are left out. With at least one path → the text of droppedPathsText goes to the terminal as a paste: wrapped in bracketed paste marks when Claude Code turned bracketed paste mode on, plain otherwise, then sent to the pty as `input`. No Enter is added. The terminal gets the focus.
  - desktop app, session `ended` → nothing is inserted and nothing goes to the pty.
  - browser client → nothing is inserted and nothing goes to the pty; the message above shows.
- a drag that carries no files (e.g. text) → the panel does not change it: no drop state, no message.
- GitExplorerButton → shown when useRepositoryLookup gives `repository` or `error` for the session folder (one lookup when the folder is known, and one more at each opening of the panel and each refresh). A click opens the GitExplorerPanel; a second click closes it. The panel is closed when the view opens, so no slide plays then. The panel is mounted through ExitPresence: it slides in on open and out on close. A click during a slide reverses it, and the panel ends in the state of the last click.
- the GitExplorerPanel gets the session list of the `sessions` prop. Each opening of the panel, and each refresh the panel asks for (`onRefresh`), reads the repository again. While a lookup of a refresh is in flight, the button and the panel stay as they are.
- TurnPanelButton → shown for every session. A click opens the TurnPanel of `sessionId`; a second click closes it. The panel is closed when the view opens. It is mounted through ExitPresence and slides in and out as the GitExplorerPanel.
- one side panel at a time → opening the TurnPanel closes the GitExplorerPanel, and opening the GitExplorerPanel closes the TurnPanel. The closed one slides out while the other slides in.
- "Interrupt" → sends Esc (`\x1b`) as `input`, then gives focus back to the terminal.
- the box inside the panel padding changes size (window resize, maximize or restore, list panel edge drag or arrow keys, GitExplorerPanel or TurnPanel open or close) → the terminal fits it ("Fit" in the rules) and sends the new `resize`. It also sends a `resize` as soon as it connects.
- several size changes of the box in a short time (e.g. the desktop app maximizes the window at start, then restores it to 1280×800) → the terminal ends fitted to the final box, with no action of the user.
- while the GitExplorerPanel or the TurnPanel slides, or the main view cross-fades or runs another CSS animation or transition of its own → the terminal does not fit at each frame. A fit skipped then runs once, when the last of these effects ends or is cancelled. It sends one `resize` if its rows or columns changed, and it keeps its text.
- the cell size changes while the panel keeps its size (a new device pixel ratio: another screen or a new system scale; a font load that ends after the terminal opened) → the terminal measures its cells again and fits the panel. It sends a `resize` only if its rows or columns changed.
- during the cross-fade of a session switch (AppLayout) → both views keep the size of the main area, so the rows and columns of neither session change. The leaving view keeps its connection and sends no `resize`. The new view opens only its own connection and sends its `resize` when it connects, as on any open. A fit skipped during the fade runs once when it ends; it sends a `resize` only if its rows or columns changed. The focus rules of an open stay the same: the new terminal takes the focus when it opens.

Phone layout (PhoneLayout):
- the TerminalKeyBar between the terminal panel and the footer, while `state` is not `ended` (`undefined` included). A tap sends its key as a key typed in the terminal, also while the connection opens.
- the gap and the padding of the terminal panel are 4 px.
- the terminal does not take the focus when it opens: a tap on it gives the focus and opens the on-screen keyboard.
- the page gets lower when the keyboard opens (VisibleHeight) → the terminal fits the new box, and the cursor row stays on screen.
- after a change of size the hidden field of the terminal is at the cursor, also during a composition (IME). With the cursor scrolled out of view it is at the top of the terminal.
- no text the user types, a composition included, scrolls the terminal out of its panel: no container of the terminal can scroll.
- the field of the terminal has autocorrection, automatic capitals, spelling check and suggestions off. Each typed text reaches the session once.
- a vertical swipe of one finger → the text follows the finger, row by row. When Claude Code reads the mouse or draws on the alternate screen, it gets one wheel step per row instead, as with the wheel of a mouse. Two fingers zoom the page.
- the GitExplorerPanel and the TurnPanel cover the terminal and the key bar, each with its close button. The terminal keeps its size.

Installed app (InstalledApp, module remote) outside the phone layout, e.g. in landscape:
- the page gets lower when the keyboard opens → the terminal fits the new box, and the cursor row stays on screen. The SessionHeader and the footer hide until the keyboard closes, and the gap and the padding of the terminal panel are 4 px.
- the swipe, the focus only with a tap, the aids of the field that are off, the place of the hidden field and the containers that never scroll → as in the phone layout (TouchTerminal).

## Rules and invariants

- Human decision (`plan-claude_sessions_client-ui_redesign/REQ-4`): one key combination moves the focus from the terminal to the sidebar. Its on-screen hint was removed by human decision (2026-11-07). Claude Code needs Tab, Shift+Tab and Esc, so the terminal keeps them.
- No key typed in the search box goes to the pty.
- Why Ctrl+Shift+L: Claude Code does not use it (Ctrl+L, which it uses to redraw, stays free without Shift). Chromium and Firefox on Linux give it no default action. Ctrl+Shift+E would open the Firefox network monitor. "L" stands for the session list.
- Fit → the terminal takes the most columns whose drawn width fits the box inside the panel padding, less the width of its vertical scrollbar as drawn (14 px), and the most rows whose drawn height fits the box. At least 2 columns and 1 row. So every column, the last one included, shows whole inside the panel and beside the scrollbar.
- Each drawn column is exactly one cell wide, to the fraction of a pixel. So a row of N columns is never wider than the width the fit computed, and no edge cuts its last character, not even in part.
- The scrollbar width is subtracted whether the scrollbar shows or not: the columns do not change while the scrollbar shows and hides, as long as the panel and the cells keep their size.
- Only a finished layout is measured (UnfinishedLayout). While the page is between two window sizes, e.g. when a phone rotates, the terminal waits one frame. So no size of a half-changed page goes to the terminal or to the session. The same holds when the terminal opens.
- A fit that gives the current rows and columns changes nothing and sends no `resize`.
- The footer has a fixed height of 32 px (SessionFooter), so its content never changes the number of terminal rows. The snackbar is fixed to the window (AppLayout), so it never changes the panel size and never resizes the terminal.
- The view does not read the system theme.
- Reading the links again sends nothing to the pty, and does not change the text selection. Output alone does not start it: it runs once, at the first pointer event after a redraw.
- One size for all terminals: the terminal opens at the current size of TerminalFontSizeStore. The zoom changes only the terminal text: the subbar, the footer and the rest of the page keep their size.
- Removing the view closes its connection. The session keeps running.
- A browser never gives a page the absolute path of a dropped file, and Electron 45 gives it only through the preload (DesktopBridge `getPathForFile`). So the drop inserts paths only in the desktop app.

## Dependencies

- AttachSessionRoute, WakeSignal, InstalledApp (module remote)
- WebAddressLinks, LinkOpener, TerminalSearchBox, TerminalFontSizeStore, TerminalZoomControls, droppedPathsText
- useDesktopBridge `desktopFilePathLookup`, ShortcutMap `shortcutCommandOf`, `terminalShortcutOf`, `rowKeysText`, UserShortcutKeys, useShortcutKeys `isMacEditingKey`, PagePlatform (module app)
- `@xterm/addon-search`
- TerminalKeyBar, TouchTerminal
- UnfinishedLayout (module app)
- PhoneLayout, VisibleHeight (module app)
- SessionHeader, SessionFooter, StopSessionButton, Avatar (`folderNameOf`)
- useRepositoryLookup, GitExplorerButton, GitExplorerPanel (module git)
- TurnPanelButton, TurnPanel (module activity)
- ExitPresence (module app)
- ProgressIndicator, ErrorMessage, IconSet, ThemeTokens, ThemeStore, WebEntry, BundledFont (module app)

## Requirements served

- `plan-claude_sessions_client/REQ-2`, `plan-claude_sessions_client/REQ-3`, `plan-claude_sessions_client/REQ-4`, `plan-claude_sessions_client/REQ-5`, `plan-claude_sessions_client/REQ-8`, `plan-claude_sessions_client/REQ-18`, `plan-claude_sessions_client/REQ-19`, `plan-claude_sessions_client/REQ-21`, `plan-claude_sessions_client/REQ-22`, `plan-claude_sessions_client/REQ-23`, `plan-claude_sessions_client/REQ-46`, `plan-claude_sessions_client/REQ-47`, `plan-claude_sessions_client/REQ-49`, `plan-claude_sessions_client/REQ-51`, `plan-claude_sessions_client/REQ-52`, `plan-claude_sessions_client/REQ-53`
- `plan-claude_sessions_client-ui_redesign/REQ-4`, `plan-claude_sessions_client-ui_redesign/REQ-17`, `plan-claude_sessions_client-ui_redesign/REQ-18`, `plan-claude_sessions_client-ui_redesign/REQ-24`, `plan-claude_sessions_client-ui_redesign/REQ-29`, `plan-claude_sessions_client-ui_redesign/REQ-30`
- `plan-claude_sessions_client-ui_redesign-material3_mock-studio_dark/REQ-7`, `plan-claude_sessions_client-ui_redesign-material3_mock-studio_dark/REQ-11`, `plan-claude_sessions_client-ui_redesign-material3_mock-studio_dark/REQ-22`, `plan-claude_sessions_client-ui_redesign-material3_mock-studio_dark/REQ-32`, `plan-claude_sessions_client-ui_redesign-material3_mock-studio_dark/REQ-34`, `plan-claude_sessions_client-ui_redesign-material3_mock-studio_dark/REQ-35`, `plan-claude_sessions_client-ui_redesign-material3_mock-studio_dark/REQ-42`
- `plan-claude_sessions_client-ui_redesign-material3_mock-studio_dark-english_ui/REQ-1`, `plan-claude_sessions_client-ui_redesign-material3_mock-studio_dark-english_ui/REQ-3`, `plan-claude_sessions_client-ui_redesign-material3_mock-studio_dark-english_ui/REQ-5`, `plan-claude_sessions_client-ui_redesign-material3_mock-studio_dark-english_ui/REQ-9`, `plan-claude_sessions_client-ui_redesign-material3_mock-studio_dark-english_ui/REQ-14`, `plan-claude_sessions_client-ui_redesign-material3_mock-studio_dark-english_ui/REQ-15`
- `plan-light_theme/REQ-12`
- `plan-terminal_addons/REQ-1`, `plan-terminal_addons/REQ-2`, `plan-terminal_addons/REQ-3`, `plan-terminal_addons/REQ-4`, `plan-terminal_addons/REQ-5`, `plan-terminal_addons/REQ-6`, `plan-terminal_addons/REQ-12`, `plan-terminal_addons/REQ-13`, `plan-terminal_addons/REQ-14`, `plan-terminal_addons/REQ-15`, `plan-terminal_addons/REQ-16`, `plan-terminal_addons/REQ-17`, `plan-terminal_addons/REQ-18`, `plan-terminal_addons/REQ-19`, `plan-terminal_addons/REQ-20`, `plan-terminal_addons/REQ-21`, `plan-terminal_addons/REQ-22`, `plan-terminal_addons/REQ-23`, `plan-terminal_addons/REQ-24`, `plan-terminal_addons/REQ-25`, `plan-terminal_addons/REQ-26`, `plan-terminal_addons/REQ-27`, `plan-terminal_addons/REQ-28`, `plan-terminal_addons/REQ-29`, `plan-terminal_addons/REQ-32`, `plan-terminal_addons/REQ-33`, `plan-terminal_addons/REQ-34`, `plan-terminal_addons/REQ-35`, `plan-terminal_addons/REQ-36`, `plan-terminal_addons/REQ-37`, `plan-terminal_addons/REQ-38`, `plan-terminal_addons/REQ-39`, `plan-terminal_addons/REQ-42`, `plan-terminal_addons/REQ-43`, `plan-terminal_addons/REQ-46`, `plan-terminal_addons/REQ-47`, `plan-terminal_addons/REQ-48`, `plan-terminal_addons/REQ-50`, `plan-terminal_addons/REQ-51`, `plan-terminal_addons/REQ-52`, `plan-terminal_addons/REQ-54`
- `plan-keyboard_shortcuts/REQ-2`, `plan-keyboard_shortcuts/REQ-3`, `plan-keyboard_shortcuts/REQ-39`, `plan-keyboard_shortcuts/REQ-40`, `plan-keyboard_shortcuts/REQ-44`
- `plan-settings_dialog/REQ-27`, `plan-settings_dialog/REQ-37`, `plan-settings_dialog/REQ-38`
- `plan-git_explorer/REQ-1`, `plan-git_explorer/REQ-3`, `plan-git_explorer/REQ-23`, `plan-git_explorer/REQ-25`
- `plan-session_list_width/REQ-15`, `plan-session_list_width/REQ-19`, `plan-session_list_width/REQ-20`, `plan-session_list_width/REQ-28`, `plan-session_list_width/REQ-29`, `plan-session_list_width/REQ-30`, `plan-session_list_width/REQ-31`, `plan-session_list_width/REQ-32`, `plan-session_list_width/REQ-33`, `plan-session_list_width/REQ-36`
- `plan-ui_restyle/REQ-34`, `plan-ui_restyle/REQ-35`
- `plan-dark_blue_theme/REQ-31`, `plan-dark_blue_theme/REQ-38`
- `plan-macos_support/REQ-49`, `plan-macos_support/REQ-50`, `plan-macos_support/REQ-59` to `plan-macos_support/REQ-62`, `plan-macos_support/REQ-64`
- `plan-ui_transitions/REQ-6`, `plan-ui_transitions/REQ-11`, `plan-ui_transitions/REQ-12`, `plan-ui_transitions/REQ-13`, `plan-ui_transitions/REQ-28`, `plan-ui_transitions/REQ-33`
- `plan-dark_blue_theme/REQ-1`, `plan-dark_blue_theme/REQ-2`, `plan-dark_blue_theme/REQ-26`, `plan-dark_blue_theme/REQ-27`, `plan-dark_blue_theme/REQ-28`, `plan-dark_blue_theme/REQ-29`
- `plan-popup_glass/REQ-1`, `plan-popup_glass/REQ-2`, `plan-popup_glass/REQ-6`
- `plan-cool_slate_light/REQ-11`, `plan-cool_slate_light/REQ-14`, `plan-cool_slate_light/REQ-17` to `plan-cool_slate_light/REQ-20`, `plan-cool_slate_light/REQ-23` to `plan-cool_slate_light/REQ-25`
- `plan-terminal_overflow/REQ-1` to `plan-terminal_overflow/REQ-10`
- `plan-terminal_clip/REQ-1` to `plan-terminal_clip/REQ-12`
- `plan-session_activity/REQ-27`, `plan-session_activity/REQ-48`
- `plan-remote_access/REQ-23`, `plan-remote_access/REQ-35`, `plan-remote_access/REQ-36`, `plan-remote_access/REQ-41`, `plan-remote_access/REQ-42`, `plan-remote_access/REQ-43`, `plan-remote_access/REQ-44`
- `plan-android_install/REQ-5`
