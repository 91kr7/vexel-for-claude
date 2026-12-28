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
