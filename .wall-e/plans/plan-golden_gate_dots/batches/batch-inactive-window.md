---
batch: inactive-window
feature: Inactive window
closed_req: [REQ-16, REQ-17, REQ-18, REQ-19, REQ-20]
depends: [golden-gate-look]
---

# Batch inactive-window

Requirements: `.wall-e/plans/plan-golden_gate_dots/requirements.md`. Visual reference: `.wall-e/mockups/golden_gate_dots/reference.png`. It sets the look only, never the scope.

"Dots" are the window buttons of the current look (`look: 'vexel'`). This batch starts from the Golden Gate look of batch `golden-gate-look`. It does not touch the Windows 11 look (`src/web/theme/windows11.css`).

The page reads the window focus by itself: the `focus` and `blur` events of `window`, and `document.hasFocus()` at load. No new desktop bridge channel.

| ID | Type | Where | What | REQ | Depends |
|----|------|-------|------|-----|---------|
| INT-1 | modify | `src/web/theme/tokens.css` (`--window-*`) | Add the grey fill and the grey border of the dots of an inactive window. The grey may differ between Light and the dark themes, so that it stays visible on the top bar. | REQ-16, REQ-19 | — |
| INT-2 | modify | `src/web/WindowButtons.tsx` (current look only) | Follow the window focus. Mark the group as inactive while the window has no focus, and remove the mark when it gets the focus back. | REQ-16, REQ-17 | — |
| INT-3 | modify | `src/web/styles.css` (`.window-button`, current look only) | Inactive group: grey dots with the grey border of INT-1, no symbol. Pointer over an inactive group: colours and symbols of the active look. | REQ-16, REQ-17, REQ-18, REQ-19 | INT-1, INT-2 |
| INT-4 | modify | `src/desktop/startup-page.ts` | Give the startup page the same inactive state with its inline script and styles, in the light grey of INT-1. Keep the Content-Security-Policy hash in step with the changed script. | REQ-20 | INT-1, INT-3 |

Notes:
- The themes are Light, Dark and Dark Blue. REQ-19 holds in all three. The startup page is always light.
- The colours of the active dots stay the same in every theme. Only the grey may follow the theme.
- One code path on macOS, Ubuntu and WSL. Ubuntu keeps its current behaviour except the grey dots (knowledge base `wsl-keeps-ubuntu-working`).
- Tests are written by the tester, after development. Guidance:
  - `src/desktop/startup-page.test.ts` → the startup page marks its dots inactive on window `blur`, unmarks them on `focus`, and keeps a valid script hash (REQ-20).
  - `e2e/window-buttons.spec.ts` → grey dots after a window `blur`, colours back after `focus`, colours and symbols on hover while inactive, grey visible in every theme (REQ-16 to REQ-19).
  - Each test stays in its current group. A test of the real window focus launches Electron, so it goes only in the Electron group (knowledge base `electron-e2e-separate`).
  - Every assertion that runs on Linux today still runs there with the same meaning (knowledge base `macos-keeps-linux-tests`).
- Update the WindowButtons, StartupPage and ThemeTokens specs with the inactive state.

## Human acceptance

### Scenario: The dots turn grey while the window is inactive

- REQ → REQ-16, REQ-17, REQ-18, REQ-19
- Given → the desktop app is open in the macOS look, in the dark or in the light theme
- When → the user clicks another app, moves the pointer over the dots of the Vexel window, then clicks the Vexel window
- Then → the dots turn grey and stay visible on the top bar. Under the pointer they show their colours and symbols. After the click they keep their colours

### Scenario: The startup screen dots turn grey too

- REQ → REQ-20
- Given → the desktop app starts and shows "Starting the backend…"
- When → the user clicks another app, then moves the pointer over the dots of the Vexel window
- Then → the dots are grey, and under the pointer they show their colours and symbols
