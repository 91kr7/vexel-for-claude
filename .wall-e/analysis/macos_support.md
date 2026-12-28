---
request_slug: macos_support
date: 2026-12-01
type: evolution
size: ordinary
reference: .wall-e/analysis/desktop_app.md
---

# Analysis — The app on macOS Golden Gate

## Request

> attualmente questa app è funzionante per Linux! voglio adattarla per andare anche su macos Golden Gate!

## Reference

[desktop_app.md](desktop_app.md) → the desktop app starts the backend, keeps one instance, and has a tray icon that reopens the window or quits. It runs only on the user's Linux machine (line 66) and leaves other operating systems out of scope (line 85). [mac_title_bar.md](mac_title_bar.md) (line 101) and [app_processes.md](app_processes.md) (line 104) also leave macOS out. [wsl_support.md](wsl_support.md) added WSL, and the app stayed a Linux app.

Changes:
- The browser client and the desktop app also run on macOS Golden Gate, with the features they have on Linux.
- On macOS, the app follows the conventions of the Mac where the human chose to: Cmd keys, the menu bar, the Dock, Notification Center.
- Ubuntu and WSL keep every behaviour they have today.

## Summary

Make Vexel for Claude work on macOS Golden Gate (macOS 27) on Apple silicon, as both the browser client and the desktop app. Every feature it has on Linux keeps working there, and Linux keeps working as today.

## Requirements

### Functional

Parity
- Every feature of the client must work on macOS as it does on Linux. This includes hosted and external sessions, resume, the git explorer, usage, the settings, the update notice and remote notifications.
- The browser client must work on macOS, served by the backend running on the Mac.
- The backend must keep the current access limit on macOS: reachable from the local machine only.

Launch and install
- The user must be able to install the desktop app by hand from the repository, among the Mac's applications.
- The app must then appear in the Applications folder and in Spotlight, with its name and icon.
- On macOS, the desktop app must start the backend, reuse a running backend, and keep a single instance, as in [desktop_app.md](desktop_app.md), lines 41-44.
- Hosted sessions started from the desktop app must find Claude Code, git and the user's tools as a session started from the user's terminal does. This must hold also when the app was launched from the Dock or Spotlight.

Window
- The window must have the title bar of [mac_title_bar.md](mac_title_bar.md): no native title bar, and the three dots drawn by the app at the left end of the top bar.
- The red, yellow and green dots must close to the tray, minimize, and maximize or restore, as on Linux. The green dot must not open full screen.
- The native macOS window buttons must not show.
- Drag, double click and resize from the edges must work as on Linux.
- The Windows 11 look must stay available on macOS, with its own buttons at the right end, as on Linux.

Menu bar and Dock
- On macOS, the tray icon must live in the menu bar at the top of the screen.
- The menu bar icon must keep every tray feature: reopen, quit, the attention look, the count in the tooltip, and one entry for each session that needs input ([session_notifications.md](session_notifications.md), lines 71-78).
- The menu bar icon must stay readable on a light and on a dark menu bar.
- A click on the app's Dock icon must reopen the window when it is closed to the menu bar.
- Cmd+W must close the window to the menu bar, like the red dot. The backend and every session keep running.
- Cmd+Q must quit the app with the same confirmation as the quit action of the menu bar icon ([desktop_app.md](desktop_app.md), lines 51-52).

Notifications and sound
- On macOS, the system notifications of [session_notifications.md](session_notifications.md) must appear in Notification Center. The same events, text, replacement, grouping and click rules apply.
- A click on a notification must bring the window to the front and open that session.
- When the user refuses notifications for the app, the app must keep working and log the failure as on Linux ([wsl_support.md](wsl_support.md), lines 44-46).
- The needs-input sound of [input_sound.md](input_sound.md) must play on macOS.

