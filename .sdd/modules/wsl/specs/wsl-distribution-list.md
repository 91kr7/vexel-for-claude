---
module: wsl
component: WslDistributionList
type: backend function
---

# WslDistributionList

**Purpose** → lists the WSL 2 distributions of the current Windows user, with their state, and starts none of them.

## Contract

- `listWslDistributions(run?) → Promise<WslDistribution[]>` → one entry per distribution, in the order of `wsl.exe --list --verbose`.
  - `run` → the WslRunner. Default: `runWslExe`.
  - `WslDistribution` → `{ name, running, default }`.
  - `name` → the first word of the line, after the `*` mark.
  - `default` → `true` when the line starts with `*`.
  - `running` → `true` when the name is a line of `wsl.exe --list --running --quiet`.
- `runWslExe(args, options?) → Promise<{ stdout, exitCode }>` → runs `wsl.exe` with `args`, with no Windows shell and no window, with `WSL_UTF8=1`.
  - `options.timeoutMs` → time limit. Default: 10 s.
  - an exit code other than `0` → resolves with that `exitCode`.
  - `wsl.exe` cannot start, or exceeds the time limit → rejects.
- `decodeWslOutput(buffer) → string` → UTF-16LE text when the buffer has a zero byte, else UTF-8 text. Byte order marks and zero characters are removed.

Which lines count:

```
line of --list --verbose, trimmed, "*" mark removed, split on spaces:
  fewer than 3 words                         → left out (empty or message line)
  last word is not "2"                       → left out (header line or WSL 1)
  name is docker-desktop or docker-desktop-data, any letter case → left out
  otherwise                                  → listed
```

- `wsl.exe` not found → `[]`.
- a list call that exits with a code other than `0` → that list is empty. So no WSL, or WSL with no distribution, gives `[]`, and no running distribution gives every entry with `running: false`.
- a list call that rejects for any other reason (time limit included) → the promise rejects.

## Rules and invariants

- It runs only `wsl.exe --list` commands: they start no distribution.
- It never reads the state column of `--list --verbose`: Windows translates it.

## Requirements served

- `plan-windows_native/REQ-59`, `plan-windows_native/REQ-66`
