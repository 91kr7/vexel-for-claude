# Convention — Technical debt register

The register holds the **known defects and shortcuts left open on purpose**, by a decision of the
human. Without it they stay in a report that nobody reads again.

## Where it lives

- One file → `.wall-e/tech-debt.md`. It is created with the first item. Missing → there is no open debt.
- Two tables → the open items at the top, the closed ones under `## Closed`.

## What goes in

- A defect that is known and that the human decides not to fix now.
- A shortcut taken on purpose, with the contract or the quality it gives up.

## What never goes in

- Work not done yet, ideas and wishes → they are new requests.
- A requirement of the current plan that is not met → it is a defect of the batch, to be fixed.
- A defect the human has not decided on → it stays in the report until they do.
- How the agents must work → convention `.claude/wall-e/conventions/knowledge-base.md`.

## Format

```markdown
# Technical debt

| Id | Date | What | Contract broken | Evidence | Proposed fix | Decided by |
|----|------|------|-----------------|----------|--------------|------------|
| TD-2 | 2026-01-15 | The list shows an old state after a reconnection: the client does not ask for it again. | plan-task_list/REQ-7 | `src/list.test.ts:42` | Ask for the state after each reconnection | The human, 2026-01-15, batch task-list |

## Closed

| Id | Date closed | Closed by |
|----|-------------|-----------|
| TD-1 | 2026-01-10 | Branch `fix/login_timeout`: the session is renewed before it expires. |
```

- `Id` → `TD-<n>`: the highest number of the two tables plus one, never reused.
- `What` → what the user sees, then the cause if known, in one or two sentences.
- `Contract broken` → the qualified REQ id or the spec; "none" if there is no contract.
- `Evidence` → the test or the source line (`file:line`) that shows it.
- `Proposed fix` → the options found, without choosing among them.
- `Decided by` → who left it open, when, and in which step.

## The orchestrator's role (command) — the only writer

- **Opening** → only on a decision of the human, never on your own:
  - the human says it in chat → write the row in that same turn, and say so;
  - a defect stops the work → ask at once;
  - any other defect reported by the subagents and left unfixed → collect it, and ask **once** for all
    of them when the plan is complete, before the reintegration: record it, or drop it. No defect → no
    question.
- Before adding a row, search the register: a defect already there gets no second row.
- **Closing** → when every batch of the plan is `certified`, move the rows of the items the plan closes
  to `## Closed`, on the branch and before the reintegration: they reach `main` together with the fix.
  A plan that is stuck closes nothing.
- A row is never deleted.
- Commit the register with the step in progress (convention `commit.md`).

## The subagents' role — read only

They read `.wall-e/tech-debt.md`, if it exists, and never write it. An item is not an order: nobody fixes
it unless the request asks for it.

- **Analyst** → searches the open items for those in the area of the request. Cites by id those that the
  request closes. If it is not clear whether the request includes one, asks the human.
- **Planner** → the batch that closes an item names it in its frontmatter: `closed_debt: [TD-2]`.
- **Developer** → reports the defects it finds outside the batch, it does not fix them.
- **Tester** → reports a failing test that matches an open item with the id of the item.

## A failing test and an open item

- The item explains the red, it does not make it green → the test is never disabled, weakened or
  removed.
- **Outside the plan's perimeter** → a red that matches an open item does not block the batch: the human
  has already decided. It is reported at every run, with its id.
- **Inside the plan's perimeter** → it blocks the batch like any other red.
