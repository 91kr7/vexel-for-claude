---
module: remote
component: RemoteAccessStore
type: backend service
---

# RemoteAccessStore

**Purpose** → keeps the settings of remote access across restarts. It is not the RemoteSettingsStore of the desktop app, which belongs to the phone notifications.

## Contract

- `load(files) → RemoteAccessStore` → reads `settings.json` of PrivateFiles.
- `get() → { enabled, port?, username, password?, publicAddress }` → the last saved settings. `password` is a PasswordHash.
- `save(change)` → replaces the given values and keeps the others. It gives the settings that it replaced. Parallel saves run one after the other, and no change is lost.
  - on a write error → rejects, and `get()` still gives the old settings.

## Rules and invariants

- a `publicPort` in the file, saved by an earlier version, is ignored, also when its value is wrong. The next save leaves it out. The load rewrites nothing.
- no file, or a broken or unreadable one → switch off, no port, no password, empty username and public address. The load never fails.
- a readable password is never accepted nor written.

## Dependencies

- PrivateFiles, PasswordHash

## Requirements served

- `plan-remote_access/REQ-2`, `plan-remote_access/REQ-11`, `plan-remote_access/REQ-16`, `plan-remote_access/REQ-57`
