---
status: validated
---

# Batches — golden_gate_dots

Requirements: `requirements.md`. Visual reference: `.wall-e/mockups/golden_gate_dots/reference.png`; `alignment.png` for the first fix; `press-frames.png` and `rest-glow.png` for the second fix.

| Batch | Feature | REQ closed | Depends | Status | Human acceptance |
|-------|---------|------------|---------|--------|------------------|
| [golden-gate-look](batches/batch-golden-gate-look.md) | Golden Gate look | REQ-1, REQ-2, REQ-3, REQ-4, REQ-5, REQ-6, REQ-7, REQ-8, REQ-9, REQ-10, REQ-11, REQ-12, REQ-13, REQ-14, REQ-15 | — | certified | The dots look like the Golden Gate dots |
| [inactive-window](batches/batch-inactive-window.md) | Inactive window | REQ-16, REQ-17, REQ-18, REQ-19, REQ-20 | golden-gate-look | certified | The dots turn grey while the window is inactive |
| [alignment](batches/batch-alignment.md) | Alignment; Rest glow and press highlight (fixes of 2026-12-02) | REQ-21, REQ-22, REQ-23, REQ-24, REQ-25, REQ-26, REQ-27, REQ-28, REQ-29, REQ-30, REQ-31, REQ-32, REQ-33, REQ-34 | golden-gate-look, inactive-window | certified | A pressed dot lights up like the native one |

Order: golden-gate-look, then inactive-window. The grey state and its hover start from the colours and symbols of the first batch. alignment holds the two fixes of 2026-12-02. It runs alone, because the other two batches are certified.

## Assumptions and decisions

- **Window focus.** The page reads the focus with the `focus` and `blur` events of `window` and with `document.hasFocus()`. The client page and the startup page both do it, so no new desktop bridge channel is needed. The main process already tracks the focus for the notifications, but it does not send it to the page.
- **No new component.** The new glyphs go into IconSet. The focus state stays inside WindowButtons and the startup page, because the dots are its only user.
- **Values.** The plan sets no colour or size values. The implementer takes them from the reference screenshot (requirements, "Values").
- **Startup page values.** The startup page does not import `src/web` (StartupPage spec). It repeats the values of ThemeTokens, as it does today.
- **No platform branch.** The same styles and the same focus code run on macOS, Ubuntu and WSL.
- **Fix of 2026-12-02: one small batch.** `alignment` moves the dots of the current look to the native distance from the edge. golden-gate-look and inactive-window are certified and are not reopened. The batch builds no new component and touches two files (`src/web/styles.css`, `src/desktop/startup-page.ts`).
- **Where the shift lives.** The dots group moves, and the logo follows it. The side padding of the top bar stays 14 px, because the browser and the Windows 11 look share it (REQ-24, `plan-mac_title_bar/REQ-25`).
- **Second fix of 2026-12-02: `alignment` is reopened (human decision).** The rest glow and the press highlight go into `alignment` and not into a batch of their own. This breaks the "one batch = one feature" rule of the plan, not the spec, so it is not a departure. The batch goes back from `certified` to `todo`. Its INT-1 and INT-2 are already done; INT-3 to INT-7 are new.
- **No new component, no script change.** The second fix touches `src/web/theme/tokens.css`, `src/web/styles.css` and the inline style of `src/desktop/startup-page.ts`. `WindowButtons.tsx` does not change: the dots already act on click, so a release away from a dot runs no action (REQ-33).
- **Press without layout change.** The larger pressed dot uses a transform, so the group, the logo and the distance from the edge (REQ-21, REQ-22) stay still.
- **Fade timing in tests.** Tests read the transition durations from the computed styles. They do not time the fade, so a loaded machine cannot fail them (knowledge base `e2e-load-proof-time-limits`).

## Departures

None.

## Coverage check

The gatekeeper validated the coverage of REQ-1 to REQ-20 on 2026-12-02. It validated the coverage of REQ-21 to REQ-24 (fix batch) on 2026-12-02. It validated the coverage of REQ-25 to REQ-34 (second fix) on 2026-12-02.

| REQ | INT | Closes in |
|-----|-----|-----------|
| REQ-1 | golden-gate-look/INT-1, INT-4 | golden-gate-look |
| REQ-2 | golden-gate-look/INT-1, INT-4 | golden-gate-look |
| REQ-3 | golden-gate-look/INT-4 | golden-gate-look |
| REQ-4 | golden-gate-look/INT-2, INT-3, INT-5 | golden-gate-look |
| REQ-5 | golden-gate-look/INT-1, INT-5 | golden-gate-look |
| REQ-6 | golden-gate-look/INT-2, INT-3 | golden-gate-look |
| REQ-7 | golden-gate-look/INT-5 | golden-gate-look |
| REQ-8 | golden-gate-look/INT-5 | golden-gate-look |
| REQ-9 | golden-gate-look/INT-1 | golden-gate-look |
| REQ-10 | golden-gate-look/INT-4 | golden-gate-look |
| REQ-11 | golden-gate-look/INT-6 | golden-gate-look |
| REQ-12 | golden-gate-look/INT-4, INT-5 | golden-gate-look |
| REQ-13 | golden-gate-look/INT-3 | golden-gate-look |
| REQ-14 | golden-gate-look/INT-3 | golden-gate-look |
| REQ-15 | golden-gate-look/INT-3 | golden-gate-look |
| REQ-16 | inactive-window/INT-1, INT-2, INT-3 | inactive-window |
| REQ-17 | inactive-window/INT-2, INT-3 | inactive-window |
| REQ-18 | inactive-window/INT-3 | inactive-window |
| REQ-19 | inactive-window/INT-1, INT-3 | inactive-window |
| REQ-20 | inactive-window/INT-4 | inactive-window |
| REQ-21 | alignment/INT-1 | alignment |
| REQ-22 | alignment/INT-1 | alignment |
| REQ-23 | alignment/INT-2 | alignment |
| REQ-24 | alignment/INT-1 | alignment |
| REQ-25 | alignment/INT-3, INT-4 | alignment |
| REQ-26 | alignment/INT-4 | alignment |
| REQ-27 | alignment/INT-3, INT-5 | alignment |
| REQ-28 | alignment/INT-5 | alignment |
| REQ-29 | alignment/INT-3, INT-5 | alignment |
| REQ-30 | alignment/INT-3, INT-5 | alignment |
| REQ-31 | alignment/INT-6 | alignment |
| REQ-32 | alignment/INT-6 | alignment |
| REQ-33 | alignment/INT-6 | alignment |
| REQ-34 | alignment/INT-7 | alignment |

- REQ-2 and REQ-8 are replaced by REQ-25 to REQ-33 (requirements, second fix). They closed in golden-gate-look; alignment/INT-4 to INT-6 replace that code.
- The table lists the code INTs only. The tester writes the tests after development, following the "Tests" note of each batch.
- Every REQ is served by at least one INT. Each REQ closes in one batch only.
- Every INT serves at least one REQ. There is no enabling intervention.
- REQ-14 needs no code change: see the notes of `batch-golden-gate-look`.
