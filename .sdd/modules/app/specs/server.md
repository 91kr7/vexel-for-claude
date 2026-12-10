---
module: app
component: Server
type: configuration
---

# Server

**Purpose** → the Fastify process: it wires the routes and serves the built page.

## Contract

- listens on `127.0.0.1` only, port from `PORT` (default `3000`).
- applies LocalAccessGuard to every request, for the port where it listens.
- development signal → `AI_CLIENT_VITE_DEV_PORT`, a port number. When it holds a valid port (1–65535), the guard also allows the origins of that port. Missing or invalid → no other origin. `NODE_ENV` plays no part.
- `GET /api/health` → `200`, body `{ status: "ok" }`.
- at start, writes the HookSettings file for `http://127.0.0.1:<port>`.
- one shared SessionRegistry that starts the CLI with that settings file.
- one SessionNameStore, loaded at start from the data folder (`dataDirOf()`: `AI_CLIENT_DATA_DIR`, else `$XDG_DATA_HOME/ai-client`).
- one SessionFavoriteStore, loaded at start from the same data folder.
- one SessionRestore, loaded at start from the same data folder, on the tracker. Registers SessionRestoreRoute with it, and whether the backend is Windows. After the listen it runs `restore`, not awaited: a session resumes through `resumePastSession`, and one that ExternalSessionCheck reports as running is left alone. On Windows a distribution starts with WslDistributionAccess `start`, when SessionRestore asks. A session that cannot resume writes a log line and stops nothing.
- one ProjectMarkStore, loaded at start from the same data folder. Registers ProjectFavoriteRoute, ProjectRemoveRoute and ProjectMarkEventsRoute with it.
- on each tracker change with cause `track` (a hosted session started or resumed), clears the removal of the session folder in the ProjectMarkStore, under the key `projectMarkKey(folder, environment)`: the folder for Windows or no environment, `<distribution>:<folder>` for a hosted WSL session.
- one shared SessionStateTracker with that name store and favorite store. It tracks every session the registry starts.
- registers StartSessionRoute (with the tracker and the name store), StopSessionRoute, AttachSessionRoute (with the tracker), SessionListRoute, SessionEventsRoute, HookEventRoute, DismissSessionRoute (with the tracker and the scanner), RenameSessionRoute (with the tracker, the scanner and the name store), FavoriteSessionRoute (with the tracker, the scanner and the favorite store) and FolderRoute.
- one SessionHistory and one ExternalSessionCheck with their default Claude Code folder. Registers PastSessionListRoute (also with the name store and the favorite store), ResumeSessionRoute and ResumeEndedSessionRoute with them, the registry and the tracker. ResumeEndedSessionRoute also gets the scanner. Registers PastSessionFavoriteRoute with the SessionHistory and the favorite store.
- one ExternalSessionScanner on that ExternalSessionCheck and SessionHistory, with the hosted pids of the registry, the live Claude Code session ids of the tracker (`liveClaudeSessionIds`), the name store and the favorite store. It starts with the server.
- it starts listening only after one `scan()` of that scanner has settled. A scan that fails or throws does not stop the listen.
- passes the scanner to SessionListRoute and SessionEventsRoute.
- one AttentionMonitor on the tracker, the scanner and the registry, created before the scanner starts. Registers AttentionRoute with it.
- one TranscriptReader with the default Claude Code folder. Registers ConversationStreamRoute and ItemContentRoute with it and the scanner.
- one RunningToolMonitor on the tracker, the scanner and that TranscriptReader, created before the scanner starts. It starts with the server and stops on `SIGTERM` or `SIGINT`. Passed to SessionListRoute and SessionEventsRoute.
- one UsageMonitor on the tracker, the scanner and that TranscriptReader, created before the scanner starts. It starts with the server and stops on `SIGTERM` or `SIGINT`. Passed to SessionListRoute and SessionEventsRoute.
- one ActivityMonitor on the tracker, the scanner and that TranscriptReader, created before the scanner starts. It starts with the server and stops on `SIGTERM` or `SIGINT`. Passed to SessionListRoute and SessionEventsRoute. Registers TurnRoute with it, the tracker and the scanner.
- registers SubagentConversationRoute and SubagentItemContentRoute with the tracker, the scanner and the TranscriptReader.
- one PlanLimitsReader with the default Claude Code folder. Registers PlanUsageRoute with it.
- one GitRunner. Registers RepositoryRoute with it.
- release check → at start, one checkLatestRelease with `version` of `package.json` as the installed version. The source address comes from `AI_CLIENT_RELEASE_SOURCE_URL`. Missing or empty → `latestReleaseApiUrl` of `repository.url` of `package.json` (the GitHub API). The listen does not wait for the check. Registers NewerVersionRoute with its result.
- release changelogs → only when that check gives `newer`, one readReleaseChangelogs with the same installed version and the list address `releaseListUrl(<source address>)`. Its changelogs are added to the `newer` result as `changelogs`. No changelogs (failure, or no list address) → the result stays as the check gave it. NewerVersionRoute gets the result after this step. The listen does not wait for it.
- registers InstalledVersionRoute with the same installed version passed to checkLatestRelease.
- registers BackendPlatformRoute with the platform of the server process.
- registers UpdateCheckRoute with the same source address and installed version as the launch check. Its changelogs use the same list address.
- one ProcessList on a ProcessReader, the registry, the tracker, the server's own PID and `name` of `package.json`. Registers ProcessesRoute with it.
- one ProcessTerminator on the same ProcessReader, the registry, the server's own PID and `name` of `package.json`. Registers TerminateProcessRoute with it.
- launcher marker → at start it removes `AI_CLIENT_LAUNCHER` from its own environment, so the sessions and their processes do not inherit it. ProcessReader still reads it from `/proc`.
- on Windows only → one WslDistributionAccess, passed as `wsl` to the SessionHistory, the ExternalSessionCheck and the TranscriptReader, and the environment `"Windows"` given to the tracker and the scanner. Linux and macOS pass neither.
- on Windows only → hosted WSL sessions:
  - one relay folder per server start, `/tmp/ai-client-hosted-<uuid>`, inside each distribution.
  - one WslHookRelay on that folder. It delivers each event to the tracker (`applyHookEvent`). Its `keepAlive(d)` is `true` only while a registry session of `d` has not ended and a fresh WslDistributionList gives `d` as running.
  - the SessionRegistry gets the `wsl` option `{ relayDir, run, relay }`: `run` is WslDistributionAccess `run`, `relay` that WslHookRelay.
  - StartSessionRoute, ResumeSessionRoute, ResumeEndedSessionRoute and FolderRoute get the WslDistributionAccess as `wsl`. PastSessionListRoute gets the environment `"Windows"` and `wsl` `{ distributions, isFolder }` (a fresh WslDistributionList, WslDistributionAccess `isFolder`).
  - registers EnvironmentListRoute with a fresh WslDistributionList, and DroppedPathRoute with the distribution of a registry session (`null` for an unknown id, `undefined` for a Windows session).
  - the stop on `SIGTERM`, `SIGINT` or the shutdown request first stops the WslHookRelay.
  - Linux and macOS create none of these and pass no `wsl`.
