---
module: remote
component: PrivateFiles
type: backend service
---

# PrivateFiles

**Purpose** → reads and writes the files of remote access, which only the user of the PC can read.

## Contract

- `new PrivateFiles(dataDir)` → works in the folder `<dataDir>/remote-access` (`folder`).
- `read(name) → text | undefined`
  - `undefined` when the file or the folder does not exist.
  - rejects on any other read error.
- `write(name, content)`
  - creates the data folder and the private folder when they are missing.
  - replaces the whole file at once: a reader never sees a half-written file.
  - on failure → rejects, the old file stays, and no temporary file is left.

## Rules and invariants

- after a write the folder has mode `0700`, also when it existed with a wider mode.
- each file has mode `0600` from its creation, before it holds data.
- the same modes apply on Linux and macOS.

## Requirements served

- `plan-remote_access/REQ-16`
