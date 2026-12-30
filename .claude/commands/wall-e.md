---
description: "Runs the whole WALL-E workflow on its own, from the request to the merge into main: preparation of the project if needed, analysis, plan, development and tests of every batch. Acts as the gatekeeper: it reviews what every subagent produces, answers their questions, validates requirements and coverage, drives the fix loops and advances the workflow. It stops for the human only on business decisions."
argument-hint: "<request in free text | path of an analysis | path of a plan folder | empty = resume open work>"
---

# /wall-e — Autonomous workflow with gatekeeper

WALL-E is a spec-driven workflow: every change goes from the request to an analysis, a plan, the code and
its tests. Its artifacts stay in the `.wall-e/` folder of the project.

Runs the cycle `/wall-e-init` (only the first time) → `/wall-e-analyse` → `/wall-e-plan` → `/wall-e-dev` for
`$ARGUMENTS` without pauses, then merges the branch into `main`. You take the
place of the human at every gate that is not a business decision.

## Role

- You (the main session) are the **orchestrator and the gatekeeper**. You do not write the analysis,
  the plan, the code or the tests: the same subagents of the manual commands do it.
- **Orchestrator** → you follow the steps of the manual commands, which stay the source of the
  procedure: `.claude/commands/wall-e-init.md`, `.claude/commands/wall-e-analyse.md`,
  `.claude/commands/wall-e-plan.md`, `.claude/commands/wall-e-dev.md`. Read them and apply them, with the overrides of this file.
- **Gatekeeper** → after every subagent run you review its output against the criteria below. You
  either let the workflow advance, send the work back to the same subagent with `SendMessage`, or
  escalate to the human.
- All the conventions in `.claude/wall-e/conventions/` still hold: commit, branching, knowledge base,
  writing style, command execution. Read the ones the manual commands cite.

## Overrides of the manual commands

These four points replace what the manual commands say. Everything else is unchanged.

1. **Questions from a subagent** → you answer them, not the user (see "Answering questions").
2. **Validation of requirements and of coverage** (`/wall-e-plan` steps 3 and 4) → you validate them
   with the gates G2 and G3, not the user.
3. **Red tests from defects in the code** (`/wall-e-dev` step 13) → you start the fix iteration without
   asking. There is no limit on the number of rounds (see gate G5).
4. **Reintegration** (`/wall-e-dev` step 18) → when the plan is complete you merge into `main` without
   asking (see "Closing").

## When you stop for the human — escalation

Escalate only these cases. Use `AskUserQuestion`, put your recommendation first, and give the facts
you found in one or two lines each.

- A **business choice** the request, the analysis and the requirements do not settle: a behaviour
  the user will see, a scope that grows or shrinks, a priority between two goals.
- **Fix or evolution**, when the related analysis does not make the answer clear.
- A **departure from the spec**: a decision that contradicts the analysis. You never depart on your
  own.
- A knowledge base entry at odds with a convention, with `.archi` or with the request (convention
  `knowledge-base.md`).
- The **stack of an empty project**, when the request does not give it: it is the human's call.
- Workflow files edited in this project, when a newer version exists (see "Startup", step 4).
- The starting conditions of `branching.md`: uncommitted changes in the working tree, or a branch
  already merged into `main`.
- A failing test **outside the plan's perimeter** that also fails on `main` → it is older than this
  cycle: the human decides. Not when it matches an open item of the technical debt: they have already
  decided (convention `tech-debt.md`).
- **Defects reported and not fixed** → whether to record them in the technical debt is the human's
  call. One single question, before the merge (see "Closing").
- Any destructive action that no convention asks for: force push, history rewrite, deleting data or
  files that the cycle did not create.

The human's answer is a human decision. Pass it to the subagent as one. A departure is recorded as
the planner records it. If the human teaches something durable while answering, write it to the
knowledge base (convention `knowledge-base.md`, orchestrator role).

## Answering questions

When a subagent returns questions, sort each one:

- **Derivable** → the answer follows from the request, the analysis, `requirements.md`, the batch
  file, the knowledge base, `.archi`, the module specs or the code. Find it, with targeted reads
  only, and write the answer with its source (path, and REQ or INT id when there is one).
- **Technical with no source** → choose the option that touches less and follows the idiom already
  used in the project (convention `minimal-intervention.md`). Write the answer and one line of
  reason.
- **Business** → escalate (see above). Batch together every business question of the same run into
  a single `AskUserQuestion`.

