---
module: history
component: SessionHistory
type: backend service
---

# SessionHistory

**Purpose** → reads the past Claude Code sessions of the machine from the Claude Code history. It never writes.

## Contract

- `new SessionHistory(options?)`
  - `options.claudeDir` → the Claude Code folder. Default: `defaultClaudeDir()`.
  - `options.wsl` → WslDistributionAccess: gives the Claude Code folders of the running distributions (`runningClaudeFolders`) and of one distribution (`claudeDir`, optional). Default: none.
- `defaultClaudeDir()` → the environment variable `CLAUDE_CONFIG_DIR` when it is set and not empty, `<home>/.claude` otherwise. `<home>` follows the `HOME` variable on Linux and macOS. On Windows it is the user profile (`USERPROFILE`), and `HOME` is ignored, as Claude Code on Windows does.
- `list() → Promise<PastSession[]>` → one entry per file `<claudeDir>/projects/<project>/<sessionId>.jsonl`, the most recently changed first.
  - files deeper in the tree (for example `<sessionId>/subagents/*.jsonl`) are not sessions.
  - no `projects` folder → empty list.
  - a folder or file that cannot be read is skipped.
- `get(sessionId) → Promise<PastSession | undefined>` → the session with that id, or `undefined`.
  - an id with characters other than letters, digits, `-` and `_` → `undefined`. No file is opened.
  - not found in `claudeDir`, with `options.wsl` → the same search in `<claudeDir of each distribution of runningClaudeFolders()>/projects`, in their order. Its `folder` is the Linux `cwd`, unchanged, and its `environment` is the distribution. `list()` does not read the distributions.
- `listDistribution(distribution) → Promise<PastSession[]>` → as `list()`, on `<claudeDir of the distribution>/projects`, each entry with `environment: <distribution>`. It starts a stopped distribution: the caller asks only for running ones or for the user's pick. No `options.wsl` or no `claudeDir` → `[]`; a failing `claudeDir` → rejects.
- `PastSession` → `{ id, folder, firstUserMessage, lastModified, environment? }`: `environment` only on an entry of a distribution.

- `userMessageOf(entry) → string | null` → the first user message rule below, applied to one parsed line.

`PastSession` → `{ id, folder, firstUserMessage, lastModified }`.

- `id` → the file name without `.jsonl`. It is the id that `claude --resume` takes.
- `folder` → the `cwd` of the first entry that has one, through WindowsFolderForm (a Windows folder in its form, any other path unchanged). `null` when no entry has one.
- `firstUserMessage` → the text of the first user message, trimmed. `null` when the session has none.
- `lastModified` → the time of the last change of the file (`Date`).

First user message (each line of the file is one JSON entry):

```
skip lines that are not valid JSON
skip entries where type ≠ "user", isMeta = true or isSidechain = true
text = message.content when it is a string,
       else the first block of message.content with type "text"
no text (for example only tool_result blocks)          → skip
text has <command-name>N</command-name>:
    <command-args>A</command-args> with A not blank     → "N A"   (e.g. "/review fix the bug")
    otherwise                                          → skip   (e.g. "/clear", "/model")
text starts with "<local-command-"                     → skip   (command output or caveat)
text blank                                             → skip
otherwise                                              → the trimmed text
```

## Rules and invariants

- It opens files read-only. It never creates, changes, moves or deletes anything under `claudeDir`.
- It reads `projects` only. It never reads other folders of `claudeDir`. The same holds for the Claude Code folder of a distribution.
- It reads only the distributions that `runningClaudeFolders()` gives, so it starts no stopped distribution.

## Dependencies

- WindowsFolderForm (folders)
- WslDistributionAccess (module wsl)

## Requirements served

- `plan-windows_native/REQ-4`, `plan-windows_native/REQ-6`, `plan-windows_native/REQ-9`, `plan-windows_native/REQ-11`, `plan-windows_native/REQ-12`
- `plan-windows_native/REQ-58`, `plan-windows_native/REQ-60`
- `plan-claude_sessions_client/REQ-25`, `plan-claude_sessions_client/REQ-26`, `plan-claude_sessions_client/REQ-28`
- `plan-windows_native/REQ-71`, `plan-windows_native/REQ-73`
