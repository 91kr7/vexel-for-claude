---
batch: alignment
feature: Alignment (fix of 2026-12-02)
closed_req: [REQ-21, REQ-22, REQ-23, REQ-24]
depends: [golden-gate-look]
---

# Batch alignment

Requirements: `.sdd/plans/plan-golden_gate_dots/requirements.md`. Visual reference: `.sdd/mockups/golden_gate_dots/alignment.png`, a native Golden Gate window above, Vexel below. It sets the look only, never the scope. It gives no exact value: the native dots start about 20 px from the left edge of the window, the Vexel dots about 14 px.

"Dots" are the window buttons of the current look (`look: 'vexel'`). Only their horizontal place changes. Their look, size, gap, vertical position and actions stay as the batches `golden-gate-look` and `inactive-window` left them.

| ID | Type | Where | What | REQ | Depends |
|----|------|-------|------|-----|---------|
| INT-1 | modify | `src/web/styles.css` (`.window-buttons`, current look only) | Move the group right, so the red dot starts at the distance of the alignment screenshot. The logo and the brand follow, with the same gap after the green dot. Keep the 14 px side padding of `.top-bar`, so the browser and the Windows 11 look do not move. | REQ-21, REQ-22, REQ-24 | — |
| INT-2 | modify | `src/desktop/startup-page.ts` | Start the dots at the distance of INT-1, not 14 px. Change the inline style only: the script and its Content-Security-Policy hash stay as they are. | REQ-23 | INT-1 |

Notes:
- The plan usage button stays at the right end of the top bar (requirements, assumptions of the fix).
- One code path on macOS, Ubuntu and WSL. Ubuntu changes only by the new distance (knowledge base `wsl-keeps-ubuntu-working`).
- The startup page does not import `src/web`, so it repeats the distance of INT-1.
- Tests are written by the tester, after development. Guidance:
  - `e2e/window-buttons.spec.ts` → in the current look, the red dot starts at the new distance from the left edge, and the gap between the green dot and the logo is the same as before (REQ-21, REQ-22).
  - `e2e/windows-look.spec.ts` → in the Windows 11 look, the window buttons stay flush with the right edge and the logo keeps its place (REQ-24).
  - `src/desktop/startup-page.test.ts` → the dots start at the new distance, and the script hash is still valid (REQ-23).
  - The existing check that the browser shows no dots and keeps its bar (`plan-mac_title_bar/REQ-25`) keeps its expected values.
  - Only the checks of the 14 px distance or of the logo place in the current look get new expected values. Every other assertion that runs on Linux today still runs there with the same meaning (knowledge base `macos-keeps-linux-tests`).
  - Each test stays in its current group. A new test that launches Electron goes only in the Electron group (knowledge base `electron-e2e-separate`).
- Update the TopBar, WindowButtons and StartupPage specs with the new distance.

## Human acceptance

### Scenario: The dots start at the native distance from the edge

- REQ → REQ-21, REQ-22
- Given → the desktop app is open in the macOS look, next to a native Golden Gate window, as in the alignment screenshot
- When → the user compares the left end of the two title bars
- Then → the red dot starts at the same distance from the left edge in both windows
- And → the logo, "Vexel" and the version have moved right with the dots, and the gap between the green dot and the logo is as before

### Scenario: The startup screen dots start at the same distance

- REQ → REQ-23
- Given → the desktop app starts and shows "Starting the backend…"
- When → the user looks at the dots at the left of the bar
- Then → they start at the same distance from the left edge as the dots of the top bar

### Scenario: The Windows 11 top bar does not move

- REQ → REQ-24
- Given → the desktop app is open in the Windows 11 look
- When → the user looks at the two ends of the top bar
- Then → the logo and the window buttons are where they were before this change