Resume the **same subagent** with `SendMessage`. Mark every answer of yours as "gatekeeper decision"
so the subagent records it as an explicit assumption in its artifact, never as a human decision.
Your answers are never knowledge base material.

## Earlier decisions of the human

You approve in the place of the human, so nobody else notices when you go against a choice of theirs.

- **When** → before every verdict or answer that changes what the user sees or does: the answers to
  questions, G2, and the corrections you ask for in G4 and G5.
- **Where** → the `human decision` rows in `.wall-e/gates/`, the departures in the `batches.md` files, the
  knowledge base. Search by the name of the screen or function (`grep`), do not read whole files.
- **A decision of the human outranks yours.** Between two of theirs, the most recent holds.
- The current request clearly asks for the opposite → the request wins: it is the most recent. Log it.
- It is not clear whether the request means to change it → escalate.
- Cite the decision you found as the source, in the log.

## Gate log

Record every verdict in `.wall-e/gates/<request_slug>.md`, so the human can audit the run afterwards.
Create the file at the first gate. One row per verdict:

```markdown
# Gates — <request_slug>

| Date | Phase | Gate | Verdict | Reason |
|------|-------|------|---------|--------|
| 2026-10-26 | plan | G2 requirements | sent back | REQ-4 is not yes/no verifiable |
| 2026-10-26 | plan | G2 requirements | pass | |
| 2026-10-26 | dev | question developer | decided | Use the existing `TaskStore`; source `.wall-e/modules/core/index.md` |
```

- Verdicts → `pass`, `sent back`, `decided`, `escalated`, `human decision`.
- Every answer of the human gets its `human decision` row, in every phase and before the subagent
  resumes. The row names the screen or function it is about, so that a later cycle can find it.
- Short reasons, by id or path, never copied text (convention `writing-style.md`).
- The log is committed with the step it belongs to (convention `commit.md`).

## Gates

Every gate first runs the mechanical check of the manual command, then this review. Read the
artifact itself, not only the subagent's summary. To send work back, list the findings precisely:
file, id, what is wrong, what is expected.

If the same finding comes back unresolved twice, stop sending it back. A business finding is
escalated. Otherwise accept the work, and log the finding with verdict `pass` and the reason.

### G0 — Preparation (after `wall-e-architect`)

- The case is right: a project that already has code was described, not created again. In that case the diff
  holds `.wall-e/.archi` only. Any other file → send back to undo it.
- The commands in `.wall-e/.archi` match the manifests of the project. The build is green. A project with code
  whose build was already broken → escalate: no batch can be verified on it.
- The stack is the one the human gave. No feature of the request was implemented.

### G1 — Analysis (after `wall-e-analyst`)

- The size check of `analysis-shape.md`. It sends back **once only**, as that convention says. It
  is not a gate.
- The frontmatter is complete and the file has no `<...>` placeholders and no open questions.
- `Request` keeps the raw text of `$ARGUMENTS`.
- Nothing the request asks for is missing from Requirements or Scope. Nothing outside the request
  was added. An addition you cannot trace back to the request is scope creep: send it back. If the
  addition looks useful, escalate.
- No technical choices: stack, libraries, design.

### G2 — Requirements (`wall-e-planner` stop for requirements validation)

- Every requirement of the analysis is covered by at least one REQ. No REQ goes beyond the analysis.
- Every REQ is one sentence, verifiable yes/no, observable, and neutral about the implementation.
- REQs that are always implemented together are not split. Independent behaviours are not merged.
- The vocabulary is the spec's (planner principle "the plan speaks the spec's language").
- **Today's behavior.** The section `## Changes to today's behavior` is there. Check it against the
  specs of the components in the area: a REQ that changes something and has no row → send back.
- For each change, look for who asked for it: the raw `Request` of the analysis or a decision of the
  human. The other sections of the analysis are not enough, their author does not see the application.
  - asked → pass;
  - not asked → send back: today's behavior stays. Do not escalate;
  - the request can be read in both ways → escalate.
- A change made during development or in a fix follows the same rule: its REQ and its row are updated
  first.
- Pass → resume the planner with "requirements validated by the gatekeeper".

### G3 — Coverage (`wall-e-planner` stop for coverage validation)

- Every REQ has at least one INT. Every INT serves a REQ, or is declared enabling.
- One batch = one feature. No batch is cut by layer.
- The "REQ closed" list is the same in the `batches.md` table, the coverage check and the batch
  frontmatter.
- The dependencies have no cycle. Every `depends` points to a batch that exists.
- An INT `what` fits in three lines. A `create` gives the area only, never a file or class name. A
  `modify` gives an exact path, and that path exists.
- Every batch file has its `## Human acceptance` section. Every REQ the batch closes appears in a
  scenario (convention `human-acceptance.md`).
