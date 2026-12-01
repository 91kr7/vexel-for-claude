---
batch: mac-shortcuts
feature: Mac keys for the client shortcuts
closed_req: REQ-49, REQ-50, REQ-51, REQ-52, REQ-53, REQ-54, REQ-55, REQ-56, REQ-57, REQ-58
depends: —
---

# Batch — Mac keys for the client shortcuts

The REQs are in `../requirements.md`. The Mac key map, the macOS and browser key lists, and the key text are in its "Assumptions". Commands need Node 22.23.5: run `source ~/.nvm/nvm.sh && nvm use 22` first.

## What this batch builds

- **Page platform** → tells whether the page runs on macOS. The shortcut map, the key checks and the terminal use it to choose the Mac behaviour.

| ID | Type | Where | What | REQ | Depends |
|----|------|-------|------|-----|---------|
| INT-1 | create | frontend, app area | Page platform: tells whether the page runs on macOS, from what the browser reports about the operating system. The same answer in the desktop window and in a browser. | REQ-54, REQ-55 | — |
| INT-2 | modify | `src/web/shortcut-map.ts` | Add Cmd (`Meta`) as a modifier. On macOS, use the Mac default keys of the key map. A key matches only when Meta is pressed exactly as it lists. Linux defaults and matching do not change. | REQ-49, REQ-50, REQ-51, REQ-52, REQ-53, REQ-55, REQ-58 | INT-1 |
| INT-3 | modify | `src/web/shortcut-map.ts` | On macOS, `keysText` shows the Mac symbols in the order ⌃ ⌥ ⇧ ⌘, then the key, e.g. ⇧⌘F. Every tooltip and the Shortcuts section follow. Linux text does not change. | REQ-54 | INT-1, INT-2 |
| INT-4 | modify | `src/web/reserved-keys.ts` | On macOS, use the macOS and browser key lists of the requirements in place of the Linux desktop and browser lists, with the owner "macOS". The Claude Code list does not change. | REQ-52, REQ-53, REQ-56 | INT-1 |
| INT-5 | modify | `src/web/shortcut-key-check.ts` | On macOS, rule 1 asks for Cmd or Ctrl ("Use Cmd or Ctrl in the shortcut"), and accepts Cmd. A reserved key says "Used by macOS" or "Used by the browser". | REQ-56, REQ-57 | INT-1, INT-4 |
| INT-6 | modify | `src/web/sessions/SessionView.tsx` | On macOS, the terminal rows run on their Mac keys, and no key of the map reaches the pty. Fix the terminal key handling where it still asks for Ctrl. | REQ-49, REQ-50 | INT-2 |

## Tests to adapt on macOS

For the tester.

- **Browser e2e.** On macOS the client uses the Mac keys, so specs that press keys press the keys of the platform. On Ubuntu they keep pressing the Linux keys. Examples: `navigation-shortcuts`, `navigation-shortcuts-external`, `session-action-shortcuts`, `session-action-shortcuts-resume`, `shortcuts-section`, `editable-shortcuts`, `terminal-search`, `font-zoom`. Assertions on the key text expect the Mac symbols on macOS.

## Human acceptance

### Scenario: The Mac keys work and show on the Mac

- REQ → REQ-49, REQ-50, REQ-54, REQ-55, REQ-58
- Given → the client is open on the Mac with the Italian layout, in the desktop app or in Chrome
- When → the user presses ⌃⌘S
- Then → the settings open on "Shortcuts", and every row shows Mac keys such as ⌃⌘N and ⇧⌘F
- And → ⇧⌘F in the terminal of a hosted session opens the terminal search

### Scenario: The same keys on the US layout

- REQ → REQ-51, REQ-52, REQ-53, REQ-58
- Given → the client is open on the Mac with the US layout
- When → the user presses ⌃⌘↓, then ⌃⌘1
- Then → the next session opens, then the first session of the list

### Scenario: The shortcuts setting rejects a macOS key

- REQ → REQ-56
- Given → the user edits the keys of "New session dialog" on the Mac
- When → the user presses ⌘H
- Then → the row says "Used by macOS" and keeps its keys

### Scenario: The shortcuts setting rejects a key without Cmd or Ctrl

- REQ → REQ-57
- Given → the user edits the keys of "New session dialog" on the Mac
- When → the user presses ⌥N
- Then → the row says "Use Cmd or Ctrl in the shortcut" and keeps its keys
