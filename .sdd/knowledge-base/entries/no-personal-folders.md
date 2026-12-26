---
id: no-personal-folders
kind: guideline
scope: any
date: 2026-12-26
source: /sdd-auto, plan unified_ui: macOS asked the human for access to personal folders, photos included
---

# Never search in the personal folders of the human

**Rule** → No command reads or walks through folders outside the work: no search from `/`, from the home folder or from `/Users`.

**Why** → The human: "ti ho negato una serie di permessi che mi hai chiesto su cartelle troppo personali tipo foto". An agent had run `find /` to locate a file of a library, and macOS asked for access to every protected folder on the way.

**How to apply** →
- any: search only in the repository, in the temporary folder of the session and in exact paths that the work needs, e.g. the Node version in use. Never `find`, `grep -r`, `ls -R`, `du` or `mdfind` from `/`, `~` or `/Users`.
- any: a library that is not in `node_modules` is not looked for on the disk: do without it or ask.
- any: a permission that the human denied is never asked for again in another way.
