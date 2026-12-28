---
module: sessions
component: contextWindowOf
type: backend function
---

# contextWindowOf

**Purpose** → the context window size of a model, in tokens.

## Contract

- `contextWindowOf(model, used) → number` → `model` is the model id of a response, `used` its used tokens.

```
used > 200,000                                      → 1,000,000
model contains "[1m]"                               → 1,000,000
model does not start with "claude-", "" included    → 200,000
model is a 200,000 model                            → 200,000
any other model that starts with "claude-"          → 1,000,000
```

200,000 models:

- `claude-opus-4-6`, `claude-opus-4-5`, `claude-opus-4-1`, `claude-opus-4`, `claude-opus-4-0`
- `claude-sonnet-4-6`, `claude-sonnet-4-5`, `claude-sonnet-4`, `claude-sonnet-4-0`
- `claude-haiku-4-5`
- every id that starts with `claude-3-`, `claude-2` or `claude-instant`

## Rules and invariants

- Pure: same input, same result.
- Letter case never matters.
- Except for the three prefixes, a 200,000 model matches on the whole id, with or without a date suffix `-YYYYMMDD` or `@YYYYMMDD`. `claude-opus-4-20250514` is a 200,000 model, `claude-opus-4-8` is not.
- A Claude model that the app does not know has a 1,000,000 window.

## Assumptions

- `claude-opus-4-0` and `claude-sonnet-4-0` are aliases of Opus 4 and Sonnet 4.

## Requirements served

- `plan-model_windows_prices/REQ-1`, `plan-model_windows_prices/REQ-2`, `plan-model_windows_prices/REQ-3`, `plan-model_windows_prices/REQ-4`, `plan-model_windows_prices/REQ-5`, `plan-model_windows_prices/REQ-6`, `plan-model_windows_prices/REQ-7`
- `plan-session_usage/REQ-5`
