---
module: desktop
component: DesktopApp
type: Electron main process
---

# DesktopApp

**Purpose** → the desktop application: one window that shows the client page served by the backend.

## Contract

- launch → it shows the TrayIcon with no session that needs input, and opens one window "Vexel for Claude", 1280 × 800, on the StartupPage in the loading state. The window opens not maximized, also when the desktop maximizes new frameless windows by itself (GNOME `auto-maximize`): the app undoes a maximize it did not ask for in the first 2 s after it creates the window, then keeps 1280 × 800, centred, against the size the desktop restores in the next second. Windows never maximizes a new window by itself: there the app undoes nothing, so a Win+Up right after the launch stays. The window has no native frame, so the desktop draws no title bar. It has the AppIcon and the DesktopBridge preload. It shows no menu bar, also on Alt: the application menu stays and its keys keep working.
- on Windows, from the start of the app → it sets the AppUserModelID `WINDOWS_APP_USER_MODEL_ID` (MenuEntry), the one of the Start menu shortcut. So the taskbar shows the window with the name and icon of the shortcut. The window icon is the AppIcon ICO.
- the window on macOS → no native title bar and no native window buttons: the top bar of the page draws the window buttons (TopBar, module app). The window cannot go full screen, and it resizes from every edge and corner. Linux keeps its window options.
- the window on Windows → no native title bar, but the behaviours of a system frame (thick frame): it resizes from every edge and corner, Win+arrow keys snap it, a drag of the top bar to a screen edge snaps it, and a double click on a drag area maximizes or restores it once, by the Windows title bar action. The window buttons of the page (TopBar, module app) close it to the tray, minimize it, and maximize or restore it.
- a double click on a drag area on macOS → the window maximizes, or restores when it is maximized, as on Linux. The app sets its own `AppleActionOnDoubleClick` to `Maximize` at launch, so the macOS setting for a double click on a title bar (minimize, fill, nothing) does not apply to it. The system-wide setting does not change.
- the application menu → the Electron default menu without "Actual Size", "Zoom In" and "Zoom Out". So Ctrl+=, Ctrl++, Ctrl+- and Ctrl+0 never zoom the page and reach the page as plain keys. The other menu items and their keys stay as they are.
- the application menu on macOS → the MacAppMenu, with the app's quit request as its `quit` action. So ⌘Q asks and quits as "Quit" in the TrayIcon does, and ⌘W closes the window to the menu bar.
- then it runs `launchBackend` with the repository folder and the log file `backend.log` in the Electron logs folder.
  - on macOS the started server gets the environment of `readLoginShellEnvironment` (LoginShellEnvironment), read once from the start of the app, so a session finds the tools of the user's shell also when the app opens from the Dock or Spotlight. The read ends within 3 s; on failure the server gets the app's own environment.
  - on Linux the started server gets the app's own environment; the login shell is not read.
  - on Windows the started server gets the environment of `readWindowsPathEnvironment` (LoginShellEnvironment), read once from the start of the app: the `PATH` of a new terminal, also when the app opens from the Start menu.
  - on Windows, a `--ai-client-node=<path>` argument of the launch (the Start menu shortcut, MenuEntry) is the Node that runs the server. Without it the BackendLauncher default applies.
  - ready → it starts the AttentionClient on the backend origin, then the window loads `<origin>/`, the client page of the backend.
  - failed → the window shows the StartupPage in the error state, with the output lines.
- the page asks to open a new window (`window.open`, a link with a target):
  - an `http` or `https` address → it opens in the system default browser.
  - any other address → nothing opens.
  - in both cases no Electron window opens and the client window stays on its page.
