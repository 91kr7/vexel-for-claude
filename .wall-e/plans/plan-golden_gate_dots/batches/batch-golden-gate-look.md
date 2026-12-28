---
batch: golden-gate-look
feature: Golden Gate look
closed_req: [REQ-1, REQ-2, REQ-3, REQ-4, REQ-5, REQ-6, REQ-7, REQ-8, REQ-9, REQ-10, REQ-11, REQ-12, REQ-13, REQ-14, REQ-15]
depends: []
---

# Batch golden-gate-look

Requirements: `.wall-e/plans/plan-golden_gate_dots/requirements.md`. Visual reference: `.wall-e/mockups/golden_gate_dots/reference.png`. The native Golden Gate dots are at the top, the current Vexel dots below. The screenshot sets the look only, never the scope. It gives no exact values: take colours, sizes and spacing from it.

"Dots" are the window buttons of the current look (`look: 'vexel'`). The Windows 11 look lives in `src/web/theme/windows11.css`, and this batch does not touch that file. The dots have one look on every platform: no macOS, Ubuntu or WSL branch.

| ID | Type | Where | What | REQ | Depends |
|----|------|-------|------|-----|---------|
| INT-1 | modify | `src/web/theme/tokens.css` (`--window-*`) | Set the Golden Gate fill of the three dots. Add a darker border shade and a dark symbol shade of each dot's own colour. Use the same values in every theme. | REQ-1, REQ-2, REQ-5, REQ-9 | — |
| INT-2 | modify | `src/web/icons/Icons.tsx` (IconSet) | Add glyphs drawn for the client: two triangles that point out, and two that point in, as in the screenshot. Add a × and a − of the same stroke when the Lucide ones do not match it. | REQ-4, REQ-6 | — |
| INT-3 | modify | `src/web/WindowButtons.tsx` (current look only) | Use the glyphs of INT-2: out triangles when a click maximizes, in triangles when it restores. Keep the actions, the accessible names and the keyboard focus as they are. | REQ-4, REQ-6, REQ-13, REQ-14, REQ-15 | INT-2 |
| INT-4 | modify | `src/web/styles.css` (`.window-button`, current look only) | At rest: size and spacing of the screenshot, the Golden Gate depth, and a border in the darker shade of INT-1. No symbol. | REQ-1, REQ-2, REQ-3, REQ-10, REQ-12 | INT-1 |
| INT-5 | modify | `src/web/styles.css` (`.window-button`, current look only) | Pointer over the group: all three symbols show in their dark shade. Remove the hover glow and the hover brightness. Keep `:active` darker. | REQ-4, REQ-5, REQ-7, REQ-8, REQ-12 | INT-4 |
| INT-6 | modify | `src/desktop/startup-page.ts` | Give the dots of the startup page the look of INT-1 to INT-5: same values, glyphs, hover and press. The page does not import `src/web`, so it repeats the values. | REQ-11 | INT-1, INT-2, INT-4, INT-5 |

Notes:
- The themes are Light, Dark and Dark Blue. REQ-9 holds in all three.
- REQ-10: the same CSS runs on macOS, Ubuntu and WSL. Ubuntu keeps its current code path (knowledge base `wsl-keeps-ubuntu-working`).
- REQ-14: the green dot keeps its current action (INT-3). The window options of `src/desktop/main.ts` stay as they are, and so do the tests that check them.
- Tests are written by the tester, after development. Guidance:
  - `src/desktop/startup-page.test.ts` → the new values of the startup page dots: border shade, symbol shade, triangles by window state, no glow (REQ-11).
  - `e2e/window-buttons.spec.ts` → the computed styles of the dots: border shade, no symbol at rest, symbols on hover, triangles by window state, no glow, darker on press, readable in every theme (REQ-1 to REQ-9).
  - `e2e/window-buttons.spec.ts`, `e2e/windows-look.spec.ts` → the existing checks of actions, accessible names and focus keep their expected values. The Windows 11 buttons keep their styles (REQ-12, REQ-13, REQ-15).
  - Each test stays in its current group. A new test that launches Electron goes only in the Electron group (knowledge base `electron-e2e-separate`).
  - Every assertion that runs on Linux today still runs there with the same meaning (knowledge base `macos-keeps-linux-tests`). Only the values this batch changes get new expected values.
- Update the WindowButtons, StartupPage, IconSet and ThemeTokens specs. The current specs say "no border" and "glow on hover", and this batch replaces both.

## Human acceptance

### Scenario: The dots look like the Golden Gate dots

- REQ → REQ-1, REQ-2, REQ-3, REQ-4, REQ-5, REQ-6, REQ-7, REQ-8, REQ-9, REQ-10, REQ-13, REQ-14, REQ-15
- Given → the desktop app is open in the macOS look, next to the reference screenshot
- When → the user moves the pointer over the dots, clicks the green dot, then clicks it again
- Then → at rest the dots have no symbol and match the screenshot in colour, darker border, depth, size and spacing. Under the pointer all three show their dark symbol with no glow, and a pressed dot gets darker. The window maximizes without full screen, and the green triangles point in
- And → the second click restores the window, and the triangles point out again

### Scenario: The startup screen has the same dots

- REQ → REQ-11
- Given → the desktop app starts and shows "Starting the backend…"
- When → the user moves the pointer over the dots
- Then → the dots look and react as the dots of the top bar

### Scenario: The Windows 11 window buttons do not change

- REQ → REQ-12
- Given → the desktop app is open in the Windows 11 look
- When → the user moves the pointer over the window buttons
- Then → the buttons look and react as before this change
