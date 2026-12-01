---
id: macos-keeps-linux-tests
kind: guideline
scope: planning, development, test
date: 2026-12-01
source: /sdd-auto, test phase of batch sessions-on-mac (macos_support)
---

# Tests changed for macOS keep working on Linux

**Rule** → A test adapted for macOS keeps passing on Linux: no Linux test is removed, weakened or turned off on Linux.

**Why** → The human: "attenzione che i test funzionano già su linux!! non me li spaccare!"

**How to apply** →
- planning: a test change for macOS states what the test still checks on Linux.
- development: a source change for macOS leaves the Linux path, and the tests that cover it, as they are.
- test: change a test only where macOS differs, behind a platform check or with a value that holds on both; every assertion that runs on Linux today still runs there with the same meaning.
- test, orchestration: a Linux container used from the Mac to check the Linux run is a tool outside the repository. No script, test config or CI step of the project starts it: on Linux the suite runs once, on the host. The human: "su linux devono girare una sola volta :) prima che poi girano sull'host e in container".
