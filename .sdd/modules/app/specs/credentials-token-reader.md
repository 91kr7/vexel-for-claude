---
module: app
component: readAccessToken
type: backend service
---

# readAccessToken

**Purpose** → gives the sign-in token of Claude Code, read-only, for the PlanLimitsReader: from `.credentials.json`, or on macOS from the Keychain.

## Contract

- `readAccessToken(claudeDir, options?) → Promise<string | undefined>` → gives `claudeAiOauth.accessToken` of the Claude Code login. Never throws.
  - `options.platform` → default `process.platform`.
  - `options.readKeychain(claudeDir, signal) → Promise<string | undefined>` → the text of the Keychain item of the folder, or `undefined` when the folder has none. Default `readClaudeKeychainItem`. A test passes its own, so it never reads the real Keychain.
  - `options.keychainTimeoutMs` → default 60 000. The user may need this time to answer the macOS question.
  - `options.wsl` → WslDistributionAccess (`distributions`, `claudeDir`): on Windows, the distributions whose login serves when Windows has none. Default: none.
- Source of the token:
  ```
  if <claudeDir>/.credentials.json exists → token of the file (the Keychain is not read)
  else if platform is "darwin"            → token of readKeychain(claudeDir, signal)
  else                                    → undefined
  on platform "win32" with options.wsl, when the steps above give undefined (no Windows login):
    the running distributions of wsl.distributions(): the default one first, then the others by name
    → the first token of <wsl.claudeDir(distribution)>/.credentials.json; none → undefined
  ```
- Token of a JSON text (file or Keychain item): `claudeAiOauth.accessToken` when it is a non-empty text, else `undefined`.
- `undefined` cases:
  - file unreadable, a directory, bad JSON, no `claudeAiOauth`, or a token that is not a non-empty text (also when the Keychain holds a good one).
  - no file and not macOS.
  - Keychain: `readKeychain` gives `undefined`, rejects (access refused, no item, failed tool), gives text that is not JSON, or gives no token.
  - Keychain: no answer within `keychainTimeoutMs` → `undefined`, and `signal` is aborted.

- `readClaudeKeychainItem(claudeDir, signal) → Promise<string | undefined>` → the default Keychain read.
  - `claudeDir` is not the default folder (`<home>/.claude` with `CLAUDE_CONFIG_DIR` not set) → `undefined`, and no command runs.
  - else runs `/usr/bin/security find-generic-password -a <user name> -s "Claude Code-credentials" -w`, with no shell, and gives its output.
  - non-zero exit, failed start, or `signal` aborted → rejects; the abort stops the `security` process.

## Rules and invariants

- Human decision, 2026-11-09: this is the exception to the rule of the module `history` that the client reads no credentials. SessionHistory and ExternalSessionCheck still read none, and their specs stay as they are.
- It is the only component that opens `.credentials.json` and the only one that reads the Keychain. It never opens the `<pid>.<hash>.key` files.
- It takes only `claudeAiOauth.accessToken`. The file and the Keychain item also hold a refresh token (the file also `mcpOAuth` tokens): they are never returned.
- Read-only: the file and the Keychain item are never written, and the client never refreshes the token.
- The Keychain text and the token stay in memory: never written to a file, never logged, never put in an error.
- Only the Keychain item of the default folder is read. Claude Code keeps the login of another folder (e.g. the e2e fixture folder) under another item, which the client does not read.
- Linux reads the file only, as before.
- On Windows a stopped distribution is never read, so it is never started for this. A distribution whose home or file cannot be read is skipped. The file of a distribution is read through `\\wsl.localhost`, read-only.
- Item name checked on the Mac (2026-12-01): service `Claude Code-credentials`, account the macOS user name, same JSON keys as `.credentials.json`.

## Requirements served

- `plan-usage_limits/REQ-13`, `plan-usage_limits/REQ-18`
- `plan-macos_support/REQ-13`, `plan-macos_support/REQ-14`, `plan-macos_support/REQ-15`
- `plan-windows_native/REQ-83`
