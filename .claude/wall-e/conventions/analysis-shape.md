# Convention — Shape and size of an analysis

An analysis is **proportionate to the request**. A narrow request gets a short file, a complex one a
deep file. Hard rule, not an aspiration: it outranks the section list in "File structure".

Two authors write analyses: the `wall-e-analyst`, and the main session in `/wall-e-spec`. Below, "the
analyst" means whoever writes the file.

Two acts serve it, in this order: choosing the sections, then checking the length. The first is a
judgement and belongs to the analyst; the second only measures whether the judgement held.

## File name

Write the file in `.wall-e/analysis/` (create the folder if missing). The file name depends on the
case:

- **NEW** → a new name: a slug derived from the requirement, in snake_case, 2-4 words (e.g.
  `base64_enc.md`).
- **FIX** → edit the file of the related analysis (do not recompute the slug), with a minimal diff.
- **EVOLUTION** → a new file, named by the same rule as NEW, from its own request (e.g.
  `stream_large_files.md`); do not touch the old analysis. The name never contains the name of the old
  analysis: the link between the two is the `reference` field.

The name of a new file is **unique**: no analysis, plan folder or branch has that slug already. Taken →
choose a more specific one, still 2-4 words.

Existing files with a long, chained name stay as they are, and are not a model for new names.

## File structure (schematic, fit for an AI)

Frontmatter — replace the `<...>` with the real values: no `<...>` may remain in the written file:

```
---
request_slug: <slug>
date: <ISO-8601>
type: new | fix | evolution
size: narrow | ordinary | broad
reference: <path of the previous analysis | none>
---
```

Body — **an inventory to choose from, not a checklist to fill**. Below is every section that may
appear and the order it takes when it does; which of them a file carries is decided before writing.

- **Request** → the user's raw text, preserved.
- **Reference** → for fix/evolution only: a link to the previous analysis with a summary of the
  starting point, then a "Changes:" entry with the differences.
- **Summary** → 1-2 lines: what is to be achieved.
- **Today's behavior** → `/wall-e-spec` only, because the analyst does not read the project: what the
  application does now in the area of the request.
- **Business goal** → the why behind the request and the expected value.
- **Requirements** → a list; distinguish functional from non-functional.
- **Assumptions** → what you take for granted, with a rationale.
- **Constraints** → technical, regulatory, domain.
- **Market trends** → the sources found, only if the request concerns a real market.
- **Risks** → what can go wrong.
- **Scope** → what falls inside the request and what stays out, with the ids of the technical debt
  items (`TD-n`) that the request closes, if any.

## Content

**Requirements → one requirement, one sentence**, in the imperative: what must be true. Give the
*why* only where it changes what gets built, never as a justifying paragraph beside every line.
Alternatives you weighed and rejected do not go in the file at all.

The final file contains no questions and no placeholders: every undecided point becomes an
assumption with a justified default — one line, not a paragraph.

## Sections — the analyst chooses them, request by request

**No section is owed a paragraph.** The list in "File structure" is an **inventory to choose
from, not a checklist to fill**: which sections a given analysis carries is decided on the request
in front of it, and nobody else decides it.

- Write a section when it tells the later phases something they could not deduce.
- Leave it out **entirely** when it does not → no heading, no placeholder, no "not applicable".
- **Never padded** → a section with nothing to say is dropped, not filled with restatement,
  generalities, or a rationale for its own emptiness.
- Dropping sections is the normal outcome on most requests, not a licence granted to bug reports.

The floor is four → **Request, Summary, Requirements, Scope**. Below that the later phases have
nothing to work from: the raw request, what is to be achieved, what must be true, and where it
stops. Everything else is chosen, never owed.

Which ones usually fall away is an observation, not an instruction: on a narrow request Business
goal, Market trends and Risks are most often the ones with nothing to add. Judge them anyway — a
one-screen change with a real risk keeps its Risks section.

## Size — the check on that judgement

The class is chosen **before writing**, from the request itself, and declared in the file's
frontmatter as `size:`.

| Class | The request is | Whole file |
|-------|----------------|------------|
| `narrow` | one screen, one behaviour, a rewording, a bugfix | under 80 lines |
| `ordinary` | one feature | under 200 lines |
| `broad` | a new product, a whole area | no ceiling, but earn every section |

- The budget verifies the section choice, it does not replace it: a file that fits by compressing
  ten sections nobody needed has failed the rule above while passing this one.
- Over budget → cut. Reconsider which sections earned their place first, then compress what stays.

## What is not a model

- **The analyses already in `.wall-e/analysis/` are not a length reference.** They may predate this
  convention, and in an established project most of them do.
- Classify against the **request**, never against what the folder happens to contain: a neighbouring
  file of 400 lines is not permission to write 400, and its ten sections are not permission to write
  ten.
- The previous analysis of a fix/evolution is read for its **content**, not for its shape or size.

## Who checks

- The analyst chooses the sections, classifies, writes, and cuts before returning.
- The **orchestrator verifies** that the name of a new file is free, because the analyst sees only the
  analyses: no folder `.wall-e/plans/plan-<slug>/`, and no output from `git branch -a --list '*/<slug>'`.
  Taken → the orchestrator renames the file and its `request_slug`.
- The **orchestrator verifies** before committing: `wc -l` against the class in the frontmatter.
- Over budget → the orchestrator sends the file back **once**, naming the class, the budget and the
  actual count. What comes back is committed as it is: the budget is a corrective, not a gate.
- In `/wall-e-spec` the author and the orchestrator are the same session: it measures and cuts by itself,
  and checks the name before the first writing.
