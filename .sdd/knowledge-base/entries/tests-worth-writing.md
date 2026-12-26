---
id: tests-worth-writing
kind: guideline
scope: planning, test
date: 2026-12-26
source: /sdd-auto, test phase of batch look-and-settings (unified_ui)
---

# Test what the app does, not how it is drawn

**Rule** → Tests cover functions, not details of the look. A superfluous test is removed, not rewritten.

**Why** → The human: "ma hanno senso questi test?", then: "a questo punto direi al tester di rimuovere i test superflui". Tests that pin a colour or a pixel find no real fault, and each change of the graphics makes them fail.

**How to apply** →
- **Write and keep** → what the user can do and what follows; data, states, errors and security; keyboard and focus; text contrast as a ratio; touch areas of 44px on the phone; no sideways scroll, nothing cut or covered; reduced motion; a saved choice that is still there after a reload.
- **Do not write, and remove** → exact colours, radii, shadows, fonts, margins, heights and widths; class names and style sheet text; the shape of an icon; exact duration of an effect; the same thing already proven by another test.
- **A mixed test** → remove the checks on the look, keep those on the function. A size stays only when it is a rule for the user, e.g. the range of the list width.
- **Before a removal** → check that no function loses its only test. In doubt, keep it.
- **Look** → the gatekeeper compares screenshots with the mock or the reference. No test does it.
- planning: a batch lists no test on details of the look.
- test: apply it to the test files that the batch touches, and report how many tests were removed and why. This also holds for Linux tests: `macos-keeps-linux-tests` protects the functions.