- on Windows only → before the listen, `recordWindowsProcesses` in `processMarkerDirOf(dataDirOf())` with the registry and the environment it started with (launcher marker included). It registers ServerShutdownRoute, whose request starts the same stop as `SIGTERM`. Linux and macOS do neither.
- serves the files of `dist/web` when the folder exists.
- on `SIGTERM` or `SIGINT` (or the shutdown request on Windows) → it runs SessionRestore `stop()`, then stops every running session of the SessionRegistry and waits for their exit, then closes the server and exits with code `0`. A second signal during this stop changes nothing.

## Rules and invariants

- Never reachable from another machine: no other bind address.
- The launch check runs once per server start, and its changelog reading at most once. Only UpdateCheckRoute starts another check, on a user request.
- LocalAccessGuard covers every route, ConversationStreamRoute, ItemContentRoute, TurnRoute, SubagentConversationRoute and SubagentItemContentRoute included.

## Dependencies

- LocalAccessGuard
- SessionRegistry, SessionStateTracker, SessionNameStore, SessionFavoriteStore, SessionRestore, SessionRestoreRoute, RenameSessionRoute, FavoriteSessionRoute, HookSettings, StartSessionRoute, StopSessionRoute, AttachSessionRoute, SessionListRoute, SessionEventsRoute, HookEventRoute, DismissSessionRoute, ResumeEndedSessionRoute, AttentionMonitor, AttentionRoute, RunningToolMonitor, UsageMonitor (module sessions)
- ActivityMonitor, TurnRoute, SubagentConversationRoute, SubagentItemContentRoute (module activity)
- PlanUsageRoute, PlanLimitsReader
- checkLatestRelease, releaseListUrl, readReleaseChangelogs, NewerVersionRoute, InstalledVersionRoute, UpdateCheckRoute (`checkForUpdate`)
- FolderRoute, ProjectMarkStore, ProjectFavoriteRoute, ProjectRemoveRoute, ProjectMarkEventsRoute (module folders)
- SessionHistory, ExternalSessionCheck, PastSessionListRoute, ResumeSessionRoute, PastSessionFavoriteRoute (module history)
- ExternalSessionScanner, TranscriptReader, ConversationStreamRoute, ItemContentRoute (module external)
- GitRunner, RepositoryRoute (module git)
- ProcessReader, ProcessList, ProcessesRoute, ProcessTerminator, TerminateProcessRoute, WindowsProcessMarkers (module processes)
- WslDistributionAccess, WslDistributionList, WslHookRelay, EnvironmentListRoute, DroppedPathRoute (module wsl)
- ServerShutdownRoute, BackendPlatformRoute

