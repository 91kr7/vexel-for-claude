---
batch: windows-keys
feature: Keys and terminal on Windows
closed_req: REQ-48, REQ-49, REQ-50, REQ-51, REQ-52, REQ-53, REQ-54, REQ-55, REQ-56, REQ-57
depends: windows-window
---

# Batch — Keys and terminal on Windows

The Windows key rules apply only when the backend runs natively on Windows (human decision, 2026-12-08). The page reads this from the Backend platform signal of the batch windows-window. This changes one rule of PagePlatform: until now the backend never decided the platform of the keys. A Windows browser that opens the Linux app under WSL keeps today's rules. Linux and macOS keep their current code path.

Decisions validated by the human on 2026-12-08:

- **Windows keys.** Owner "Windows": every combination with the Windows key (Meta). Alt+Tab, Alt+Shift+Tab, Alt+Esc, Alt+F4, Alt+Space. Ctrl+Esc, Ctrl+Shift+Esc. Every Ctrl+Alt combination, because Windows reads Ctrl+Alt as AltGr. On a Windows backend this table replaces the table of "the desktop" (GNOME). The Claude Code and the browser tables stay as on Linux.
- **Keys and key text.** On Windows the default keys and their text are those of Linux, for example Ctrl+Shift+F.
- **Copy and paste in the terminal.** Ctrl+C and Ctrl+V go to Claude Code, as on Linux (REQ-54). The terminal copies with Ctrl+Shift+C and pastes with Ctrl+Shift+V, as Windows Terminal does. The developer first checks how the Linux terminal copies. If Linux already uses these keys, the Linux path covers Windows too.
- **Dropped file.** On a Windows session the path is the Windows path, in double quotes when it has a space or a special character, as Windows Terminal does.

| ID | Type | Where | What | REQ | Depends |
|----|------|-------|------|-----|---------|
| INT-1 | modify | `src/web/page-platform.ts` | Adds whether the backend runs natively on Windows, from the Backend platform signal. `isMacPage()` stays as it is, so Windows keeps the Linux keys and key text. | REQ-48, REQ-57 | — |
| INT-2 | modify | `src/web/reserved-keys.ts` | On a Windows backend, the owner "Windows" with the Windows keys above replaces the table of "the desktop". | REQ-49, REQ-51, REQ-52, REQ-53 | INT-1 |
| INT-3 | modify | `src/web/shortcut-key-check.ts` | On a Windows backend, a Windows key, Ctrl+Alt included, gets the message "Used by Windows". | REQ-52, REQ-53 | INT-2 |
| INT-4 | modify | `src/web/sessions/SessionView.tsx` | On Windows, AltGr with a key types the character of the layout in the terminal and never runs a map key. Ctrl keys go to the pty as on Linux, Ctrl+C included. | REQ-50, REQ-54 | INT-1 |
| INT-5 | modify | `src/web/sessions/SessionView.tsx` | On Windows, Ctrl+Shift+C copies the terminal selection and Ctrl+Shift+V pastes the clipboard as a paste. | REQ-55 | INT-1 |
| INT-6 | modify | `src/web/sessions/dropped-paths-text.ts` | On a Windows backend, each path is the Windows path, in double quotes when it has a space or a special character. | REQ-56 | INT-1 |

Tests run with the Italian and the US layouts. Each test changed for Windows keeps what it checks on Linux (knowledge base `macos-keeps-linux-tests`).

## Human acceptance

### Scenario: AltGr types the characters of the Italian layout

- REQ → REQ-50, REQ-57
- Given → the Italian layout is active, and a hosted session is open
- When → the user types AltGr+ò, AltGr+à, AltGr+è, AltGr++, AltGr+Shift+è and AltGr+Shift++ in the terminal, then in the session name field
- Then → `@ # [ ] { }` appear in both places, and no shortcut runs

### Scenario: The shortcuts and the Ctrl keys work on Windows

- REQ → REQ-48, REQ-49, REQ-51, REQ-54, REQ-55, REQ-57
- Given → the US layout is active, a hosted session works, and the user selected some terminal text
- When → the user presses Ctrl+Shift+C, then Ctrl+C
- Then → the text goes to the clipboard, and Claude Code gets the interrupt
- And → Alt+N opens "New Claude Code Session", Ctrl+Shift+F opens the terminal search, and Ctrl+Shift+V pastes the text

### Scenario: The shortcuts setting rejects the Windows keys

- REQ → REQ-52, REQ-53
- Given → "Settings", "Shortcuts" is open on a Windows backend
- When → the user clicks "Change Keys" on "New session dialog" and presses Ctrl+Alt+N
- Then → the setting shows "Used by Windows" and keeps the old keys
- And → Alt+F4 and Win+N get the same message

### Scenario: A dropped file inserts its Windows path

- REQ → REQ-56
- Given → a hosted Windows session is open in the desktop app
- When → the user drops `C:\Users\me\My Docs\plan.md` from File Explorer on the terminal
- Then → the input shows `"C:\Users\me\My Docs\plan.md" `
