---
id: tests-run-by-tester
kind: guideline
scope: test, orchestration
date: 2026-12-02
source: /wall-e, test phase of batch alignment (golden_gate_dots fix)
---

# Test runs go through the wall-e-tester subagent

**Rule** → The orchestrator does not run test suites itself. Every test run of a cycle, the Linux container check included, is done by the `wall-e-tester` subagent.

**Why** → The human: "attenzione!! i test li deve lanciare sdd-test mediante subagent!"

**How to apply** →
- orchestration: to confirm a result or to check Linux, resume or launch `wall-e-tester` with the commands to run, and read its report. Do not start Vitest, Playwright or the Linux container yourself.
- gatekeeper (G5): the check of the diff (`git diff`, the skip grep) and the build stay with the orchestrator. Test re-runs go to the tester.
- the Linux container stays a tool outside the repository (`macos-keeps-linux-tests`). The tester runs it.