## Requirements served

- `plan-claude_sessions_client/REQ-9`, `plan-claude_sessions_client/REQ-14`, `plan-claude_sessions_client/REQ-15`, `plan-claude_sessions_client/REQ-23`, `plan-claude_sessions_client/REQ-25`, `plan-claude_sessions_client/REQ-29`, `plan-claude_sessions_client/REQ-32`, `plan-claude_sessions_client/REQ-33`, `plan-claude_sessions_client/REQ-37`, `plan-claude_sessions_client/REQ-38`, `plan-claude_sessions_client/REQ-44`, `plan-claude_sessions_client/REQ-45`, `plan-claude_sessions_client/REQ-48`, `plan-claude_sessions_client/REQ-50`, `plan-claude_sessions_client/REQ-51`
- `plan-claude_sessions_client-ui_redesign/REQ-21`
- `plan-desktop_app/REQ-15`
- `plan-session_notifications/REQ-1`, `plan-session_notifications/REQ-21`
- `plan-session_list_improvements/REQ-4`, `plan-session_list_improvements/REQ-8`, `plan-session_list_improvements/REQ-14`, `plan-session_list_improvements/REQ-25`, `plan-session_list_improvements/REQ-35`
- `plan-session_usage/REQ-1`, `plan-session_usage/REQ-12`
- `plan-usage_limits/REQ-11`, `plan-usage_limits/REQ-13`
- `plan-git_explorer/REQ-1`
- `plan-recent_projects/REQ-16`, `plan-recent_projects/REQ-18`
- `plan-app_processes/REQ-10`, `plan-app_processes/REQ-19`, `plan-app_processes/REQ-23`
- `plan-update_check/REQ-1`, `plan-update_check/REQ-2`, `plan-update_check/REQ-10`, `plan-update_check/REQ-11`, `plan-update_check/REQ-14`, `plan-update_check/REQ-15`
- `plan-project_list_actions/REQ-16`, `plan-project_list_actions/REQ-28`, `plan-project_list_actions/REQ-29`
- `plan-wsl_support/REQ-9`, `plan-wsl_support/REQ-10`, `plan-wsl_support/REQ-12`
- `plan-release_changelog/REQ-7`, `plan-release_changelog/REQ-14`, `plan-release_changelog/REQ-15`, `plan-release_changelog/REQ-16`
- `plan-settings_dialog/REQ-45`, `plan-settings_dialog/REQ-52`
- `plan-resume_favorites/REQ-8`
- `plan-session_activity/REQ-2`, `plan-session_activity/REQ-27`, `plan-session_activity/REQ-49`
- `plan-windows_native/REQ-14`, `plan-windows_native/REQ-15`, `plan-windows_native/REQ-25`
- `plan-windows_native/REQ-58`, `plan-windows_native/REQ-59`, `plan-windows_native/REQ-63`
- `plan-windows_native/REQ-67`, `plan-windows_native/REQ-69`, `plan-windows_native/REQ-76`, `plan-windows_native/REQ-78`, `plan-windows_native/REQ-86`