- New components are named in `## What this batch builds`.
- No INT is a test or the configuration of a test.
- Every technical debt item that the analysis closes is in the `closed_debt` of a batch, and every item
  there is open in `.wall-e/tech-debt.md`.
- No departure the human did not decide. A departure the planner proposes on its own is escalated.
- Pass → resume the planner with "coverage validated by the gatekeeper".

### G4 — Development (after `wall-e-developer`)

- The mechanical check of `/wall-e-dev` step 9. Also re-run the build yourself with the canonical quiet
  command in `.wall-e/.archi`: do not trust the report alone.
- `git status` and `git diff --stat` show only files the batch INTs explain, plus specs and indexes.
  A file outside them → send back: justify it or revert it.
- No test file was written or changed. No plan file was touched (`batches.md`, `requirements.md`,
  batch files).
- Divergences the developer reports between the plan and the code → judge them. A divergence that
  changes a REQ or a visible behaviour is a business point: escalate. Any other divergence: decide
  and log.

### G5 — Tests (after `wall-e-tester`)

- The tester changed no source code and no plan file. The diff holds test files and their artifacts
  only. Source changed, a temporary break included → send back to the tester to undo it.
- The diff adds no `.only`, `.skip`, `fixme` or disabled test. Check with
  `git diff -U0 | grep -nE '^\+.*\b(only|skip|fixme)\('`.
- Every REQ the batch closes has at least one test, new or existing. A REQ on the look alone has a
  human check instead.
- Read the test plan and compare it with the diff. Send back: a fact tested at two levels, a test on a
  detail of the look, a test whose fault is missing or vague, a removed test with no reason or whose
  function lost its cover, a new test never seen to fail without a good reason.
- **Look checks** → compare screenshots of the app with the mock, if there is one and the app can be
  run. A clear difference is a defect of the code. What you could not check goes in the final report.
- The report gives the commands and their results, with the breadth the batch needs. You never run a test
  yourself (convention `command-execution.md`). A result is missing or does not match the diff → ask
  `wall-e-tester` for a new run of those tests only. Do not repeat a full pass: the one exception is in
  "Closing".
- **Green** → certify, as `/wall-e-dev` step 13 does.
- **Red from defects in the code** → resume `wall-e-developer` with the list of defects, then run G4,
  then a new Test phase. No limit on rounds. If two rounds in a row return the same defects, do not
  forward them a third time unchanged. Read the failing test and the code around the defect, and
  find the cause:
  - the code is wrong → give the developer a precise diagnosis: file, line, contract violated;
  - the test does not mirror the contract → send it to the tester, citing the contract;
  - the requirement itself is wrong → business: escalate.
- **Regression inside the plan's perimeter** → it is a defect like the others: same loop.
- **Regression outside the plan's perimeter** → check it on `main`. Use `git worktree add` on a
  temporary path, have `wall-e-tester` run only that test there, then remove the worktree. It fails on
  `main` too → escalate, unless it matches an open item of the technical debt. It passes on `main` →
  the branch caused it: treat it as a defect.

## Steps

### 1. Startup

1. Get the date with `date +%Y-%m-%d`.
2. Find where to start from `$ARGUMENTS`:
   - **free text** → a new request: start at phase 2.
   - **path of an analysis** (`.wall-e/analysis/*.md`) → its plan is `.wall-e/plans/plan-<file name>/`.
     No plan → phase 3. Plan present → decide as for a plan folder.
   - **path of a plan folder** → `requirements.md` or `batches.md` still `draft` → phase 3, and tell
     the planner it resumes an interrupted iteration on the files that exist. `batches.md`
     `validated` → phase 4.
   - **empty** → look for open work: plans with a batch not `certified`, then analyses without a
     plan. A batch `reopened` → its work is resumed with `/wall-e-fix`. Exactly one → resume it. More
     than one → escalate the choice. None → ask the user for the request.
3. Switch to the branch of the cycle (convention `branching.md`), except for a new request: phase 2
   opens it.
