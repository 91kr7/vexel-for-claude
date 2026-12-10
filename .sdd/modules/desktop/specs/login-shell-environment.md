---
module: desktop
component: LoginShellEnvironment
type: backend service
---

# LoginShellEnvironment

**Purpose** → reads the environment of the user's login shell, so that the backend started by the desktop app finds the same tools as a terminal (a Mac app opened from the Dock or Spotlight gets only the system `PATH`). On Windows it reads the `PATH` that a new terminal gets.

## Contract

- `readLoginShellEnvironment({ env?, shell?, timeoutMs? }) → Promise<env>` → never rejects.
  - `env` → the base environment, default the app's own environment.
  - `shell` → default `env.SHELL`, else the shell of the user account. No shell → resolves `env` at once.
  - `timeoutMs` → default `3000`.
  - it runs `shell` as a login and interactive shell (`-l -i -c`), with `env`, no input and no terminal, and reads the variables the shell has at the end of its start files.
  - success → `env` with the shell's variables on top: a shell variable wins over the same name in `env`; a name only in `env` stays.
  - the shell's `PWD`, `OLDPWD`, `SHLVL` and `_` are not taken: they describe the probe shell.
  - the shell cannot start, exits without giving its variables, or the timeout passes → resolves `env` unchanged. On timeout the shell and its process group are killed.
  - output of the start files (greetings, warnings) does not change the result.

- `readWindowsPathEnvironment({ env?, run?, timeoutMs? }) → Promise<env>` → never rejects.
  - `env` → the base environment, default the app's own environment.
  - `run(file, args, timeoutMs) → Promise<output>` → runs Windows PowerShell; default: runs it with no window.
  - `timeoutMs` → default `3000`.
  - it reads the system `Path` and the user `Path` from the registry, with their `%VARIABLES%` expanded.
  - success → `env` with `PATH` = the system `Path`, then `;`, then the user `Path`, as a new terminal gets it. An empty part is left out. All other variables stay.
  - `env` holds one `PATH` variable only, whatever the case of its name: the name `env` already uses, else `Path`.
  - both values empty, the run fails, the output is not valid, or the timeout passes → resolves `env` unchanged.

## Rules and invariants

- Values keep any character, newlines included.

## Requirements served

- `plan-macos_support/REQ-23`, `plan-macos_support/REQ-24`
- `plan-windows_native/REQ-23`
