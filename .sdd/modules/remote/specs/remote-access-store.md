---
module: remote
component: RemoteAccessStore
type: backend service
---

# RemoteAccessStore

**Purpose** → keeps the settings of remote access across restarts. It is not the RemoteSettingsStore of the desktop app, which belongs to the phone notifications.

## Contract

- `load(files) → RemoteAccessStore` → reads `settings.json` of PrivateFiles.
- `get() → { enabled, port?, username, password?, publicAddress, publicPort? }` → the last saved settings. `password` is a PasswordHash. `publicPort` is absent when it is the same as `port`.
- `save(change)` → replaces the given values and keeps the others. It gives the settings that it replaced. Parallel saves run one after the other, and no change is lost.
  - `publicPort: undefined` → clears the public port. A change without `publicPort` keeps it.
  - on a write error → rejects, and `get()` still gives the old settings.

## Rules and invariants

- a file without the public port is valid. The load rewrites nothing.
- no file, or a broken or unreadable one → switch off, no port, no password, no public port, empty username and public address. The load never fails.
- a readable password is never accepted nor written.

## Dependencies

- PrivateFiles, PasswordHash

## Requirements served

- `plan-remote_access/REQ-2`, `plan-remote_access/REQ-11`, `plan-remote_access/REQ-16`, `plan-remote_access/REQ-47`, `plan-remote_access/REQ-53`
