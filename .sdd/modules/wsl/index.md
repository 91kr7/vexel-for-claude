# Module wsl

| Component | Type | Path | Responsibility | Spec |
|-----------|------|------|----------------|------|
| WslDistributionList | backend function | `src/server/wsl/wsl-distribution-list.ts` | The WSL 2 distributions of the Windows user with running and default marks, read with `wsl.exe --list` without starting any; leaves out WSL 1 and the Docker Desktop distributions | `specs/wsl-distribution-list.md` |
| WslDistributionAccess | backend service | `src/server/wsl/wsl-distribution-access.ts` | For a running distribution: the home of its default user, its Claude Code folder and process table as `\\wsl.localhost` paths, the folder check, and the run of one command with `wsl.exe` (its arguments, shared with GitRunner) | `specs/wsl-distribution-access.md` |
| WslPath | backend function | `src/server/wsl/wsl-path.ts` | Environment names ("Windows" or a distribution), Linux folder form, a `\wsl.localhost` path to its distribution and Linux path, a Windows path to the path `wslpath` gives | `specs/wsl-path.md` |
| WslSessionLaunch | backend function | `src/server/wsl/wsl-session-launch.ts` | `wsl.exe` command line of a hosted WSL session (login shell, folder, pid file), its WSL hook settings with POSIX-only hooks that write event files, and the signal command of its stop | `specs/wsl-session-launch.md` |
| WslHookRelay | backend service | `src/server/wsl/wsl-hook-relay.ts` | One `wsl.exe` process per distribution that prints the hook event files, read by the backend and passed to the tracker | `specs/wsl-hook-relay.md` |
| EnvironmentListRoute | REST endpoint | `src/server/wsl/environment-list-route.ts` | `GET /api/environments`: Windows, then each distribution with running and default marks | `specs/environment-list-route.md` |
| DroppedPathRoute | REST endpoint | `src/server/wsl/dropped-path-route.ts` | `POST /api/sessions/:id/dropped-paths`: the distribution form of the Windows paths of a drop on a hosted WSL session | `specs/dropped-path-route.md` |
