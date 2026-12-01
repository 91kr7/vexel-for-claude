---
batch: usage-keychain
feature: Usage limits with the Keychain login
closed_req: REQ-13, REQ-14, REQ-15
depends: —
---

# Batch — Usage limits with the Keychain login

The REQs are in `../requirements.md`. Commands need Node 22.23.5: run `source ~/.nvm/nvm.sh && nvm use 22` first.

| ID | Type | Where | What | REQ | Depends |
|----|------|-------|------|-----|---------|
| INT-1 | modify | `src/server/claude-credentials-token.ts` | On macOS, when `<claudeDir>/.credentials.json` does not exist, read the token from the Claude Code item of the Keychain with the system tool `security`, in memory only. Linux keeps the file only. | REQ-13, REQ-14 | — |
| INT-2 | modify | `src/server/claude-credentials-token.ts` | A refused or missing Keychain item, a bad answer, or no answer within a time limit gives no token. The Keychain read is passed in, so a test never reads the real Keychain. | REQ-14, REQ-15 | INT-1 |

## Human acceptance

### Scenario: The usage limits show the plan of the Keychain login

- REQ → REQ-13, REQ-14
- Given → on the Mac, Claude Code is logged in, and the backend runs
- When → the user clicks "Plan Usage" in the top bar, and allows the access if macOS asks for it
- Then → the popover shows the plan limits with their reset times
- And → `~/.claude` holds no `.credentials.json` file

### Scenario: The user refuses the Keychain access

- REQ → REQ-15
- Given → on the Mac, Claude Code is logged in, and the backend runs
- When → the user clicks "Plan Usage" and clicks "Deny" in the Keychain question of macOS
- Then → the popover says that the limits are not available, and the session list keeps working
