---
slug: model_windows_prices
date: 2026-12-22
spec: .wall-e/analysis/model_windows_prices.md
status: validated
---

# Requirements — Context window and prices of the current models

Words used below:

- "Window" → the size of the context window that the app uses to compute the context percentage of a session.
- "Unknown Claude model" → a model id of the Claude family that is not in the app's known list.
- "Used tokens", "response", "estimated cost" and "incomplete" mark → as in `plan-session_usage`.

## Feature: Context window

| ID | Requirement |
|----|-------------|
| REQ-1 | The window is 1,000,000 tokens for Opus 5.6, 5.5, 5, 4.8 and 4.7, Sonnet 5.6, 5.5 and 5, Haiku 5.5, and Fable and Mythos 5, 5.1 and 5.2. |
| REQ-2 | The window is 1,000,000 tokens for an unknown Claude model. |
| REQ-3 | The window of Opus 4.6 and Sonnet 4.6 is 1,000,000 tokens with the `[1m]` marker and 200,000 without it. |
| REQ-4 | The window is 200,000 tokens for Opus 4.5 and older, Sonnet 4.5 and older, and Haiku 4.5. |
| REQ-5 | The window is 200,000 tokens for a response with no model id or with a non-Claude id. |
| REQ-6 | When the used tokens are above 200,000, the window is 1,000,000 for every model. |
| REQ-7 | The percentage and its 70% and 90% highlights follow the window of REQ-1 to REQ-6: 150,000 used tokens on Opus 5.6 show 15% with no highlight. |

## Feature: Estimated cost

| ID | Requirement |
|----|-------------|
| REQ-8 | The app prices the responses of Opus 5.6, Sonnet 5.6, Fable 5.2 and Mythos 5.2 with the list prices of the table below, at any prompt length. |
| REQ-9 | The estimated cost has no "incomplete" mark when every response of the session has a known price. |
| REQ-10 | A response of a model with no known price adds no guessed amount to the estimated cost, and the cost keeps the "incomplete" mark. |
| REQ-11 | The prices of the models that the app already knows do not change. |

List prices of REQ-8, in USD per million tokens:

| Model | Id | Input | Cache write 5m | Cache write 1h | Cache read | Output |
|---|---|---|---|---|---|---|
| Opus 5.6 | `claude-opus-5-6` | 4 | 5 | 8 | 0.20 | 20 |
| Sonnet 5.6 | `claude-sonnet-5-6` | 2 | 2.50 | 4 | 0.10 | 10 |
| Fable 5.2 | `claude-fable-5-2` | 8 | 10 | 16 | 0.20 | 40 |
| Mythos 5.2 | `claude-mythos-5-2` | 8 | 10 | 16 | 0.20 | 40 |

## Assumptions

- **`[1m]` marker (REQ-4, REQ-5).** The marker keeps its meaning from `plan-session_usage`: any model id that carries it has a 1,000,000 window. The 200,000 of REQ-4 and REQ-5 is for ids without the marker.
- **Older models (REQ-4).** "Older" includes the Claude 4.1, 4 and 3 families, Haiku 3.5 and 3 included. They are known models, so REQ-2 does not apply to them.
- **Unknown Claude model (REQ-2, REQ-10).** It gets a window but no price, so its session shows a percentage and an "incomplete" cost.

## Constraints on the whole plan

These are not REQs. They apply to every REQ above.

- `plan-session_usage/REQ-4` and its assumption "Window size" are replaced by REQ-1 to REQ-5. Every other requirement of that plan stays true.
- The figures concerned are those of hosted and external sessions. Where and how they show does not change.
- Out of scope: new figures; sessions held at 200,000 tokens by `CLAUDE_CODE_DISABLE_1M_CONTEXT`; the point near 400,000 tokens where Claude Code compacts by default; fast mode prices.
