---
module: sessions
component: droppedPathsText
type: frontend function
---

# droppedPathsText

**Purpose** → turns the absolute paths of a drop into the text that the drop inserts at the session input.

## Contract

- `droppedPathsText(paths) → string`
  - each path in the given order, each one followed by one space, the last one included. e.g. `['/a', '/b']` → `/a /b `.
  - plain characters: letters and digits (any script), `/`, `.`, `_`, `-`, `+`, `,`, `:`, `=`, `@`, `%`.
  - Linux, WSL and every other system (PagePlatform gives false):
    - a path made only of plain characters stays as it is.
    - any other path (a space, or a shell-special character such as `'`, `"`, `$`, `&`, `(`, `*`, `\`, `~`, `!`) → wrapped in single quotes. A `'` inside it is written as `'\''`. e.g. `/home/me/My Docs` → `'/home/me/My Docs'`, `/tmp/it's` → `'/tmp/it'\''s'`.
  - macOS (PagePlatform gives true) → no quotes. A backslash goes before each character that is not plain (a space or a shell-special character), as in the macOS Terminal. Combining marks also count as plain (decomposed accents of macOS file names). A path made only of plain characters stays as it is. e.g. `/Users/me/Desktop/My File.txt` → `/Users/me/Desktop/My\ File.txt`, `/tmp/it's (1)` → `/tmp/it\'s\ \(1\)`.
  - no paths → an empty string.

## Rules and invariants

- The quoting follows the native terminal of the Linux desktop; on macOS the escaping follows the macOS Terminal. Either way a shell reads each path back as one word, equal to the path. On macOS a line break in a path is the one exception: a backslash before it joins the lines.
- the platform is read again at each call.

## Dependencies

- PagePlatform (module app)

## Requirements served

- `plan-terminal_addons/REQ-48`, `plan-terminal_addons/REQ-49`
- `plan-macos_support/REQ-63`, `plan-macos_support/REQ-65`, `plan-macos_support/REQ-66`
