---
module: desktop
component: LoginShellEnvironment
type: backend service
---

# LoginShellEnvironment

**Purpose** → reads the environment of the user's login shell, so that the backend started by the desktop app finds the same tools as a terminal (a Mac app opened from the Dock or Spotlight gets only the system `PATH`).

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

## Rules and invariants

- Values keep any character, newlines included.

## Requirements served

- `plan-macos_support/REQ-23`, `plan-macos_support/REQ-24`
