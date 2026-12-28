---
id: build-after-tests
kind: guideline
scope: test
date: 2026-12-28
source: /wall-e-install, comparison of the old workflow with the new one
---

# The closing run includes the build

**Rule** → In the closing run of a plan, after writing the tests, the tester always runs the canonical build command.

**Why** → The test files must never break the build of the project. The rule was in the old copy of the workflow only; the human asked to keep it here.

**How to apply** →
- test: on the last batch of the plan, once the tests are written, run the build command given in `.archi`, besides the complete suites. Report its result.
