---
id: unit-tests-node-version
kind: guideline
scope: test, orchestration
date: 2026-12-30
source: chat after /wall-e, request keep_session_place
---

# Unit tests run with the right Node from the first run

**Rule** → Before the first unit test run, check `node -v`. If it does not satisfy the Node version that jsdom requires, put a suitable one first in `PATH`, for that command only. On the Mac of the human it is 22.23.5. Never change the default version of nvm.

**Why** → The human: "non vorrei che anche la prossima volta si usasse un node errato e che quindi il primo giro di test risultasse rosso!!!". On 2026-12-30 the first run used the default Node of the Mac, 22.13.1, and 92 test files did not start: jsdom 31 requires `^22.22.2 || ^24.15.0 || >=26.0.0`. The default stays 22.13.1 because the `claude` command is installed only there: without it, the Vexel sessions end at once.

**How to apply** →
- test, on the Mac: `PATH="$HOME/.nvm/versions/node/v22.23.5/bin:$PATH" env -u NODE_ENV npx vitest run --reporter=dot [<path>]`. Use it for every unit run, single files and mutation checks included.
- test, elsewhere or after an update of jsdom: read the required version with `node -p "require('./node_modules/jsdom/package.json').engines.node"`, and choose an installed Node that satisfies it. None installed → tell the orchestrator before any run.
- test: never `nvm use` outside the command, never `nvm alias default`.
- orchestration: put this rule in the request to `wall-e-tester`, with the command.
