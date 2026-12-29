# Gates — needs_input_signal

| Date | Phase | Gate | Verdict | Reason |
|------|-------|------|---------|--------|
| 2026-12-29 | analysis | look of the state band, the waiting card and the notice | human decision | Mock `.wall-e/mockups/needs_input_signal/mock.html` approved: "perfetto!" |
| 2026-12-29 | analysis | question analyst: type | decided | Evolution: it reverses a planner assumption of joined_list and adds behaviour |
| 2026-12-29 | analysis | question analyst: several sessions wait | decided | One notice at a time, then the next one; source: approved point 3 |
| 2026-12-29 | analysis | question analyst: button for a session in another terminal | decided | "Open", as today; Vexel cannot answer there |
| 2026-12-29 | analysis | question analyst: phone | decided | Same signals; the approved points set no limit, `unified_ui.md` wants one look |
| 2026-12-29 | analysis | question analyst: solid or glass notice | decided | Glass stays; source: human decision of 2026-12-26 in `unified_ui.md` |
| 2026-12-29 | analysis | text of a card in another terminal | decided | As today: the session name shows only there |
| 2026-12-29 | analysis | G1 | pass | |
| 2026-12-29 | plan | phone interface: amber card, pulses and notice | human decision | The phone gets the same signals as the PC; the notice stays at the top of the page |
| 2026-12-29 | plan | question planner: text when the need is unknown (REQ-14) | decided | "Waiting for your input"; source: raw request, the text of today does not say that the session waits |
| 2026-12-29 | plan | question planner: second request in a row (REQ-5, REQ-21) | decided | It signals again; source: points 2 and 3, "quando arriva la richiesta" |
| 2026-12-29 | plan | plan approval (REQ-13) | decided | "Permission for ExitPlanMode" as today; point 4 speaks only of questions |
| 2026-12-29 | plan | G2 requirements | pass | Sources of three rows to correct, see above |
| 2026-12-29 | plan | G3 coverage | pass | Three batches, 15 INTs, every named path exists |
| 2026-12-29 | dev | G4 request-text | pass | Build repeated, green |
| 2026-12-29 | test | G5 request-text | pass | 585 + 66 unit, 11 e2e green; the tester also ran the full unit suite by mistake, green (6600) |
| 2026-12-29 | dev | G4 session-card-state | pass | Build repeated, green; screenshots compared with the mock: PC, phone, narrow list, Light |
| 2026-12-29 | dev | length of a pulse | decided | 1.1 s as in the approved mock; the 300 ms limit of `plan-ui_transitions/REQ-31` is for transitions |
| 2026-12-29 | dev | hover of an amber card | decided | Full amber border, twice as thick (REQ-7) |
| 2026-12-29 | dev | focus lost when a focused card changes group | decided | Older than this cycle and not caused by the pulses (REQ-10): not fixed, for the human at the closing |
| 2026-12-29 | test | G5 session-card-state | pass | 541 unit and 82 e2e green; look checked by the gatekeeper with screenshots |
| 2026-12-29 | dev | G4 window-notice | pass | Bundle green; the only 6 type errors are in two test files that change by design; screenshots compared with the mock: three themes, external, short message, phone |
| 2026-12-29 | dev | tint of the notice | decided | 17 % amber on the 60 % glass, to look like the mock |
| 2026-12-29 | dev | contrast of the notice over solid colour blocks | decided | About 2.8:1 over `█` areas, at least 4.6:1 over any text; accepted, REQ-24 speaks of a busy terminal and the glass is a human decision |
| 2026-12-29 | dev | double click on the button of the notice | decided | Opens only the first session; needed by REQ-22, as the next notice takes the same place |
| 2026-12-29 | test | G5 window-notice | pass | Unit 6628 passed; browser e2e 1085 passed, 2 failed outside the plan (TD-15, TD-17); types and build green; contrast of the notice at least 4.99:1 over text |
| 2026-12-29 | closing | phone rotation, focus of a moved card, unstable terminal search test | human decision | Recorded as TD-15, TD-16, TD-17; the merge goes on |
| 2026-12-29 | closing | reintegration | decided | Pull request, not a local merge; source `.wall-e/knowledge-base/entries/pr-to-main-then-release.md` |
