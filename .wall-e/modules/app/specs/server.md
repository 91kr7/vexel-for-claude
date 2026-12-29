---
module: app
component: Server
type: configuration
---

# Server

**Purpose** → the Fastify process: it wires the routes and serves the built page.

## Contract

- the local listener is on `127.0.0.1` only, port from `PORT` (default `3000`).
- applies LocalAccessGuard to every request of the local listener, for the port where it listens. The remote listener has RemoteGate instead.
- registers ApplicationRoutes on the local listener, and on each new remote listener through RemoteApplication, with the same shared services. Both see the same sessions. The routes named below are in ApplicationRoutes, except the ones for the local listener only.
- on the local listener only: `GET /api/health`, HookEventRoute and RemoteAccessSettingsRoute. On the remote listener they do not exist, also after login.
- AccessKindRoute with `local` on the local listener.
- development signal → `AI_CLIENT_VITE_DEV_PORT`, a port number. When it holds a valid port (1–65535), the guard also allows the origins of that port. Missing or invalid → no other origin. `NODE_ENV` plays no part.
- `GET /api/health` → `200`, body `{ status: "ok" }`.
- at start, writes the HookSettings file for `http://127.0.0.1:<port>`.
- one shared SessionRegistry that starts the CLI with that settings file.
- one SessionNameStore, loaded at start from the data folder (`dataDirOf()`: `AI_CLIENT_DATA_DIR`, else `$XDG_DATA_HOME/ai-client`).
- one SessionFavoriteStore, loaded at start from the same data folder.
- one ProjectMarkStore, loaded at start from the same data folder. Registers ProjectFavoriteRoute, ProjectRemoveRoute and ProjectMarkEventsRoute with it.
- on each tracker change with cause `track` (a hosted session started or resumed), clears the removal of the session folder in the ProjectMarkStore.
- one shared SessionStateTracker with that name store and favorite store. It tracks every session the registry starts.
- registers StartSessionRoute (with the tracker and the name store), StopSessionRoute, AttachSessionRoute (with the tracker), MessageRoute and AnswerRoute (with the registry and the tracker), SessionListRoute, SessionEventsRoute, HookEventRoute, DismissSessionRoute (with the tracker and the scanner), RenameSessionRoute (with the tracker, the scanner and the name store), FavoriteSessionRoute (with the tracker, the scanner and the favorite store) and FolderRoute.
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
- registers UpdateCheckRoute with the same source address and installed version as the launch check. Its changelogs use the same list address.
- one ProcessList on a ProcessReader, the registry, the tracker, the server's own PID and `name` of `package.json`. Registers ProcessesRoute with it.
- one ProcessTerminator on the same ProcessReader, the registry, the server's own PID and `name` of `package.json`. Registers TerminateProcessRoute with it.
- one PrivateFiles on the data folder, one RemoteAccessStore loaded from it at start, one CertificateAuthority and one RemoteAccessControl with the local port. Registers RemoteAccessSettingsRoute with them, on the local listener.
- one LoginRegister, one LoginBlock and one CredentialCheck on the saved username and password, shared by every remote listener.
- after the local listen it calls `apply()` of RemoteAccessControl and does not wait for it: remote access starts when its switch is on. A failed start is logged as a warning, and the server keeps working.
- launcher marker → at start it removes `AI_CLIENT_LAUNCHER` from its own environment, so the sessions and their processes do not inherit it. ProcessReader still reads it from `/proc`.
- serves the files of `dist/web` when the folder exists.
- on `SIGTERM` or `SIGINT` → it stops RemoteAccessControl first, then every running session of the SessionRegistry and waits for their exit, then closes the server and exits with code `0`. A second signal during this stop changes nothing.

## Rules and invariants

- The local listener has no other bind address. Only RemoteListener accepts outside connections, only while the access switch is on, and RemoteGate asks for a login.
- The launch check runs once per server start, and its changelog reading at most once. Only UpdateCheckRoute starts another check, on a user request.
- LocalAccessGuard covers every route of the local listener, ConversationStreamRoute, ItemContentRoute, TurnRoute, SubagentConversationRoute and SubagentItemContentRoute included.

## Dependencies

- LocalAccessGuard, ApplicationRoutes
- SessionRegistry, SessionStateTracker, SessionNameStore, SessionFavoriteStore, RenameSessionRoute, FavoriteSessionRoute, HookSettings, StartSessionRoute, StopSessionRoute, AttachSessionRoute, MessageRoute, AnswerRoute, SessionListRoute, SessionEventsRoute, HookEventRoute, DismissSessionRoute, ResumeEndedSessionRoute, AttentionMonitor, AttentionRoute, RunningToolMonitor, UsageMonitor (module sessions)
- ActivityMonitor, TurnRoute, SubagentConversationRoute, SubagentItemContentRoute (module activity)
- PlanUsageRoute, PlanLimitsReader
- checkLatestRelease, releaseListUrl, readReleaseChangelogs, NewerVersionRoute, InstalledVersionRoute, UpdateCheckRoute (`checkForUpdate`)
- FolderRoute, ProjectMarkStore, ProjectFavoriteRoute, ProjectRemoveRoute, ProjectMarkEventsRoute (module folders)
- SessionHistory, ExternalSessionCheck, PastSessionListRoute, ResumeSessionRoute, PastSessionFavoriteRoute (module history)
- ExternalSessionScanner, TranscriptReader, ConversationStreamRoute, ItemContentRoute (module external)
- GitRunner, RepositoryRoute (module git)
- ProcessReader, ProcessList, ProcessesRoute, ProcessTerminator, TerminateProcessRoute (module processes)
- PrivateFiles, RemoteAccessStore, CertificateAuthority, RemoteAccessControl, RemoteAccessSettingsRoute, RemoteApplication, LoginRegister, LoginBlock, PasswordHash (`CredentialCheck`), AccessKindRoute (module remote)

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
- `plan-remote_access/REQ-9`, `plan-remote_access/REQ-10`, `plan-remote_access/REQ-11`, `plan-remote_access/REQ-12`, `plan-remote_access/REQ-15`, `plan-remote_access/REQ-26`, `plan-remote_access/REQ-33`, `plan-remote_access/REQ-37`
