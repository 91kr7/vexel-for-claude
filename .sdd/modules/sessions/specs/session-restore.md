---
module: sessions
component: SessionRestore
type: backend service
---

# SessionRestore

**Purpose** → keeps the restore choices of the user and the open hosted sessions in the client's data folder, and resumes the sessions at the next start.

## Contract

- `SessionRestore.load({ dataDir, tracker, saveDelayMs = 2000 }) → Promise<SessionRestore>` → reads `<dataDir>/session-restore.json`. Missing or invalid file → both choices off, no sessions. It never fails and writes nothing.
- `choices` → `{ enabled, startDistributions }`, a copy. Both off until the user turns them on.
- `choose(change) → Promise<void>` → sets the given choices; resolves once saved. `enabled` off → the saved sessions are cleared, `startDistributions` keeps its value. `enabled` on → the sessions open now are saved. Nothing changes → nothing is written, unless the last save failed. It rejects when the save fails; the same choice again saves it.
- `restore({ runningElsewhere, startDistribution?, resume, onError? }) → Promise<void>` → resumes the saved sessions one after the other, in their saved order. It never fails.
  - a session in `runningElsewhere()`, or already live in the tracker → skipped.
  - a session of a distribution, with `startDistributions` on → `startDistribution(distribution)` before its resume, once per distribution. It rejects → `onError(distribution, error)`, then the resume is tried all the same.
  - `startDistributions` off → `startDistribution` is never called.
  - `resume(id)` rejects → `onError(id, error)`, then the next session.
  - `enabled` turned off, or `stop()` → no more sessions are resumed.
  - the open sessions are recorded only after it ends.
- `stop() → Promise<void>` → saves the sessions open now; later changes are ignored. The Server calls it before it stops the sessions.

## Rules and invariants

- The file is `{ "enabled": boolean, "startDistributions": boolean, "sessions": [{ "id": <Claude Code session id>, "distribution"?: <WSL distribution> }, …] }`, written to a temporary file and renamed.
- Open sessions → the sessions of the tracker that have not ended and have a Claude Code session id. External sessions never count. A session that ended or that the user terminated is not among them.
- `distribution` → the environment of the session, when it is a WSL distribution. A session of Windows, Linux or macOS has none.
- While `enabled` is on, a change of the open sessions is saved `saveDelayMs` after it: a crash loses at most that time.
- `stop()` during `restore` keeps the saved sessions as they were.
- A session that cannot resume leaves the saved sessions. It stays in the Claude Code history.
- A stopped WSL distribution starts only with `startDistributions` on (the user's pick). Otherwise its sessions are not restored.
- Nothing is written under the Claude Code folder.

## Dependencies

- SessionStateTracker, `dataDirOf` (SessionNameStore), `isDistributionEnvironment` (module wsl)

## Requirements served

- none of a plan: direct request of the human, 2026-12-10
