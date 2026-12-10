---
module: sessions
component: droppedPathsText
type: frontend function
---

# droppedPathsText

**Purpose** → turns the absolute paths of a drop into the text that the drop inserts at the session input.

## Contract

- `droppedPathsText(paths, options?) → string`
  - `options.linux` → `true` gives the Linux quoting below on every platform (the paths of a hosted WSL session). Default: `false`.
  - each path in the given order, each one followed by one space, the last one included. e.g. `['/a', '/b']` → `/a /b `.
  - plain characters: letters and digits (any script), `/`, `.`, `_`, `-`, `+`, `,`, `:`, `=`, `@`, `%`.
  - Linux, WSL and every other system (PagePlatform: `isMacPage()` and `isWindowsBackend()` false):
    - a path made only of plain characters stays as it is.
    - any other path (a space, or a shell-special character such as `'`, `"`, `$`, `&`, `(`, `*`, `\`, `~`, `!`) → wrapped in single quotes. A `'` inside it is written as `'\''`. e.g. `/home/me/My Docs` → `'/home/me/My Docs'`, `/tmp/it's` → `'/tmp/it'\''s'`.
  - macOS (`isMacPage()` true) → no quotes. A backslash goes before each character that is not plain (a space or a shell-special character), as in the macOS Terminal. Combining marks also count as plain (decomposed accents of macOS file names). A path made only of plain characters stays as it is. e.g. `/Users/me/Desktop/My File.txt` → `/Users/me/Desktop/My\ File.txt`, `/tmp/it's (1)` → `/tmp/it\'s\ \(1\)`.
  - Windows backend (`isMacPage()` false, `isWindowsBackend()` true) → the path as Windows gives it. Plain characters here: letters, combining marks and digits (any script), `\`, `/`, `.`, `_`, `-`, `+`, `,`, `:`, `=`, `@`.
    - a path made only of them stays as it is. e.g. `C:\Users\me\plan.md` → `C:\Users\me\plan.md`.
    - any other path (a space, or a character such as `&`, `(`, `'`, `%`, `!`, `^`, `;`, `$`) → wrapped in double quotes, nothing escaped inside, as Windows Terminal does. e.g. `C:\Users\me\My Docs\plan.md` → `"C:\Users\me\My Docs\plan.md"`.
  - no paths → an empty string.

## Rules and invariants

- The quoting follows the native terminal of the Linux desktop; on macOS the escaping follows the macOS Terminal; on a Windows backend the quoting follows Windows Terminal (a Windows file name never holds a double quote). On Linux and macOS a shell reads each path back as one word, equal to the path. On macOS a line break in a path is the one exception: a backslash before it joins the lines.
- the platform is read again at each call; `options.linux` skips it.

## Dependencies

- PagePlatform (module app)

## Requirements served

- `plan-terminal_addons/REQ-48`, `plan-terminal_addons/REQ-49`
- `plan-macos_support/REQ-63`, `plan-macos_support/REQ-65`, `plan-macos_support/REQ-66`
- `plan-windows_native/REQ-56`
- `plan-windows_native/REQ-76`
