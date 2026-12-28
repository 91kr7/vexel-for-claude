---
slug: macos_support
date: 2026-12-01
spec: .wall-e/analysis/macos_support.md
status: validated
---

# Requirements — The app on macOS Golden Gate

Words used below, as in the spec:

- "macOS" → macOS Golden Gate (macOS 27) on Apple silicon. "Linux" → Ubuntu and WSL.
- "Menu bar icon" → the tray icon of the desktop app, as it shows in the macOS menu bar.
- "Closed to the menu bar" → the window is closed, and the app, the backend and the sessions keep running.
- "Client shortcut" → a row of the shortcut list of the client, terminal keys included.
- "Shortcuts panel" → the spec's name for the shortcut list. Today it is the "Shortcuts" section of the settings.
- "Mac keys" → the keys of the client shortcuts on macOS, in the key map of "Assumptions".
- "As on Linux" → the behaviour of today's app on Ubuntu, with its requirements in the earlier plans.

## Feature: Sessions on macOS

| ID | Requirement |
|----|-------------|
| REQ-1 | On macOS, the backend starts on the Mac and serves the browser client. |
| REQ-2 | On macOS, the backend accepts requests from the local machine only, as on Linux. |
| REQ-3 | On macOS, the user starts a hosted session, uses its terminal and stops it, as on Linux. |
| REQ-4 | On macOS, a Claude Code session that runs in another terminal shows in the list as an external session, with its project, state and conversation, as on Linux. |
| REQ-5 | On macOS, an external session whose terminal closes becomes an ended external entry, as on Linux. |
| REQ-6 | On macOS, resume works as on Linux, including the running-elsewhere warning of "Resume Here". |
| REQ-7 | On macOS, the git explorer of a session works as on Linux. |
| REQ-8 | On macOS, the choice of a project folder and the Projects view work as on Linux. |
| REQ-9 | On macOS, the settings and the update notice work as on Linux. |

## Feature: Processes on macOS

| ID | Requirement |
|----|-------------|
| REQ-10 | On macOS, the Processes section lists the app's processes with the same kinds as on Linux. |
| REQ-11 | On macOS, the Processes section shows the same marks as on Linux. |
| REQ-12 | On macOS, Terminate in the Processes section follows the same rules as on Linux. |

## Feature: Usage limits with the Keychain login

| ID | Requirement |
|----|-------------|
| REQ-13 | On macOS, the usage limits view shows the plan limits of the Claude Code login that macOS keeps in the Keychain. |
| REQ-14 | The client never writes the Keychain login, or a part of it, to a file. |
| REQ-15 | When macOS refuses the client access to the Keychain login, the usage limits view says that the limits are not available, and the rest of the client keeps working. |

## Feature: Install and launch of the desktop app

| ID | Requirement |
|----|-------------|
| REQ-16 | The user installs the desktop app by hand from the repository into the user's Applications folder. |
| REQ-17 | The installed app shows in the user's Applications folder and in Spotlight, with its name and icon. |
| REQ-18 | While the app runs, the Dock shows its name and icon, also when the window is closed to the menu bar. |
| REQ-19 | On macOS, launching the desktop app starts the backend when no backend runs. |
| REQ-20 | On macOS, when a backend already runs, the desktop app uses it and does not start a second one. |
| REQ-21 | On macOS, launching the desktop app while it runs shows the existing window and opens no second app. |
| REQ-22 | On macOS, when the backend cannot start, the window shows a message that says so. |
| REQ-23 | A hosted session started from the desktop app finds Claude Code, git and the user's tools as a session started from the user's terminal does, also when the app was launched from the Dock or Spotlight. |
| REQ-24 | On macOS, the window shows the session list within about 5 seconds of the launch, backend start included. |

## Feature: Window on macOS

| ID | Requirement |
|----|-------------|
| REQ-25 | On macOS, the window has no native title bar, and the top bar shows the red, yellow and green dots at its left end. |
| REQ-26 | On macOS, the native macOS window buttons never show. |
| REQ-27 | On macOS, the red dot closes the window to the menu bar. |
| REQ-28 | On macOS, the yellow dot minimizes the window. |
| REQ-29 | On macOS, the green dot maximizes the window, and restores it when it is maximized, and never opens full screen. |
| REQ-30 | On macOS, dragging an empty area of the top bar moves the window, and a double click on it maximizes or restores the window. |
| REQ-31 | On macOS, the user resizes the window from every edge and corner. |
| REQ-32 | On macOS, the Windows 11 look shows its own window buttons at the right end of the top bar, with the same actions as on Linux. |

## Feature: Menu bar and Dock

| ID | Requirement |
|----|-------------|
| REQ-33 | On macOS, while the desktop app runs, its tray icon shows in the menu bar at the top of the screen. |
| REQ-34 | The menu bar icon offers the reopen and the quit actions of the tray. |
| REQ-35 | The menu bar icon takes the attention look while at least one session needs input, and its normal look otherwise. |
| REQ-36 | The tooltip of the menu bar icon says how many sessions need input, as the tray tooltip does on Linux. |
| REQ-37 | The menu of the menu bar icon has one entry for each session that needs input, with the rules of the tray menu on Linux. |
| REQ-38 | The menu bar icon is readable in both looks, normal and attention, on a light and on a dark menu bar. |
| REQ-39 | A click on the Dock icon reopens the window when it is closed to the menu bar. |
| REQ-40 | In the desktop app on macOS, Cmd+W closes the window to the menu bar. |
| REQ-41 | In the desktop app on macOS, Cmd+Q quits the app with the same confirmation and the same effects as the quit action of the menu bar icon. |

