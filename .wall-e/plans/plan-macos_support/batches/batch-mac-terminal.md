---
batch: mac-terminal
feature: Terminal and text fields on macOS
closed_req: REQ-59, REQ-60, REQ-61, REQ-62, REQ-63, REQ-64, REQ-65, REQ-66, REQ-67, REQ-68
depends: sessions-on-mac, processes-on-mac, usage-keychain, desktop-launch, mac-window, menu-bar-dock, mac-notifications, mac-shortcuts
---

# Batch — Terminal and text fields on macOS

The REQs are in `../requirements.md`. This is the last batch: it also closes the rules for the whole port (REQ-65 to REQ-68). Commands need Node 22.23.5: run `source ~/.nvm/nvm.sh && nvm use 22` first.

| ID | Type | Where | What | REQ | Depends |
|----|------|-------|------|-----|---------|
| INT-1 | modify | `src/web/sessions/SessionView.tsx` | On macOS, Cmd+click on a link opens it, through the page platform of `batch-mac-shortcuts`. Linux keeps Ctrl+click. | REQ-64 | — |
| INT-2 | modify | `src/web/sessions/SessionView.tsx` | On macOS, Option types the character of the layout, Ctrl keys go to the pty, Cmd+C copies the terminal selection and Cmd+V pastes. Check each in the desktop app and in Chrome, and fix the one that fails. | REQ-59, REQ-60, REQ-61, REQ-62 | — |
| INT-3 | modify | `src/web/shortcut-keys.ts` | On macOS, Cmd+C, Cmd+V, Cmd+X, Cmd+Z and Cmd+A reach every text field: no client key takes them. | REQ-61, REQ-62 | — |
| INT-4 | modify | `src/web/sessions/dropped-paths-text.ts` | On macOS, put a backslash before each space and shell special character of a path, and one space after it. Linux keeps the single quotes. | REQ-63 | — |

REQ-65 and REQ-66 are served by the platform check that every INT of the plan carries. REQ-67 and REQ-68 close with the tester's closing run below. They have no INT of their own.

## Tests to adapt on macOS

For the tester. The rule for Linux-only tests is in `../requirements.md`, under REQ-67.

- **Browser e2e.** `file-drop.spec.ts` expects the backslash form on macOS and the single quotes on Ubuntu.
- **Closing run.** Run the full unit suite on macOS (Vitest, at most 4 workers) and the full browser e2e suite on macOS. Both are green. The CI of the pull request runs the unit suite on Ubuntu. A failure left by an earlier batch that the code causes is a defect to report.

## Human acceptance

### Scenario: The user types in the terminal on the Mac

- REQ → REQ-59, REQ-60
- Given → a hosted session is open on the Mac with the Italian layout
- When → the user types @ # [ ] { } with Option, then presses Ctrl+C while Claude works
- Then → the prompt shows @ # [ ] { }, and Claude Code stops its work

### Scenario: Copy and paste with Cmd

- REQ → REQ-61, REQ-62
- Given → a hosted session is open on the Mac, with text in its terminal
- When → the user selects a word in the terminal, presses Cmd+C, then presses Cmd+V in the "Session Name" field and in the terminal
- Then → the word shows in the field and in the prompt

### Scenario: A dropped file and a link on the Mac

- REQ → REQ-63, REQ-64
- Given → a hosted session is open in the desktop app on the Mac, and its terminal shows a web address
- When → the user drops the file "My File.txt" from the Desktop on the terminal, then Cmd+clicks the web address
- Then → the prompt shows `/Users/<user>/Desktop/My\ File.txt ` and the address opens in the default browser

### Scenario: Ubuntu keeps its keys and its tests

- REQ → REQ-65, REQ-66, REQ-67, REQ-68
- Given → the pull request of this plan
- When → the user opens its checks on GitHub, and the settings of the client on Ubuntu
- Then → the CI unit tests are green, and the Shortcuts section on Ubuntu still shows Alt+S and Ctrl+Shift+F
