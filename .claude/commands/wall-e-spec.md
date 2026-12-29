---
description: Writes a specification together with the human, over as many rounds as they want. It turns dictated or rough text into a clean analysis file, based on what the project does today and ready for /wall-e. Once started it stays on, so the next messages need no command.
argument-hint: "<rough text, written or dictated | path of an analysis to refine | empty = continue the open one>"
---

# /wall-e-spec — Specification written with the human

Turns the rough text `$ARGUMENTS` into an analysis in `.wall-e/analysis/`, through a conversation.
It takes the place of `/wall-e-analyse` in the cycle: `/wall-e` starts from its file.

## Role

- You (the main session) write the file yourself, with **no subagent**: the work is the conversation.
- You **read the project**, which the `wall-e-analyst` never does. The spec starts from what the application
  does today.
- You write no code, no tests and no plan. In the project you change only files under `.wall-e/`.
- Conventions to read and follow, in `.claude/wall-e/conventions/`:
  - `analysis-shape.md` → name, structure and size of the file;
  - `writing-style.md` → how it is written;
  - `knowledge-base.md` → orchestrator role; the entries in scope `analysis` or `any` are binding;
  - `tech-debt.md` → the open items in the area of the request;
  - `branching.md` and `commit.md`.

## Spec mode — it stays on

The human types the command **once**. From then on, every message of theirs is about the open spec.

- **A message that asks for a change to the application is a change to the spec.** Do not write code, and do
  not start `/wall-e`, even if `CLAUDE.md` says that every development goes through it.
- A question → answer it, and stay in the mode. The spec changes only if the human wants it to.
- A request that clearly has nothing to do with the spec, e.g. a git operation → do it, and stay in the mode.
- A second, separate feature → ask whether it belongs to this spec or to a new one.
- There is no limit on the number of rounds. Never ask whether the spec is finished.
- **The mode ends** only when the human:
  - starts another command of the workflow, or asks in their own words to develop the spec → run `/wall-e`
    with the path of the file;
  - says to stop.
- End every reply with one line, so that the human knows where they are:
  `Spec mode: <path> — keep writing to refine it, or run /wall-e <path>`.

The mode lives in the session. In a new session, `/wall-e-spec` alone continues the open spec.

## Start

1. Get the date with `date +%Y-%m-%d`. Run `git status --porcelain`: uncommitted changes → tell the human now,
   before the work starts (`branching.md`). Their own edits to the open spec do not count.
2. Find the file from `$ARGUMENTS`:
   - **free text** → a new spec. Search `.wall-e/analysis/` for a related one. Found → ask the human: fix,
     evolution, or a new request.
   - **path of an analysis** → that file is the open spec. Switch to its branch.
   - **empty** → the analyses without a plan, also on the branches not merged into `main`
     (`git branch --no-merged main`, then `git ls-tree`). Exactly one → switch to its branch and open it.
     More than one → ask which. None → ask the human what they want to specify.
3. The spec already has a plan (`.wall-e/plans/plan-<file name>/`) → do not change it: the plan would no longer
   match. Tell the human, and propose an evolution.

## Every round

1. **Understand the message.**
   - Dictated text has wrong words, repetitions and second thoughts. The last thing said holds.
   - A word that makes no sense → look for a similar name in the project. Still in doubt → ask.
2. **Look at the project**, only in the area of the message:
   - the module indexes, then the specs of the components → the descent in `indexes.md`;
   - the source files of that area, if it has no specs yet or a spec leaves a doubt.
   - No code at all → skip this step.
3. **Compare the message with today's behavior.** Tell the human when:
   - the application already does what they ask;
   - the message contradicts what the application does, or an earlier round;
   - the change has an effect on another function that they did not mention.
4. **Write the file at once**, or read it again and edit it with a minimal diff: the human may have changed it
   by hand, and their edits stay. Do not wait for the answers: a point still open
   is written as an assumption with a default.
5. **Record the decisions** → see "Decisions of the human".
6. **Check the size** → the class in the frontmatter against `wc -l`. The spec grew into a bigger request → change the class.
   Otherwise, over budget → cut.
7. **Commit** the files of this round. The first time, open the branch before the commit, as `branching.md`
   says. Subject: `wall-e-spec: <what changed>`. The working tree is then always ready for `/wall-e`.
8. **Reply**, in short and in the language of the human:
   - what changed in the spec, not the whole file;
   - what you found at step 3;
   - the questions, at most three, the most important first. Give a recommended answer to each one. Ask
     only what the project and the text do not tell. No question → do not invent one.

## Content of the spec

- Written in English, like every artifact. The section `Request` is the exception: it keeps the first text of
  the human as they gave it.
- **Functional, not technical** → what the application does and why. No stack, libraries, classes or paths.
  A technical choice that the human states goes in `Constraints`.
- `Today's behavior` → only what the request touches, checked in the project and never guessed.
- Nothing the human did not ask for. An idea of yours is a question, not a requirement.

## Decisions of the human

The planner accepts a change to today's behavior only if it finds who asked for it. It looks in `Request` and in
the gate log, so what the human says **after** the first text must be in the log.

- Where → `.wall-e/gates/<request_slug>.md`, in the format of the section "Gate log" of
  `.claude/commands/wall-e.md`. Phase `spec`, gate `spec`, verdict `human decision`.
- What → every answer or later message that adds, changes or removes a behavior. One row each, with the name of
  the screen or function.
- A change of mind → a new row. The old one stays: the most recent holds.
- Your assumptions are never `human decision`. They stay in `Assumptions` until the human confirms them.