## Feature: Notifications and sound on macOS

| ID | Requirement |
|----|-------------|
| REQ-42 | On macOS, the system notifications of the desktop app appear in Notification Center, for the same events and with the same text as on Linux. |
| REQ-43 | On macOS, the replacement, grouping and removal rules of the notifications are the same as on Linux. |
| REQ-44 | On macOS, a click on a notification brings the window to the front and opens that session, with the click rules of Linux. |
| REQ-45 | On macOS, when the user refuses notifications for the app, the app keeps working and writes the failure to its log as on Linux. |
| REQ-46 | On macOS, a notification appears within 5 seconds of the state change. |
| REQ-47 | On macOS, the needs-input sound plays as on Linux. |
| REQ-48 | On macOS, the remote notifications to the phone work as on Linux. |

## Feature: Mac keys for the client shortcuts

| ID | Requirement |
|----|-------------|
| REQ-49 | On macOS, each client shortcut that uses Ctrl on Linux uses Cmd in its place. |
| REQ-50 | On macOS, each client shortcut that uses Alt on Linux uses its Mac key. |
| REQ-51 | On macOS, no client shortcut uses Option with a letter or a digit alone. |
| REQ-52 | On macOS, no client shortcut uses a key that macOS keeps for itself. |
| REQ-53 | On macOS, no client shortcut uses a key that the browser keeps for itself. |
| REQ-54 | The shortcuts panel and every tooltip that shows a shortcut show the Mac keys on macOS and the Linux keys on Linux. |
| REQ-55 | The browser client on macOS uses the Mac keys, as the desktop app on macOS does. |
| REQ-56 | On macOS, the shortcuts setting rejects a combination that macOS or the browser keeps for itself, and names its owner. |
| REQ-57 | On macOS, the shortcuts setting rejects a combination without Cmd or Ctrl. |
| REQ-58 | On macOS, every client shortcut works on the Italian and on the US Mac keyboard layouts. |

## Feature: Terminal and text fields on macOS

| ID | Requirement |
|----|-------------|
| REQ-59 | On macOS, in the terminal of a hosted session, Ctrl keys reach Claude Code as on Linux, Ctrl+C included. |
| REQ-60 | On macOS, in the terminal, Option with a key types the character of the keyboard layout, as in the macOS Terminal. |
| REQ-61 | On macOS, Cmd+C copies the selected text, in the terminal and in every text field. |
| REQ-62 | On macOS, Cmd+V pastes, in the terminal and in every text field. |
| REQ-63 | On macOS, a file dropped on the terminal inserts its path in the form of the macOS Terminal. |
| REQ-64 | On macOS, Cmd+click on a link in the terminal opens it, as Ctrl+click does on Linux. |

## Rules for the whole port

These REQs hold after every batch. They close in the last batch (see `batches.md`).

| ID | Requirement |
|----|-------------|
| REQ-65 | On Ubuntu, every behaviour of the app stays as today, keys included. |
| REQ-66 | Under WSL, every behaviour of the app stays as today, keys included. |
| REQ-67 | The unit test suite passes on macOS. |
| REQ-68 | The unit test suite keeps passing on Linux. |

## Assumptions

All come from the spec, unless marked as a planner or gatekeeper decision. The gatekeeper validated REQ-1 to REQ-68 on 2026-12-01.

- **Mac key map (REQ-49, REQ-50).** Planner proposal, accepted as a gatekeeper decision on 2026-12-01: the spec leaves the keys to the later phases, and the map respects REQ-51, REQ-52 and REQ-59. Every Alt of a Linux default key becomes Ctrl+Cmd, on the same physical key. Every Ctrl becomes Cmd. Shift stays.

  | Linux default | Mac key |
  |---------------|---------|
  | Alt + L, C, I, N, H, E, R, A, S | ⌃⌘ + the same letter |
  | Alt+Up / Alt+Down | ⌃⌘↑ / ⌃⌘↓ |
  | Alt+1 … Alt+9 | ⌃⌘1 … ⌃⌘9 |
  | Alt+Shift+Q (stop) / Alt+Shift+W (dismiss) | ⌃⇧⌘Q / ⌃⇧⌘W |
  | Ctrl+Shift+F (terminal search) | ⇧⌘F |
  | Ctrl+= or Ctrl++ / Ctrl+- / Ctrl+0 (terminal zoom) | ⌘= or ⌘+ / ⌘- / ⌘0 |
  | Ctrl+Shift+L (terminal, focus the list) | ⇧⌘L |

  Ctrl+Cmd keeps clear of Option, which types characters (REQ-51, REQ-60), and of Ctrl alone, which goes to Claude Code (REQ-59). macOS uses Ctrl+Cmd only with F, D, Q and Space. The client does not use F and D. The stop key stays ⌃⇧⌘Q: it also needs Shift, so it is not the lock-screen key ⌃⌘Q.
