# Gates — joined_list

| Date | Phase | Gate | Verdict | Reason |
|------|-------|------|---------|--------|
| 2026-12-28 | analysis | look of the list | human decision | Proposal B of the mock, styles only, no added elements |
| 2026-12-28 | analysis | hiding the list | human decision | An option hides the list and leaves the navigation column and the terminal |
| 2026-12-28 | analysis | how it hides | decided | A button beside the title, and a click on the active entry; the state is saved on the device; the human was told and can object |
| 2026-12-28 | analysis | G1 | pass | |
| 2026-12-28 | plan | number of batches | human decision | One batch only, quick |
| 2026-12-28 | plan | G2 requirements | pass | The planner defaults hold: no state bar on the cards, the request box stays |
| 2026-12-28 | plan | G3 coverage | pass | One batch, 10 INTs |
| 2026-12-28 | dev | G4 joined-list | pass | Build green in a copy; screenshots compared with the mock |
| 2026-12-28 | dev | open card in Light | decided | New fill and darker state colours on that card, for REQ-4 and REQ-5 |
| 2026-12-28 | dev | `onError` of EndedEntryActions | decided | Not named in the batch; needed to show an error with the list hidden (REQ-11) |
| 2026-12-28 | test | tab order test of ProjectList | decided | "Hide the list" comes first; source REQ-6 and the mock |
| 2026-12-28 | test | G5 joined-list | pass | Unit 6579 passed, 1 failed; browser e2e 1073 passed, 1 failed. Both failures were outdated tests, updated and green alone |
| 2026-12-28 | after release to main | shadow of the session area | human decision | Same as the block at its left; removed, as the 12 px around it cut it |
| 2026-12-28 | after release to main | slide of the list | human decision | A modern effect to hide and show the list; supersedes the analyst default "no effect" |
| 2026-12-28 | after release to main | G5 slide of the list | pass | Unit 6580 passed; 22 related e2e files, 299 passed; no complete e2e run |
| 2026-12-28 | after release to main | cards of the sessions not open | human decision | They keep border and background; REQ-2 and the analysis corrected, departure from the mock |
| 2026-12-28 | after release to main | G5 session cards | pass | Unit 1017 passed; 16 e2e files, 225 passed and 1 failed: a race in the every-screen test, fixed, 13 of 13 |
