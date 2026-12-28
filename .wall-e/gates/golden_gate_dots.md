# Gates — golden_gate_dots

| Date | Phase | Gate | Verdict | Reason |
|------|-------|------|---------|--------|
| 2026-12-02 | analysis | question analyst: fix or evolution | decided | Evolution: `ui_restyle.md` lines 50-58 chose the flat look on purpose |
| 2026-12-02 | analysis | question analyst: where the look applies | escalated | Business: macOS only or every Mac-style platform |
| 2026-12-02 | analysis | question analyst: where the look applies | human decision | Everywhere the Mac-style dots show (macOS, Ubuntu, WSL); Windows 11 look unchanged |
| 2026-12-02 | analysis | question analyst: grey dots in an inactive window | escalated | Business: visible behaviour |
| 2026-12-02 | analysis | question analyst: grey dots in an inactive window | human decision | Yes, as on Golden Gate |
| 2026-12-02 | analysis | question analyst: green dot symbol | decided | Golden Gate triangles, outward to maximize and inward to restore; never full screen (`macos_support` human decision) |
| 2026-12-02 | analysis | G1 analysis | pass | 78/80 lines (narrow); request kept raw; hover glow removal and hover colours in an inactive window follow the Golden Gate reference |
| 2026-12-02 | plan | question planner: reference screenshot in the repository | decided | Copied to `.wall-e/mockups/golden_gate_dots/reference.png`, following the existing `.wall-e/mockups/` folders |
| 2026-12-02 | plan | question planner: startup screen dots | decided | Included, with the inactive state: spec asks for the look wherever the Mac-style dots show |
| 2026-12-02 | plan | G2 requirements | pass | REQ-1..20 cover every requirement of the spec; REQ-1 is a side-by-side visual check |
| 2026-12-02 | plan | G3 coverage | sent back | Test INTs in developer batches (golden-gate-look INT-7..9, inactive-window INT-5..6): move them to the tester notes |
| 2026-12-02 | plan | G3 coverage | pass | Code INTs only (6 + 4 `modify`, paths exist); every REQ covered; REQ lists match; no cycle; acceptance scenarios cover REQ-1..20 |
| 2026-12-02 | dev | G4 development, golden-gate-look | pass | `tsc -b`, web and desktop builds green (re-run); only the 6 INT files plus 4 specs; no test file; `windows11.css` untouched; values sampled from the reference after P3 → sRGB |
| 2026-12-02 | test | G5 tests, golden-gate-look | pass | Only test files; no `.only`/`.skip`; REQ-1..15 tested (REQ-14 by `window-actions.test.ts`); re-run green on macOS and in the Linux container (209 unit, 87 e2e); old `plan-ui_restyle` look tests replaced by this plan |
| 2026-12-02 | dev | G4 development, inactive-window | pass | `tsc -b`, web and desktop builds green (re-run); only the 4 INT files plus specs and the app index row; no test file; focus read from `window` focus/blur and `document.hasFocus()`, no bridge channel |
| 2026-12-02 | test | question tester: contrast of the grey dots (REQ-19) | decided | Keep the current greys: the human chose grey "as on Golden Gate", whose inactive dots are low-contrast too; no contract sets a ratio; the test asks 1.5:1 |
| 2026-12-02 | test | `colours-type.spec.ts` orange check on dot tokens | decided | Test fix accepted: the ThemeTokens rule bans orange for accent tokens only; the 9 dot shades join the existing exception list; the check of the other tokens is unchanged |
| 2026-12-02 | test | `session-registry.test.ts:216` timeout in the full macOS unit run | decided | Outside the plan; passes alone; same 5 s timeout under load seen on the `macos_support` base commit |
| 2026-12-02 | test | G5 tests, inactive-window | pass | Only test files; no `.only`/`.skip`; REQ-16..20 tested; batch re-run green on macOS (74 unit, 57 e2e); tester closing run on macOS 1141 e2e green after the `colours-type` fix, unit 5748 green and 1 load timeout outside the plan |
| 2026-12-02 | test | closing run in the Linux container | pass | e2e 1142 green, 1 red `fixed-order.spec.ts:127` (flaky on the base commit; 9/9 green on re-run); unit 5742 green, 1 red `process-reader` (container pid 1, red on the base commit) |
| 2026-12-02 | analysis (fix) | question analyst: fix or evolution | decided | Fix: the analysis asks for dots that match the native ones side by side in size and spacing; the human calls the result a misalignment; same-day work merged in PR #51 |
| 2026-12-02 | analysis (fix) | size check | sent back | `narrow` budget 80, actual 90 (once only) |
| 2026-12-02 | analysis (fix) | G1 analysis | pass | 78 lines; fix request kept raw; two requirements (edge distance about 20 px, top bar shifts by the same amount); vertical position out of scope |
| 2026-12-02 | plan (fix) | questions planner: REQ-22 extent, REQ-23 startup screen, REQ-24 Windows 11 | decided | All derived from the fixed spec: logo and name move, right end stays; startup screen included; Windows 11 unchanged |
| 2026-12-02 | plan (fix) | G2 requirements | pass | REQ-21..24 cover the two new spec lines; REQ-23 and REQ-24 split for separate checks |
| 2026-12-02 | plan (fix) | G3 coverage | pass | Batch `alignment`: 2 code INTs (`styles.css`, `startup-page.ts`), tests in the notes only; REQ-21..24 covered and in acceptance scenarios; certified batches not reopened |
| 2026-12-02 | dev | G4 development, alignment | pass | Builds green (re-run); `.window-buttons` margin 0 6px (14 + 6 = 20 px), startup `.title-bar` padding 0 20px; `.top-bar` padding unchanged; specs updated; no test file |
| 2026-12-02 | test | G5 tests, alignment | pass | Only test files; no `.only`/`.skip`; REQ-21..24 tested; macOS closing run 1147 e2e green, unit 5749 green and 1 load timeout outside the plan (`main.test.ts`, passes alone); Linux by the tester: 1147 e2e green, unit 5743 green and the container-only `process-reader` |
| 2026-12-02 | test | test runs by the orchestrator | human decision | Test runs go through `sdd-tester` only; KB `tests-run-by-tester` |
| 2026-12-02 | analysis (fix 2) | question analyst: fix or evolution | human decision | Fix: the human asked to reopen the last batch |
| 2026-12-02 | analysis (fix 2) | G1 analysis | pass | 79/80 lines; press highlight replaces "pressed gets darker", rest inner glow, fade 0.3-0.5 s; leave-before-release assumption follows macOS |
| 2026-12-02 | plan (fix 2) | questions planner: inactive glow, green press colour, REQ-33 | decided | Inactive grey stays flat (`alignment.png`); green follows the same lighter rule; REQ-33 kept as a checkable spec assumption |
| 2026-12-02 | plan (fix 2) | G2 requirements | pass | REQ-25..34 cover the new spec lines; REQ-2 and REQ-8 marked replaced, ids kept |
| 2026-12-02 | plan (fix 2) | G3 coverage | pass | `alignment` reopened (human decision); INT-3..7 code only, paths exist; REQ-25..34 covered and in acceptance scenarios; no departure |
| 2026-12-02 | dev | G4 development, alignment (reopened) | pass | Builds green (re-run); only INT-3..7 files plus specs and index; no test file |
| 2026-12-02 | dev | divergences: `::before` press layer, green press shades guessed, pressed red symbol 2.7:1 | decided | Technical: a gradient cannot fade, so a layer does; no pressed green frame exists; the 3:1 rule covers the rest state only |
| 2026-12-02 | test | G5 tests, alignment (reopened) | pass | Only test files; no `.only`/`.skip`; REQ-25..34 tested, old REQ-2/REQ-8 checks replaced; tester runs: macOS 1153 e2e green after the `colours-type` exemption fix, unit 5756 green and 1 known load timeout; Linux 1153 e2e green, unit 5750 green and the container-only `process-reader` |
| 2026-12-02 | test | `colours-type.spec.ts` exemption for the new dot shades | decided | Test fix accepted: the new tokens are fixed dot shades, not accents; same exemption as before |
