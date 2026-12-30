# Project instructions

## Releases

Follow these steps each time the human asks for a release, e.g. "release v0.5.0". Do them in this order.

1. **Set the version.** Run `npm version <x.y.z> --no-git-tag-version`. It updates `package.json` and `package-lock.json`. Commit and push the change. Keep the old version only if the human asks for it explicitly.
2. **Write the changelog.** Summarize what changed since the previous release tag (`git log <previous-tag>..HEAD`). Rules:
   - Write it for the users of the application: what they can now do or what behaves differently. Leave out internal work that users do not see, such as refactors, tests and workflow files.
   - Write it in English.
   - Group the changes under these headings, in this order: `## New features`, `## Changes`, `## Fixes`. Leave out a heading with no entries.
   - One short bullet per change.
   - Use only this markup: headings, bullet lists, bold, italic, inline code and links. No images and no raw HTML. The newer version notice of the app renders only this subset.
3. **Publish.** Create the tag `v<x.y.z>` and the GitHub Release on the commit of step 1. The changelog is the release description, e.g. `gh release create v<x.y.z> --target <commit> --title v<x.y.z> --notes-file <changelog-file>`.

<!-- wall-e:start - written by /wall-e-install, do not edit by hand -->
## Development workflow

**Every development in this project goes through the WALL-E workflow: with `/wall-e`, or with `/wall-e-look`
when it changes only the look.**

- Development → any change to what the application does or to its code: a new feature, a change, a bug
  fix, a refactor. Its size does not matter.
- When the human asks for one → invoke the `wall-e` skill at once, with their request as the argument, in
  their own words. Do not edit the code first, and do not ask whether to use the workflow.
- **Only the look** → the request changes nothing but how things are drawn: a colour, a font, a margin, a
  size, a border, a shadow, the drawing of an icon. A defect of the look alone and a small adjustment of the
  spacing or the alignment count too. Invoke `wall-e-look` instead of `wall-e`, in the same way.
  - Adding, removing or hiding something on the screen, moving it to another place, changing a text, a new
    theme or a new animation is **not** only the look, even if the human calls it a graphic change →
    `wall-e`. E.g. "I don't want to see the contacts section".
  - In doubt, or a request with both kinds of change → `wall-e`.
- `/wall-e` updates the workflow by itself before it starts.
- Not a development → questions, explanations, reviews, git operations, releases, and files that are not
  part of the application. Do these directly.
- The only exception → the human says explicitly, for that request, to work without the workflow or to use
  another of its commands (`/wall-e-spec`, `/wall-e-analyse`, `/wall-e-plan`, `/wall-e-dev`).
- **Spec mode** → after `/wall-e-spec`, the next messages of the human refine the specification, with no need
  to repeat the command. Do not start `/wall-e` or `/wall-e-look` for them, until the human asks to develop
  the specification.
- This rule is for the main session, when a request arrives. The subagents of the workflow (`wall-e-*`), and
  the session that is already running one of its commands, go on with their own step.
<!-- wall-e:end -->
