# Gates — keep_session_place

| Date | Phase | Gate | Verdict | Reason |
|------|-------|------|---------|--------|
| 2026-12-30 | startup | `/wall-e` or `/wall-e-fix` | decided | `/wall-e`: the application does what `fixed_order` REQ-3 says, the human now wants a different rule |
| 2026-12-30 | analysis | question analyst fix or evolution | decided | Evolution; source `fixed_order` REQ-3 |
| 2026-12-30 | analysis | question analyst place inside "Needs Input" | decided | End of the group, as today; the request is about the place in the group the session comes from |
| 2026-12-30 | analysis | default "Resume here" keeps the place | decided | Corrected: it starts a new session with a new id; source `fixed_order` requirements, "Resume Here" |
| 2026-12-30 | analysis | G1 analysis | pass | narrow, 66/80 lines; every requirement traced to the request or to today's behaviour |
| 2026-12-30 | plan | defaults of the planner (drag to the first place, drop on the current place, gap with a waiting session, update of the application) | decided | Accepted: they follow REQ-4 and REQ-5; for human review |
| 2026-12-30 | plan | G2 requirements | pass | 12 REQ cover the analysis; every change has a source in the raw request |
| 2026-12-30 | plan | kept place = the id stays in the list of the home group | decided | Accepted: no new saved format, no change to `session-order.ts` or `SessionList.tsx` |
| 2026-12-30 | plan | G3 coverage | pass | One batch, 12 REQ / 2 INT, paths exist, every REQ in a scenario, no departure |
| 2026-12-30 | dev | G4 kept-place | pass | Build re-run green; diff = 2 INT sources + 2 specs, sessions index, status; no test or plan file; no divergence |
| 2026-12-30 | test | removed test "puts a session that comes back to a group at the end" | decided | The behaviour is removed by REQ-1; replaced by "gives a session its old place back after every answer" |
| 2026-12-30 | test | 92 unit files not started with Node 22.13.1 | decided | Environment, not code: jsdom 31 asks Node `^22.22.2`; the same suite is green with Node 22.23.5 |
| 2026-12-30 | test | G5 kept-place | pass | Unit 6646 passed, browser e2e 1088 passed, build green; diff = 4 test files; no skip or only; REQ-1..12 tested |
| 2026-12-30 | closing | reintegration | decided | Pull request into `main`, merge after a green CI; source `pr-to-main-then-release` |