- **Keys that macOS and the browser keep (REQ-52, REQ-53, REQ-56).** Planner decision. Lists used on macOS in place of the GNOME list. The Claude Code list stays as on Linux.
  - The browser → Cmd+T, N, L, R, D, F, G, P, S, O, Y alone. Cmd + any digit from 1 to 9 alone. Cmd+Shift+T, N, W. Cmd+[ and Cmd+]. Cmd+Option + Left, Right, I, J, C, U.
  - ⌘0 is not in the browser list. Gatekeeper decision (2026-12-01): on Linux the browser list does not reserve Ctrl+0, so on macOS ⌘0 stays the app's own key for "Default text size".
  - macOS → Cmd + any other letter alone (Cmd+Q, W, H, M, C, V, X, Z, A and the others). Cmd+Tab, Cmd+Shift+Tab, Cmd+`, Cmd+comma, Cmd+Space, Cmd+Option+Space. Cmd+Option+H, M, D, Esc. Cmd+Shift+Q, Z, 3, 4, 5, /. Ctrl+Cmd+Q, F, D, Space. Ctrl+Shift+Cmd+3, 4, 5. Ctrl + any arrow, also with Shift. Ctrl+Space, Ctrl+Option+Space.
- **Key text (REQ-54).** Gatekeeper decision (2026-12-01): the human chose the Mac conventions, and the symbols are the macOS idiom. On macOS the keys show with the Mac symbols in the Mac order ⌃ ⌥ ⇧ ⌘, then the key, for example ⇧⌘F. On Linux they keep today's text, for example Ctrl+Shift+F.
- **Platform of the keys (REQ-54, REQ-55).** The client chooses the Mac keys from the operating system of the machine that shows the page, not from the backend.
- **Keys the user changed.** A user key keeps the rules of its platform. The defaults and the checks of Linux do not change (REQ-65, REQ-66).
- **Applications folder (REQ-16, REQ-17).** Gatekeeper decision (2026-12-01). The app goes in `~/Applications`, the user's own Applications folder. The install needs no admin rights, as the Linux install in `~/.local/share/applications`. Spotlight and Launchpad index this folder. The `AI_CLIENT_APPLICATIONS_DIR` override of the Linux install stays. The app runs the code of the repository, as on Linux, so moving the repository needs a new install.
- **Tools of a hosted session (REQ-23).** Planner decision. The desktop app takes the `PATH` and the environment of the user's login shell, as a terminal does.
- **Menu bar icon click (REQ-34).** Planner decision. A click on the menu bar icon opens its menu, as other menu bar icons do on the Mac.
- **Notification lifetime (REQ-43).** macOS lets the user choose banners or alerts for each app. The needs-input notification stays on screen only with alerts. With banners it hides after the banner time and stays in Notification Center until the need is gone.
- **Dropped file (REQ-63).** Gatekeeper decision (2026-12-01): the spec asks for the form of the macOS Terminal, so the path is escaped, not quoted. The macOS Terminal puts a backslash before each space and each shell special character of the path, and adds a space after it. Several files give several paths, separated by a space.
- **Option keys of Claude Code (REQ-60).** Claude Code keys that use Alt may not work through Option in the terminal. The macOS Terminal behaves the same by default.
- **Dock icon (REQ-18).** The icon stays in the Dock while the app runs, also with the window closed to the menu bar.
- **Claude Code files.** The app uses the Claude Code files and folders of the user's home, as on Linux.
- **Unit suite (REQ-67, REQ-68).** The macOS run is on the human's Mac, with Node 22 (`source ~/.nvm/nvm.sh && nvm use 22`). The Linux run is the CI of the pull request (`ubuntu-latest`). The tests that fail today on macOS are part of this work.
- **Linux-only tests (REQ-67).** Gatekeeper decision (2026-12-01). A unit test that needs a facility that exists only on Linux runs only on Linux. Examples: a real D-Bus session bus, the real `/proc` of the machine. The test says so with a platform condition, for example `describe.skipIf(process.platform !== 'linux')`. The Linux CI keeps running it. Every other test passes on macOS with no condition, including the tests of shared code and of the new macOS code. A platform condition never hides a failure of shared code. Reason: the code under such a test never runs on macOS, so fakes of D-Bus or `/proc` would prove nothing.
- **Electron tests.** The tests that open the desktop window run in the Electron e2e group only, and only the human starts it (knowledge base `electron-e2e-separate`).

## Constraints on the whole plan

These are not REQs. They apply to every REQ above.

- No change made for macOS replaces a Linux behaviour. Linux keeps its current code path as the default (knowledge base `wsl-keeps-ubuntu-working`).
- Every requirement of the earlier plans stays true on Linux. On macOS they hold with the Mac keys and with the menu bar in place of the tray.
- Every new text of the UI is in English.
- Out of scope: the "Out of scope" list of the spec (`.wall-e/analysis/macos_support.md`, "Scope").
