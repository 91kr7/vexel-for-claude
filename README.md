# Vexel for Claude

**One window for all your Claude Code sessions.** Run several interactive [Claude Code](https://code.claude.com) sessions side by side, see at a glance which ones are working, which need your input, and what each one costs.

[![CI](https://github.com/91kr7/vexel-for-claude/actions/workflows/ci.yml/badge.svg)](https://github.com/91kr7/vexel-for-claude/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
![Platform: Ubuntu, WSL, macOS and Windows](https://img.shields.io/badge/platform-Ubuntu%20%7C%20WSL%20%7C%20macOS%20%7C%20Windows-E95420)
![Node >= 22](https://img.shields.io/badge/node-%3E%3D22-339933)

<p align="center">
  <img src="docs/screenshots/session-dark.png" alt="Vexel for Claude: the session list with sessions that need input, work, idle and ended, next to a Claude Code terminal" width="900">
</p>

<table>
  <tr>
    <td width="50%"><img src="docs/screenshots/git-explorer-dark.png" alt="The Git explorer History tab: a commit graph with merged branches"><br><sub><b>Git explorer, History.</b> The commit graph with branches and merges.</sub></td>
    <td width="50%"><img src="docs/screenshots/git-changes-dark.png" alt="The Git explorer Changes tab: staged and unstaged files and a diff"><br><sub><b>Git explorer, Changes.</b> Staged and unstaged files with their diff.</sub></td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/screenshots/resume-dark.png" alt="The Resume Session popup with favorites and the project path of each group"><br><sub><b>Resume Session.</b> Past sessions by project, with favorites and search.</sub></td>
    <td width="50%"><img src="docs/screenshots/new-session-dark.png" alt="The New Claude Code Session popup with recent projects and folders"><br><sub><b>New session.</b> Recent projects and a folder browser.</sub></td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/screenshots/settings-light.png" alt="The Settings popup in the Light theme with the three themes and two window looks"><br><sub><b>Settings, Light theme.</b> Three themes and two window looks.</sub></td>
    <td width="50%"><img src="docs/screenshots/session-dark-blue.png" alt="The Dark Blue theme with a session that waits for a permission"><br><sub><b>Dark Blue theme.</b> A session that waits for your answer.</sub></td>
  </tr>
</table>

<sub>Screenshots of the app with demo data: the projects, sessions, git history and terminal text are simulated.</sub>

> **Not affiliated with Anthropic.** Vexel for Claude is an independent, community project that drives the official `claude` command-line tool. "Claude" and "Claude Code" are trademarks of Anthropic, PBC.

## Why

Claude Code is a terminal tool. When you work on several tasks at once you end up with a pile of terminal tabs and no idea which one is waiting for you. Vexel puts them in one place and tells you when one needs attention.

## Features

- **Hosted sessions** – start Claude Code sessions inside the app, each in a real pseudo-terminal rendered with xterm.js.
- **External sessions** – sessions you started in another terminal show in their own group, and you can read them. Past sessions come from Claude Code's own history, and you can resume them.
- **Session states** – working, needs input, idle, ended. A badge counts the sessions waiting for you. A session that needs input shows which tool waits, and a **Reply** button.
- **Running tool** – a working session shows the tool it runs now, for example `Bash: npm test`.
- **Live activity** – a working session shows the latest text Claude wrote, also from a running subagent. After 5 minutes with no activity it says what the session is waiting for.
- **Subagents** – a panel next to the terminal lists the subagents running now, nested under their parent, with their task, model, duration and running tool. Click one to read its conversation live.
- **Notifications** – a snackbar in the page, and in the desktop app system notifications and a tray icon (in the menu bar on macOS), when a session needs your input.
- **Context, tokens and cost** – context window occupancy, tokens consumed and an estimated cost for every session, subagents included.
- **Plan usage** – your Claude plan limits and when they reset.
- **Git explorer** – the changes of the session's folder (staged and unstaged, with diffs) and its history as a commit graph with merges. A folder with several git repositories shows each repository in its own colour, and you can filter by repository. It refreshes at the end of each turn.
- **Projects** – a list of your projects with search and favorites. The new-session popup lists your recent projects and lets you browse folders.
- **Resume** – a popup with your past sessions grouped by project, with search, a star to mark favorites, and an *Only Favorites* filter.
- **Organise** – rename a session with the pencil on its entry, mark favorites, drag entries to reorder them, and resume or dismiss ended sessions.
- **Terminal comforts** – search, font zoom, clickable links, drag and drop files into the terminal.
- **Settings** – *Appearance* (Light, Dark and Dark Blue themes, and a macOS or Windows 11 window look), *Shortcuts* (change any key), *Updates* (check for a newer version) *Processes* (see the processes of the app and end one) and *Sessions* (restore the open sessions at startup).
- **Updates** – at launch the app checks GitHub for a newer release and shows the changelog of every release you miss.
- **Keyboard first** – a shortcut for navigation and for the main session actions. Open *Settings → Shortcuts* to see and change them.
- **Soft animations** – dialogs, panels and lists move gently. They turn off when your system asks for reduced motion.

## Platform support

| Platform | Status |
|----------|--------|
| **Ubuntu** | Fully supported. Developed and tested on Ubuntu 24.04 LTS (X11) |
| Other Linux distributions | Should work, but untested |
| **macOS 27 Golden Gate** (Apple silicon) | Fully supported since v2.0.0, as the desktop app and in the browser |
| Earlier macOS versions, Intel Macs | Untested |
| **Windows with WSL 2** | Works since v0.4.0. Run Vexel in a Linux distribution under WSL 2. The desktop window shows through WSLg. There are no system notifications unless a notification service runs |
| **Windows 11** (x64, native) | Supported, as the desktop app and in the browser, with sessions on Windows and in your WSL 2 distributions |
| Windows 10, Windows on ARM, WSL 1 | Not supported |

On Linux, system notifications go through D-Bus (`org.freedesktop.Notifications`) and the application-menu entry is a freedesktop `.desktop` file. WSL is a Linux environment, so the same code runs there.

On macOS, Vexel follows the conventions of the Mac: the tray icon sits in the menu bar, notifications go to Notification Center, the app shortcuts use ⌘ instead of Ctrl, ⌘W closes the window to the menu bar and ⌘Q quits. In the terminal, Ctrl keys still reach Claude Code and Option types the characters of your keyboard layout. The window keeps the app's own red, yellow and green dots, so the green dot maximizes the window and never opens full screen. You build the Mac app from the repository on your own Mac: it is not signed or notarized, and there is no `.dmg` or App Store version.

On native Windows, Vexel follows the conventions of Windows: the tray icon sits in the notification area, notifications go to the Windows notification center, `npm run desktop:install` adds a Start menu shortcut, and the first look is *Windows 11*. Windows keeps its own keys: Windows-key combinations, Alt+Tab, Alt+F4, Ctrl+Esc and every Ctrl+Alt combination (Windows reads Ctrl+Alt as AltGr) cannot be app shortcuts.

The WSL integration works from the native Windows app:

- **New sessions** – pick *Windows* or a WSL 2 distribution for each session, and browse its folders with Linux paths. A session in a distribution runs `claude` inside that distribution.
- **External and past sessions** – sessions you started in a WSL terminal show in the list and you can read them live. The resume popup shows the history of each distribution.
- **Every feature on WSL projects** – the git explorer shows what the `git` of the distribution shows, the *Processes* section marks each Claude session with its environment, and usage and cost work as for any session. *Plan usage* uses your Windows login of Claude Code; without one, the login of a running distribution.
- **Claude Code only in WSL** – the app works also when Claude Code is not installed on Windows.

Limits on Windows:

- Only Windows 11 on x64 with WSL 2 is tested.
- The app is not signed and has no installer: Windows SmartScreen may warn you at the first launch. The Start menu shortcut runs the code of the repository, so run `npm run desktop:install` again after you move it.
- The same folder seen from Windows (`C:\x`) and from WSL (`/mnt/c/x`) counts as two projects, as Claude Code keeps two histories.
- The first action in a stopped distribution waits for it to start.
- Windows 11 may hide the tray icon in the overflow area of the taskbar.
- No Snap layouts menu on the window buttons, no real Mica and no Windows accent colour: the *Windows 11* look is a style.

## Requirements

- **Ubuntu** (or another Linux desktop, or a Linux distribution under WSL 2), **macOS 27 Golden Gate** on Apple silicon, or **Windows 11** on x64
- **Node.js 22 or newer**
- The [`claude` CLI](https://code.claude.com/docs/en/setup) installed and logged in. On Windows, on Windows itself, inside a WSL 2 distribution, or both
- On Linux, build tools for the native `node-pty` module (`build-essential` and `python3` on Debian/Ubuntu). On macOS and on Windows x64, `node-pty` comes prebuilt
- On Windows, optional: [Git for Windows](https://git-scm.com/download/win) for the git explorer of Windows projects, and `git` inside each distribution for its projects

## Install and run

```bash
git clone https://github.com/91kr7/vexel-for-claude.git
cd vexel-for-claude
npm install
npm run build
```

Then pick how you want to use it:

```bash
# Desktop window with tray icon (Electron). Starts the backend for you.
npm run desktop

# Linux: add a "Vexel for Claude" entry to your application menu
# macOS: add the "Vexel for Claude" app to ~/Applications, to open it from Spotlight or the Dock
# Windows: add a "Vexel for Claude" shortcut to your Start menu (no admin rights needed)
npm run desktop:install

# Or in a browser, at http://127.0.0.1:4001
npm start
```

Closing the desktop window does not stop your sessions: they keep running in the background and the tray icon brings the window back. Quit from the tray icon to stop them. On macOS, a click on the Dock icon also brings the window back, and ⌘Q quits.

The Mac app finds `claude`, `git` and your other tools also when you open it from the Dock or Spotlight: it takes its `PATH` from your login shell.

On Windows, run the same commands in PowerShell or in Windows Terminal, in a folder on the Windows drive (not inside a distribution). The app opened from the Start menu takes its `PATH` from your Windows user settings, so it finds the tools you installed after you logged in.

### Development

```bash
npm run dev          # backend + Vite dev server with hot reload
npm run build        # type-check and build the web client
npm test             # unit tests (run `npm run build` once first)
npm run test:e2e     # browser end-to-end tests (use a fake Claude CLI, never the real one)
```

To make the screenshots of this README again, run `npm run build && npx tsx e2e/readme-screenshots/capture.ts`. It starts its own demo server with invented data and never touches your sessions.

### Configuration

| Variable | Purpose |
|----------|---------|
| `PORT` | Backend port (default `3000`; `npm start` uses `4001`) |
| `CLAUDE_CONFIG_DIR` | Claude Code's config folder (default `~/.claude`) |
| `AI_CLIENT_CLAUDE_CLI` | Path of the `claude` executable to launch |
| `AI_CLIENT_WSL_CLAUDE_CLI` | On Windows, the `claude` command to launch inside a distribution (default `claude`) |
| `AI_CLIENT_DATA_DIR` | Where Vexel stores its own data (session names, favourites) |
| `AI_CLIENT_RELEASE_SOURCE_URL` | Where Vexel looks for newer releases (default: the GitHub releases of this project) |

## Privacy and security

Please read this before you install.

- **Local only.** The backend listens on `127.0.0.1` and rejects requests whose `Host` or `Origin` is not local, so other websites and other machines cannot reach your sessions.
- **It reads your Claude Code files.** To list sessions and compute usage it reads the transcripts under `~/.claude` (read-only). On Windows it also reads the `~/.claude` folder of each running WSL distribution, through `\\wsl.localhost`.
- **It reads your Claude login token (for plan usage only).** The "Plan usage" view reads `claudeAiOauth.accessToken` from `~/.claude/.credentials.json` (on Windows, when that file has no login, from the same file of a running WSL distribution), or on macOS, where Claude Code keeps its login in the Keychain, from the Keychain item `Claude Code-credentials` (macOS may ask you to allow it). It sends the token to `https://api.anthropic.com/api/oauth/usage`, the same endpoint Claude Code's `/usage` uses. The token never reaches the browser page and is never stored. That endpoint is undocumented, so it may change or stop working at any time, and you should decide for yourself whether you are comfortable with this use of your token.
- **It checks GitHub for updates.** At launch, and when you press *Check for Updates*, Vexel asks `https://api.github.com` for the latest release of this project and its changelogs. The request carries no token and no data about you or your sessions. These two requests are the only outbound network requests the app makes.
- **Hooks.** To know when a session needs input, Vexel starts the sessions it hosts with a temporary settings file that registers Claude Code hooks pointing at its own local backend. Your own `~/.claude/settings.json` is not modified. A session in a WSL distribution writes its hook events to files in the `/tmp` of that distribution, which the Windows backend reads: nothing in WSL connects to Windows, and the default WSL network settings need no change.
- **Session content is sensitive.** Terminals, transcripts and git diffs can contain secrets. Be careful with screen sharing.

Found a vulnerability? See [SECURITY.md](SECURITY.md).

## Project layout

```
src/server/   Fastify backend: sessions, PTYs over WebSocket, git, history, usage
src/web/      React + Vite client
src/desktop/  Electron shell: window, tray, notifications
e2e/          Playwright end-to-end tests
.sdd/         Specs, plans and analyses the app was built from
.claude/      The spec-driven development workflow (agents, commands, conventions) used to build it
```

The project was developed with a spec-driven workflow: every feature has a written analysis, a plan and component specs under `.sdd/`, and the code is derived from them. They double as documentation of why things work the way they do.

## Contributing

Contributions are welcome. Read [CONTRIBUTING.md](CONTRIBUTING.md) first, and please open an issue before starting a large change.

## Third-party software

See [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md) (Roboto fonts, Lucide icons).

## License

[MIT](LICENSE) © 2026 91kr7
