---
request_slug: model_windows_prices
date: 2026-12-22
type: fix
size: narrow
reference: .wall-e/analysis/session_usage.md
---

# Analysis — Context window and prices of the current models

## Request

> con i nuovi modelli claude v5.6 non mi sembra funzioni più la parte che mostra quanto contesto è utilizzato ne il display dei costi della conversazione!!

## Reference

[session_usage.md](session_usage.md) → context occupancy, tokens and estimated cost of each session. It asks for the window size of the session's own model (line 39) and the list prices of each response's own model (line 52).

What is wrong today, as checked by the orchestrator on this machine:
- The transcripts have not changed: 5.6 responses carry the same `usage` fields as 5.5 responses.
- The app takes the window of the 5.6 models as 200,000 tokens instead of 1,000,000. The percentage is five times too high up to 200,000 used tokens, and right above that.
- The app has no price for the 5.6 models, so the cost is missing or marked "incomplete".
- Fable 5.2 and Mythos 5.2 have both faults.
- Haiku 5.5, Fable and Mythos 5 and 5.1, Sonnet 5, Opus 5, 4.8 and 4.7 have only the window fault.

Changes:
- The assumption of line 75, "200,000 tokens by default, 1,000,000 for extended-context models", is out of date. The current models have a 1,000,000 window by default.
- Every other requirement of the reference stays true.

## Summary

Sessions on the 5.6 models and on the other current models show the right context percentage and the right estimated cost. A Claude model that the app does not know yet gets a 1,000,000 window.

## Requirements

Context window
- The window must be 1,000,000 tokens for Opus 5.6, 5.5, 5, 4.8 and 4.7, Sonnet 5.6, 5.5 and 5, Haiku 5.5, and Fable and Mythos 5, 5.1 and 5.2.
- The window must be 1,000,000 tokens for a Claude model that the app does not know.
- The window of Opus 4.6 and Sonnet 4.6 must be 1,000,000 tokens with the `[1m]` marker and 200,000 without it.
- The window must stay 200,000 tokens for Opus 4.5 and older, Sonnet 4.5 and older, and Haiku 4.5.
- An occupancy above 200,000 tokens must still mean a 1,000,000 window, for every model.
- The percentage and its 70% and 90% highlights must follow the corrected window. For example, 150,000 used tokens on Opus 5.6 must show 15% with no highlight.

Cost
- The app must price these models with the list prices below, in USD per million tokens, with no tier by prompt length:

| Model | Id | Input | Cache write 5m | Cache write 1h | Cache read | Output |
|---|---|---|---|---|---|---|
| Opus 5.6 | `claude-opus-5-6` | 4 | 5 | 8 | 0.20 | 20 |
| Sonnet 5.6 | `claude-sonnet-5-6` | 2 | 2.50 | 4 | 0.10 | 10 |
| Fable 5.2 | `claude-fable-5-2` | 8 | 10 | 16 | 0.20 | 40 |
| Mythos 5.2 | `claude-mythos-5-2` | 8 | 10 | 16 | 0.20 | 40 |

- The cost must not carry the "incomplete" mark when every response of the session has a known price.
- A model with no known price must keep the "incomplete" mark, and the app must not guess a price.
- The prices of the models that the app already knows must not change.

## Assumptions

- The human chose on 2026-12-22 to cover all the current models and the future ones, not only 5.6.
- "A Claude model that the app does not know" is a model id of the Claude family that is not in the known list. A response with no model id, or with a non-Claude id, keeps today's 200,000.
- An unknown Claude model gets 1,000,000 because Claude Code does the same today ([model configuration](https://code.claude.com/docs/en/model-config)).
- Windows and prices come from the official docs, read on 2026-12-22 ([models](https://platform.claude.com/docs/en/about-claude/models/overview), [pricing](https://platform.claude.com/docs/en/about-claude/pricing)).
- The transcript does not record `CLAUDE_CODE_DISABLE_1M_CONTEXT`. A session that uses it shows a percentage measured on 1,000,000.

## Scope

In scope: the window size and the list prices used for the figures of hosted and external sessions.

Out of scope:
- New figures, and any change to where or how the figures show.
- Sessions held at 200,000 tokens by `CLAUDE_CODE_DISABLE_1M_CONTEXT`.
- The point near 400,000 tokens where Claude Code compacts by default.
- Fast mode prices.