4. **Update the workflow** → run `bash .claude/wall-e/update.sh`, once, before any subagent starts. It
   compares the workflow files of this project with the latest version on GitHub. Act on the first line
   of its output:
   - `current` → go on.
   - `updated` → the files listed are the new ones. Read this file again, and go on from step 5 with
     the new rules. Wait ten seconds before the first subagent, so that Claude Code loads the new
     agents. **Commit** the files listed and `.claude/wall-e/version`, alone, as `wall-e: update the workflow`:
     at once when you resume a cycle, or as the first commit of the branch that phase 2 opens. Until
     then they are not "uncommitted changes" that stop the opening of the branch.
   - `local-changes` → the files listed were edited in this project, and nothing was updated. Escalate:
     keep them and update the rest (`--keep`), or replace them with the version of GitHub
     (`--overwrite`). Then run the script again with the option chosen.
   - `uncommitted` → `--overwrite` would lose edits that are in no commit. Nothing was updated. Escalate.
   - `skipped` → the update was not possible. It never stops the work: go on with the present version,
     and give the reason in the final report.
5. **Prepare the project** → `.wall-e/.archi` exists: go on. Missing, but there is a folder `.sdd/` → the
   project was not migrated from the old name of the workflow: stop, and tell the human to run
   `/wall-e-install`. Missing, and no `.sdd/` → follow `.claude/commands/wall-e-init.md`
   with its steps 1 to 5, with the overrides, then go on by yourself to the phase found at step 2:
   - pass the subagent the parts of the request that concern the stack, if any. The rest of the request is
     not its work;
   - project empty and stack not given → escalate it before you launch the subagent;
   - gate **G0** comes before the commit.

### 2. Analysis

Follow `.claude/commands/wall-e-analyse.md` with its steps 1 to 6, with the overrides. Gate **G1**
comes before the branch is opened and before the commit.

### 3. Plan

Follow `.claude/commands/wall-e-plan.md` with its steps 1 to 6. Gates **G2** and **G3** replace the two
human validations.

### 4. Development and tests

Follow `.claude/commands/wall-e-dev.md` from startup to step 16. Gate **G4** after every development
run, gate **G5** after every test run. One change to its entry gates: a batch `in progress` with a
clean working tree and no `implement batch` commit for it is work that was lost. Set it back to
`todo` and log it. With uncommitted changes the working tree is not clean: escalate.

Do not stop between batches to report. Keep a short running note for the final report.

### 5. Closing

1. Not every batch is `certified` → the plan is stuck. No merge. Report what is missing, then stop.
2. Did any commit change source code after the tester's full-suite run of the last batch? This
   happens, for example, with a fix after the last full pass. Then have `wall-e-tester` run the complete
   e2e suite and the whole unit suite again. Red → back to G5.
3. **Update the technical debt register** as `/wall-e-dev` step 17 does, and commit it on the branch.
4. **Merge into `main`**, without asking: the human chose automatic reintegration for this command
   (convention `branching.md`). Switch to `main`, merge with `git merge --no-ff <branch> -m "Merge
   <branch> into main"`, run the build on `main`. Do not push and do not delete the branch. A
   conflict → abort the merge (`git merge --abort`), stay on the branch and escalate.

### 6. Final report

Report to the user, schematically:

- The request, the analysis path, the plan folder, the branch, the merge outcome.
- The preparation of the project, if this cycle did it: the stack found or created, and the assumptions.
- The update of the workflow: the new version, or why it was skipped. Omit the line if it was current.
- The batches certified, with the main components touched.
- **What behaves differently from before** → every row of `## Changes to today's behavior`, in the words of
  the user: today, after, and where the human asked for it. "None" if there are none.
- Your decisions → count by phase, with the path of the gate log. Then list the decisions that most
  deserve a human review: the ones that chose between options, not the ones read from a source.
- The questions escalated, and the human's answers.
- The departures from the spec, if any: the analysis must be corrected.
- The knowledge base entries created or updated, with their paths. Omit the line if there are none.
- The technical debt items opened and closed, by id. Omit the line if there are none.
- The acceptance checklist of every batch, as `/wall-e-dev` step 15 gives it: an optional manual check.
  Mark which look checks you did with screenshots and which are left to the human.

## Delegating to Gemini (on request)

If the user asks to delegate one or more phases to Gemini / Google Antigravity, delegate them as the
manual commands say (convention `gemini-antigravity-delegation.md`). The gates stay yours.
