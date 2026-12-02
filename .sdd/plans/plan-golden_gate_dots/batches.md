---
status: validated
---

# Batches — golden_gate_dots

Requirements: `requirements.md`. Visual reference: `.sdd/mockups/golden_gate_dots/reference.png`, and `alignment.png` for the fix.

| Batch | Feature | REQ closed | Depends | Status | Human acceptance |
|-------|---------|------------|---------|--------|------------------|
| [golden-gate-look](batches/batch-golden-gate-look.md) | Golden Gate look | REQ-1, REQ-2, REQ-3, REQ-4, REQ-5, REQ-6, REQ-7, REQ-8, REQ-9, REQ-10, REQ-11, REQ-12, REQ-13, REQ-14, REQ-15 | — | certified | The dots look like the Golden Gate dots |
| [inactive-window](batches/batch-inactive-window.md) | Inactive window | REQ-16, REQ-17, REQ-18, REQ-19, REQ-20 | golden-gate-look | certified | The dots turn grey while the window is inactive |
| [alignment](batches/batch-alignment.md) | Alignment (fix of 2026-12-02) | REQ-21, REQ-22, REQ-23, REQ-24 | golden-gate-look | implemented | The dots start at the native distance from the edge |

Order: golden-gate-look, then inactive-window. The grey state and its hover start from the colours and symbols of the first batch. alignment is the fix of 2026-12-02. It runs alone, because the other two batches are certified.

## Assumptions and decisions

- **Window focus.** The page reads the focus with the `focus` and `blur` events of `window` and with `document.hasFocus()`. The client page and the startup page both do it, so no new desktop bridge channel is needed. The main process already tracks the focus for the notifications, but it does not send it to the page.
- **No new component.** The new glyphs go into IconSet. The focus state stays inside WindowButtons and the startup page, because the dots are its only user.
- **Values.** The plan sets no colour or size values. The implementer takes them from the reference screenshot (requirements, "Values").
- **Startup page values.** The startup page does not import `src/web` (StartupPage spec). It repeats the values of ThemeTokens, as it does today.
- **No platform branch.** The same styles and the same focus code run on macOS, Ubuntu and WSL.
- **Fix of 2026-12-02: one small batch.** `alignment` moves the dots of the current look to the native distance from the edge. golden-gate-look and inactive-window are certified and are not reopened. The batch builds no new component and touches two files (`src/web/styles.css`, `src/desktop/startup-page.ts`).
- **Where the shift lives.** The dots group moves, and the logo follows it. The side padding of the top bar stays 14 px, because the browser and the Windows 11 look share it (REQ-24, `plan-mac_title_bar/REQ-25`).

## Departures

None.

## Coverage check

The gatekeeper validated the coverage of REQ-1 to REQ-20 on 2026-12-02. It validated the coverage of REQ-21 to REQ-24 (fix batch) on 2026-12-02.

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

- The table lists the code INTs only. The tester writes the tests after development, following the "Tests" note of each batch.
- Every REQ is served by at least one INT. Each REQ closes in one batch only.
- Every INT serves at least one REQ. There is no enabling intervention.
- REQ-14 needs no code change: see the notes of `batch-golden-gate-look`.