Keys on macOS
- On macOS, every client shortcut that uses Ctrl on Linux must use Cmd instead. This covers the terminal search, the terminal zoom and Cmd+click on terminal links.
- On macOS, no client shortcut may use Option with a letter or a digit alone, because Option types characters there.
- On macOS, no client shortcut may use a key that macOS keeps for itself, such as Cmd+Q, Cmd+W, Cmd+H, Cmd+M, Cmd+Tab, Cmd+Space or Ctrl+arrows ([Mac keyboard shortcuts](https://support.apple.com/en-us/102650)).
- On macOS, no client shortcut may use a key that the browser keeps for itself, such as Cmd+T or Cmd+N.
- The shortcuts panel and the tooltips must show the keys of the platform in use: the Mac keys on macOS, the current keys on Linux.
- The shortcuts setting must reject the macOS system keys on macOS, as it rejects the GNOME keys on Linux ([settings_dialog.md](settings_dialog.md), line 82).
- In the terminal of a hosted session, Ctrl keys must reach Claude Code as on Linux, Ctrl+C included.
- In the terminal, Option must type the characters of the keyboard layout, as in the macOS Terminal. Examples on the Italian layout: @ # [ ] { }.
- Cmd+C must copy the selected text and Cmd+V must paste, in the terminal and in every text field.
- A file dropped on the terminal must insert its path quoted as the macOS Terminal does.

Processes and credentials
- The Processes section of [app_processes.md](app_processes.md) must work on macOS, with the same kinds of process, marks and Terminate rules.
- The usage limits view of [usage_limits.md](usage_limits.md) must work with the Claude Code login that macOS keeps in the Keychain.
- The client must not copy that login out of the Keychain into a file.

Linux
- Ubuntu and WSL must keep every behaviour they have today, keys included.
- No change made for macOS may replace a Linux behaviour with the macOS one.

### Non-functional

- On macOS, the window must show the session list within about 5 seconds of the launch, backend start included, as on Linux.
- On macOS, a notification must appear within 5 seconds of the state change, as on Linux.
- On macOS, every shortcut must work on the Italian and on the US Mac keyboard layouts.

## Assumptions

- This is an evolution, not a fix. Three analyses leave macOS out of scope, so macOS support is a new capability. The gatekeeper decided this.
- The window keeps the dots drawn by the app, as on Linux. It shows no native macOS buttons, so the green dot has no full screen and no tiling menu. The human decided this.
- On macOS the client shortcuts use Cmd in place of Ctrl. In the terminal, Ctrl stays with Claude Code and Option types characters. The human decided this.
- The app runs from the repository on the user's Mac and is installed by hand, as on Linux. The human decided this.
- Only macOS Golden Gate on Apple silicon is verified. The human decided this.
- A Linux shortcut that uses Alt gets a Mac key chosen by the later phases, inside the rules above.
- Claude Code keys that use Alt may not work through Option in the hosted terminal. That is also the default of the macOS Terminal.
- While the app runs, its icon stays in the Dock, also when the window is closed to the menu bar. Most Mac apps behave this way.
- The browser client on macOS keeps the shortcuts of the desktop app, as on Linux ([keyboard_shortcuts.md](keyboard_shortcuts.md), line 59).
- The app uses the Claude Code files and folders of the user's home on macOS, as on Linux.

## Constraints

- macOS Golden Gate is macOS 27. Its list of compatible Macs has only Apple silicon models ([MacRumors](https://macrumors.com/2026/06/08/apple-announces-macos-golden-gate)).
- On macOS, Claude Code keeps its login in the encrypted Keychain. On Linux it keeps it in `~/.claude/.credentials.json` ([Claude Code authentication](https://code.claude.com/docs/en/iam)).
- On macOS, the user chooses for each app between banners, which hide after a short time, and alerts, which stay until dismissed ([Notifications settings on Mac](https://support.apple.com/guide/mac-help/notifications-settings-on-mac-mh40583/mac)). So the needs-input notification stays on screen only with the alert style.
- The app has no Apple signature and no notarization.

## Risks

- macOS can ask the user to allow the app to read the Keychain. If the user refuses, the usage limits view shows no data.
- A copy of the app downloaded or sent from another Mac can be blocked by macOS, because it is not signed.
- A full menu bar, or the camera notch, can hide the menu bar icon. The user then reaches the sessions only from the Dock.
- macOS can slow down an app whose window is hidden. Notifications can then arrive later than 5 seconds.
- A change made for macOS can break Ubuntu or WSL, because most of the code is shared.
- The Mac and Linux keys differ. The shortcuts panel can show the keys of the wrong platform.

## Scope

In scope:
- The browser client and the desktop app on macOS Golden Gate, Apple silicon.
- Install by hand from the repository, among the Mac's applications.
- Menu bar icon, Dock icon, Cmd+W and Cmd+Q.
- Notification Center notifications and the needs-input sound.
- Mac keys for the client shortcuts and in the terminal.
- Processes section and usage limits view on macOS.
- No regression on Ubuntu and WSL.

Out of scope:
- Earlier macOS versions and Intel Macs.
- Apple signing, notarization, a .dmg, the App Store, and distribution to other users.
- Native macOS window buttons, native full screen and the tiling menu.
- Native Windows.
- Specific support for Safari.
- New features that do not exist on Linux.
- Starting the app at login.
