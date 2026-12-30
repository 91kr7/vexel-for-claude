---
description: "Fixes a bug by reopening the batch that built the broken function, with no new analysis and no new plan: a test that reproduces the bug, the fix, then the complete test suites. Use when the application does not do what it should: an error, a wrong result, something that no longer works. Not for a behavior that works as decided and that the human now wants different, which goes through /wall-e, and not for a defect of the look alone, which goes through /wall-e-look."
argument-hint: "<what goes wrong, in free text | empty = resume the open fix>"
---

# /wall-e-fix — Fix a bug in a finished plan

Fixes the bug described in `$ARGUMENTS`. The analysis, the requirements and the batch exist already: the
batch that built the function is reopened, corrected and certified again.

## Role

- You (the main session) are the **orchestrator and the gatekeeper**, as in `/wall-e`. You write no code and
  no tests: `wall-e-developer` fixes, `wall-e-tester` proves. `wall-e-analyst` and `wall-e-planner` are not used.
- These sections of `.claude/commands/wall-e.md` hold here too, read them: "When you stop for the human",
  "Answering questions", "Earlier decisions of the human", and the gates G4 and G5.
- Conventions to read and follow, in `.claude/wall-e/conventions/`: `branching.md`, `commit.md`,
  `command-execution.md`, `identifiers.md`, `tech-debt.md` and `knowledge-base.md` (orchestrator role).

## Is it a bug?

Compare what the human reports with the requirements, not with the code.

| Case | What to do |
|------|------------|
| A REQ says what should happen, and the application does not do it | A bug: go on |
| The function has its REQs, but none covers this situation | A bug with a **missing requirement**: go on, see step 2 |
| The application does what the REQ says, and the human now wants something else | Not a bug: `/wall-e` |
| No plan covers the function | `/wall-e` |
| Only the look is wrong | `/wall-e-look` |

- A later plan can change a REQ of an older one → the most recent holds. The same for the decisions of the
  human in `.wall-e/gates/`.
- Not a bug → tell the human why in one line, citing the REQ, then run the other command at once with their
  request, in their own words.
- You cannot tell which case it is → ask the human, with the text of the REQ.

## Steps

### 1. Find the batch

1. Get the date with `date +%Y-%m-%d`.
2. Look for a batch `reopened`, also on the branches not merged into `main`:
   - `$ARGUMENTS` empty → switch to its branch, and go on from the first step that is not done: the commits and
     the section `## Bugs` tell which. No such batch → ask the human for the bug.
   - the new bug belongs to that same batch → switch to its branch and add the bug there, from step 3.
3. From the words of the human, find the component: the module indexes, then its spec. The section
   `Requirements served` of the spec gives the ids of the REQs: search their text. The spec has no such
   section → search the texts in `.wall-e/plans/*/requirements.md`.
4. Decide the case with the table above.
5. The batch that closes the REQ is the one to reopen. Two batches fit equally → the most recent. Its plan has
   batches in another status than `certified` and `reopened`, i.e. its cycle is still open → do not start: the
   bug is a defect of that cycle, tell the human to resume it with `/wall-e`.
6. **Missing requirement** → write the REQ in one sentence and ask the human to confirm it, before you open the
   branch. They refuse it → there is nothing to fix: stop.
7. More than one bug in the request → do this for each. They share one branch and one closing run.

### 2. Reopen it

1. Open the branch from `main` → `fix/<short slug of the bug>`, a name that no other branch has. It is a new
   branch: the one of the plan is already merged, and stays as it is.
2. **Missing requirement**, confirmed by the human:
   - add it to `requirements.md` with the next free number, and to the REQs of the batch: the table and the
     coverage check of `batches.md`, the frontmatter and a scenario of the batch file. In the coverage check,
     `BUG-n` takes the place of the INT;
   - log it as `human decision` in `.wall-e/gates/<slug of the plan>.md`.
3. Write the bug in the batch file, in the section `## Bugs`, created with the first one:

   | ID | Date | What the user sees | Expected (REQ) | Proof | Cause | Status |
   |----|------|--------------------|----------------|-------|-------|--------|
   | BUG-1 | 2026-01-15 | The list stays empty after a reconnection | REQ-7 | — | — | open |

   Status → `open`, `fixed` or `not reproduced`. `Proof` and `Cause` are filled at steps 3 and 4.

4. Set the batch to `reopened` in `batches.md`. The other batches stay `certified`.
5. **Commit** → `wall-e-fix: reopen batch <slug> for <bug>`.

### 3. Reproduce it

1. Launch `wall-e-tester` with a **bug request**: the batch file, the ids of the bugs, `requirements.md` and the
   date. It writes the test of each bug, and sees it fail.
2. Check its report → the test fails **because of the bug**, at the assertion on the result, and no source file
   changed.
3. The bug does not show → do not try a fix at random. Ask the human how to see it: the steps, the data, the
   system. Then resume the tester. It still does not show, or the human says that it is solved → see "Nothing to
   fix".
4. No test can reproduce it, for a reason that you find valid → go on without. The human checks the fix before
   the merge (step 6).
5. Fill `Proof` in the `Bugs` table → the test (`file:line`), or `by hand:` and the steps to see the bug.
6. **Commit** → `wall-e-fix: test that reproduces <bug>`. The test is red on purpose until step 4.

**Nothing to fix** → set the bug to `not reproduced`, and the batch back to `certified` if no other bug is open.
Commit. No other bug → keep the test only if it proves something that no test proved, and close as at step 6.

### 4. Fix it

1. Launch `wall-e-developer` with a **bug request**: the batch file, the ids of the bugs, `requirements.md`, the
   date and the report of the tester.
2. Apply gate **G4**, with one change: the diff holds the files that the **cause** explains, even when no INT
   of the batch names them. In addition:
   - the fix removes the cause that the developer names, and does not only hide its effect;
   - the same cause in another place of the code → it is fixed too when it breaks a REQ of this plan.
     Otherwise report it.
3. Write the cause in the `Bugs` table, in one sentence.
4. **Commit** the code and the specs → `wall-e-fix: <what is fixed>`.

### 5. Test the whole application

1. Resume `wall-e-tester`, with the summary of the developer. A new session → launch it again, with the inputs of
   step 3 too. First the tests of the bugs, then the closing run
   of a last batch: the **complete e2e suite and the whole unit suite**. Always, whatever the size of the fix: a
   fix can break what worked. Do not ask the human.
2. The **perimeter** of a fix is the bugs and their REQs, not the whole batch. The test plan and the coverage of
   G5 concern only those.
3. Apply gate **G5**, with its loop on red tests. After a new fix, run the red tests first. The complete suites
   run again once, when those are green.
4. A red outside the perimeter that matches an open item of the technical debt does not block the fix, as
   `tech-debt.md` says.
5. **Commit** what the tester changed, if anything.

### 6. Close

1. A bug with the proof `by hand` → ask the human to check it, with the steps. No certification and no merge
   before their yes.
2. Everything green, apart from the open technical debt → set the bugs to `fixed` and the batch to `certified`.
   A bug that was an item of the technical debt → close the item.
3. Other defects found and not fixed → ask the human once whether to record them (`tech-debt.md`).
4. **Commit** → `wall-e-fix: certify batch <slug>`.
5. Reintegrate the branch without asking, as `branching.md` and the knowledge base say.
6. Report, in short:
   - the bug, its cause and the fix, in the words of the user;
   - the plan and the batch reopened, and the REQ added, if any;
   - the test that now protects from the bug, or the check by hand, and the result of the complete suites;
   - what was found and not fixed;
   - the outcome of the reintegration.
