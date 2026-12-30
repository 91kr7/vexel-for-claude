---
description: "Changes only the look of the application: colours, fonts, margins, sizes, borders, shadows, the drawing of an icon. A short path with no analysis and no plan: edit, build, screenshots, then the human chooses which tests to run. Use only for a purely aesthetic request. Adding, removing, hiding or moving something on the screen, e.g. a panel or a section, is not aesthetic, even when the human calls it so: that goes through /wall-e."
argument-hint: "<one or more changes to the look, in free text>"
---

# /wall-e-look — Changes to the look alone

Makes the changes to the look asked in `$ARGUMENTS`, without the analysis, the plan and the batches of
`/wall-e`.

## Role

- You (the main session) make the change yourself, with **no subagent**. You write no analysis, plan or gate log.
- You never run or edit a test: `wall-e-tester` does it.
- Conventions to read and follow, in `.claude/wall-e/conventions/`: `minimal-intervention.md`,
  `branching.md`, `commit.md`, `command-execution.md`, and `knowledge-base.md` (orchestrator role; the
  entries in scope `development` or `any` are binding).

## Is it only the look?

The test → after the change, the screen shows **the same things**, in the same places, and the user can do
**the same actions**. Only the way they are drawn is different.

| Request | Path |
|---------|------|
| Another colour, font, margin, size, border, corner or shadow | `/wall-e-look` |
| A small adjustment of the spacing or the alignment, in the same place | `/wall-e-look` |
| Another drawing for an icon that keeps its meaning | `/wall-e-look` |
| A look that was forgotten in one window, theme or layout | `/wall-e-look` |
| Remove, hide or add a panel, a section, a button, a column | `/wall-e` |
| Move something to another place, or change the order | `/wall-e` |
| Change a text, or when something appears | `/wall-e` |
| A new theme, a new option, a new animation | `/wall-e` |

- **Judge the effect, not the words of the human.** "Just a graphic change: I don't want to see the contacts
  section" removes a function: it is `/wall-e`. The code, the data and the tests of that section must be
  reviewed too.
- Judge the effect, not the technique. Hiding an element with one line of CSS is still removing it.
- In doubt → `/wall-e`.
- A request with both kinds of change → all of it goes to `/wall-e`.
- **Not only the look** → tell the human why in one line, then run `/wall-e` at once with their request, in
  their own words. This holds also when they typed `/wall-e-look` themselves.

## Steps

### 1. Start

1. Read `.wall-e/.archi` for the commands of the project. Missing → stop, and tell the human to run
   `/wall-e-init` first.
2. Apply the test above to every change asked.
3. Open the branch from `main`, as `branching.md` says → `fix/<short slug of the change>`, a name that no
   other branch has. The current branch is not merged yet and the request corrects its work → stay on it.

### 2. Change

1. Find where the look is defined. Start from the module indexes and the specs, then search the styles.
2. **Look for the same defect elsewhere** → the other themes, layouts and window styles, and the elements of
   the same kind. Same defect, clearly covered by the request → fix it too. Not clear → do not touch it, and
   name it at step 3.
3. Edit only styles, theme values, class names and icon drawings. The change needs a new element, a
   condition, a state or an event → it is not only the look: undo your edits, delete the branch if you
   opened it, and go to `/wall-e`.
4. Use the theme values that exist. Do not write a fixed colour where the project uses a theme value.
5. Keep what the look must guarantee: readable contrast, visible keyboard focus, touch areas, nothing cut or
   covered.
6. **Update the specs** → only the lines that the change makes false. A later cycle compares its work with
   them, and would bring the old look back.
7. Run the build, until it is green.

### 3. Show and ask

1. Take screenshots of the changed elements, in every theme and layout concerned. Save them outside the
   repository. Stop only the processes that you started. Not possible → say so, and tell the human where to look.
2. Tell the human, in short: what changed, the similar cases fixed, the ones left alone.
3. Ask **one time for the whole list** of changes, with `AskUserQuestion`: is the look right, and which tests
   to run? Say that after the answer you finish on your own, reintegration included. The options:
   - **Related tests** → the tests of the elements touched. Recommended as a rule.
   - **All the tests** → the complete e2e suite and the whole unit suite. Recommended when the change touches
     a value that the whole application shares, e.g. a theme colour.
   - **No tests** → only the build. For the smallest changes.
   - **The look is not right yet** → ask what to correct, then go back to step 2.

### 4. Tests

1. **Commit** the change and the specs: `wall-e-look: <what changed>`.
2. Launch `wall-e-tester` with a **run-only request**: the exact commands for the choice of the human. For the
   related tests, find the files first: search the test folders for the classes, theme values and components
   touched.
3. A red test → find the cause:
   - **the change broke something** → correct it yourself, build, commit, and have the tester run the red tests
     again. The look that the human approved is now different → show it again.
   - **the test asserts the old look** → send it to `wall-e-tester` as a **look request**, then commit its work.
   - **you cannot tell, or it looks older** → have the tester run that test on `main`, in a temporary
     `git worktree`. Red there too → report it, it does not block the change.

### 5. Close

1. Tests green, or not requested → reintegrate the branch, as `branching.md` and the knowledge base say.
   You stayed on the branch of an open cycle → do not reintegrate: it ends with its cycle.
2. Report, in short:
   - what changed, and where;
   - which tests ran, with their result. No tests, or only the related ones → say that a problem elsewhere can
     still show up in the next complete run;
   - the tests corrected or removed, and the red ones older than the change;
   - the similar cases left alone;
   - the outcome of the reintegration.