- a second launch while the app runs → the running app restores, shows and focuses its window, also when the window is hidden. The second launch exits and opens no window.
- closing the window (the desktop's close shortcut and the red window button included) → the window hides and the app keeps running, with the backend and its sessions. The page stays loaded.
- "Open Window" in the TrayIcon → the same as a second launch: the window restores, shows and focuses.
- a click on the Dock icon on macOS, or an open from Spotlight or Launchpad while the app runs → the same as "Open Window", also when the window is closed to the menu bar.
- quit request ("Quit" in the TrayIcon, "Quit Vexel for Claude" or ⌘Q in the MacAppMenu, or any other quit of the app):
  - it runs `confirmQuit` (QuitCheck) with the ready backend, and the native message box as `ask`.
  - `false` → the app keeps running, nothing changes.
  - `true` → `stopStartedBackend` (BackendLauncher), then the window and the TrayIcon close and the app exits.
  - a quit request while one is already running is ignored.
- quit during the backend start → no confirmation; the server that the launcher is starting is stopped.

Window buttons:

- after it creates the window, it connects the WindowActions to it, with `ipcMain`. The page closes, minimizes, and maximizes or restores the window through them.
- the quit request of the page (after the user terminated the current instance) → no QuitCheck question: `stopStartedBackend`, then the window and the TrayIcon close and the app exits. A backend that the app did not start gets no signal; the app quits anyway. A second request while it runs is ignored.

Notifications:

- one NotificationRules and one SystemNotifications (app name "Vexel for Claude", icon the AppIcon PNG).
- on macOS and Windows, SystemNotifications connects to one NotificationCenterServer on Electron notifications, so the notifications show in Notification Center or the Windows notification centre. On Windows the server gets `windows: true`. On Linux it keeps its D-Bus default.
- to the rules go: the events and the lists of the AttentionClient, each change of the window focus, and each open session that the page reports through the DesktopBridge.
- the window has the focus → it is focused, visible and not minimized. The focus is read again on `focus`, `blur`, `hide` and `minimize` of the window.
- the commands of the rules go to SystemNotifications, with their `replaces`:
  - `show` → the session, the kind and the NotificationTexts of the event.
  - `show-group` → the session, the kind and the grouped NotificationTexts of the events.
  - `close` → the session.
- a notification that the desktop closes by itself → the rules get `notificationClosed` with its session.
- a click on a notification → the same as "Open Window", then it sends the session id to the page on `desktop-bridge:open-session`. On macOS the app first comes in front of the other apps (`app.focus` with `steal`). On Windows the window comes in front of the other apps, also when another app has the focus.
- on macOS, with the window hidden, the notifications, the sound request and the remote notification keep the timing of Linux. The app takes no power assertion: it never keeps the Mac awake.

Sound:

- one SoundRule. It gets every event of the AttentionClient, whatever the window focus, before the NotificationRules.
- `true` → it sends `desktop-bridge:play-sound` to the page of the window, also when the window is hidden or minimized. The page plays the sound (useNeedsInputSound, module app).
- an event while the window still shows the StartupPage → no sound. Its notification still shows.

Remote notification settings:

- one RemoteSettingsStore on the file `remote-notifications.json` in the Electron user data folder.
- `desktop-bridge:remote-settings-read` (invoke) → the answer is `read()` of the store.
- `desktop-bridge:remote-settings-save` (invoke) with a value → `save()` of the store with the value that `parseRemoteSettings` gives. A value it rejects saves nothing.
- `desktop-bridge:remote-test` (invoke) → it reads the store, then `publishToNtfy` (NtfyPublisher) with its topic URL and token, the title "Vexel for Claude" and the message "Test notification. Remote notifications reach this device.", default priority. The answer is the `PublishResult`. It works with the remote switch on or off.
- the three channels answer before the client page loads: they are ready when the window opens.

Remote notification:

- one RemoteRule. It gets every event and every list of the AttentionClient, whatever the window focus, before the SoundRule, the NotificationRules and the TrayIcon.
- on its "send" → `sendRemoteNotification` (RemoteNotifier) with the RemoteSettingsStore and `publishToNtfy`. It is started and not awaited: the sound, the notifications and the tray never wait for it.
- a failed send → at most one line in the main process output, with no token. Nothing shows in the app and nothing is sent again.

Tray:

- each list of the AttentionClient → the TrayIcon gets the icon, the tooltip and the menu of that list. This happens whatever the window focus.
- the icon file → `menuBarIconFile` on macOS, `windowsTrayIconFile` on Windows, `trayIconFile` on Linux (TrayIcon).
- on Windows, a left click on the tray icon → the same as "Open Window"; a right click opens the tray menu.
- a session entry of the tray menu → the same as a click on a notification of that session.

## Rules and invariants

- One running app per user session.
- The page in the window has no Node access (Electron defaults: context isolation, sandbox). It gets only the DesktopBridge.
- An open-session report from another web contents than the window's is ignored.
- A read or a save of the remote settings, or a test request, from another web contents than the window's is refused: the read gives no settings, the save writes nothing and the test sends nothing (the answer is empty).
- The backend runs outside Electron, with the system Node. node-pty therefore keeps its Node build.
- A backend that the app did not start keeps running after the app quits, with its sessions.
- The app quits only from a quit request, never because its window closes.
- Without the native frame, the window keeps: the resize from every edge and corner, its name "Vexel for Claude" in the task switcher and the dock, and the desktop's window shortcuts. The page moves it through its drag areas (TopBar, StartupPage).

## Dependencies

- BackendLauncher, LoginShellEnvironment, MenuEntry, StartupPage, AppIcon, TrayIcon, MacAppMenu, QuitCheck, NotificationCenterServer
- DesktopBridge, WindowActions, AttentionClient, NotificationRules, NotificationTexts, SystemNotifications, AttentionIcon, SoundRule, RemoteSettingsStore, NtfyPublisher, RemoteRule, RemoteNotifier

## Requirements served

- `plan-desktop_app/REQ-1`, `plan-desktop_app/REQ-3`, `plan-desktop_app/REQ-4`, `plan-desktop_app/REQ-6`, `plan-desktop_app/REQ-7`, `plan-desktop_app/REQ-9`, `plan-desktop_app/REQ-11`, `plan-desktop_app/REQ-12`, `plan-desktop_app/REQ-13`, `plan-desktop_app/REQ-14`, `plan-desktop_app/REQ-15`, `plan-desktop_app/REQ-16`, `plan-desktop_app/REQ-17`
- `plan-session_notifications/REQ-1`, `plan-session_notifications/REQ-3`, `plan-session_notifications/REQ-4`, `plan-session_notifications/REQ-12`, `plan-session_notifications/REQ-13`, `plan-session_notifications/REQ-25`, `plan-session_notifications/REQ-28`
- `plan-session_notifications/REQ-30`, `plan-session_notifications/REQ-32`, `plan-session_notifications/REQ-33`, `plan-session_notifications/REQ-34`, `plan-session_notifications/REQ-36`
- `plan-mac_title_bar/REQ-1`, `plan-mac_title_bar/REQ-2`, `plan-mac_title_bar/REQ-3`, `plan-mac_title_bar/REQ-4`, `plan-mac_title_bar/REQ-5`, `plan-mac_title_bar/REQ-16`, `plan-mac_title_bar/REQ-17`, `plan-mac_title_bar/REQ-18`, `plan-mac_title_bar/REQ-21`
- `plan-terminal_addons/REQ-9`, `plan-terminal_addons/REQ-11`, `plan-terminal_addons/REQ-12`, `plan-terminal_addons/REQ-39`
- `plan-app_processes/REQ-26`
- `plan-input_sound/REQ-1`, `plan-input_sound/REQ-2`, `plan-input_sound/REQ-3`
- `plan-macos_support/REQ-19`, `plan-macos_support/REQ-20`, `plan-macos_support/REQ-21`, `plan-macos_support/REQ-22`, `plan-macos_support/REQ-23`, `plan-macos_support/REQ-24`, `plan-macos_support/REQ-25`, `plan-macos_support/REQ-26`, `plan-macos_support/REQ-29`, `plan-macos_support/REQ-30`, `plan-macos_support/REQ-31`, `plan-macos_support/REQ-32`, `plan-macos_support/REQ-33`, `plan-macos_support/REQ-34`, `plan-macos_support/REQ-35`, `plan-macos_support/REQ-39`, `plan-macos_support/REQ-40`, `plan-macos_support/REQ-41`, `plan-macos_support/REQ-42`, `plan-macos_support/REQ-44`, `plan-macos_support/REQ-46`, `plan-macos_support/REQ-47`, `plan-macos_support/REQ-48`
- `plan-windows_native/REQ-19`, `plan-windows_native/REQ-20`, `plan-windows_native/REQ-21`, `plan-windows_native/REQ-22`, `plan-windows_native/REQ-23`, `plan-windows_native/REQ-24`
- `plan-windows_native/REQ-27`, `plan-windows_native/REQ-30`, `plan-windows_native/REQ-31`, `plan-windows_native/REQ-32`, `plan-windows_native/REQ-33`, `plan-windows_native/REQ-34`
- `plan-windows_native/REQ-35`, `plan-windows_native/REQ-36`
- `plan-windows_native/REQ-41`, `plan-windows_native/REQ-42`, `plan-windows_native/REQ-43`, `plan-windows_native/REQ-45`
- `plan-remote_notifications/REQ-11`, `plan-remote_notifications/REQ-12`, `plan-remote_notifications/REQ-15`, `plan-remote_notifications/REQ-16`, `plan-remote_notifications/REQ-17`
- `plan-remote_notifications/REQ-19`, `plan-remote_notifications/REQ-20`, `plan-remote_notifications/REQ-26`, `plan-remote_notifications/REQ-28`, `plan-remote_notifications/REQ-29`, `plan-remote_notifications/REQ-37`, `plan-remote_notifications/REQ-38`, `plan-remote_notifications/REQ-39`
