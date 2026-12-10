import os from 'node:os';
import path from 'node:path';

/** Claude Code folder of the e2e server (CLAUDE_CONFIG_DIR): fixtures only, never the real `~/.claude`. */
export const E2E_CLAUDE_DIR = process.env.E2E_CLAUDE_DIR ?? path.join(os.tmpdir(), 'ai-client-e2e-claude');

/** Claude Code inside a WSL distribution for the e2e server on Windows: a sh fake that e2e/wsl-project-features.spec.ts writes. */
export const E2E_WSL_CLAUDE_CLI = '/tmp/ai-client-e2e-wsl-claude/fake-claude';
