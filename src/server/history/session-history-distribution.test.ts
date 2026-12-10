// SessionHistory of one distribution: plan-windows_native/REQ-71, REQ-73.
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { tempDir } from '../test-support.js';
import { SessionHistory } from './session-history.js';

const user = (cwd: string, content: string) => `${JSON.stringify({ type: 'user', cwd, message: { role: 'user', content } })}\n`;

async function claudeFolderWith(sessions: { project: string; id: string; cwd: string; text: string }[]): Promise<string> {
  const claudeDir = path.join(await tempDir('ai-client-history-distribution-'), '.claude');
  for (const session of sessions) {
    const folder = path.join(claudeDir, 'projects', session.project);
    await mkdir(folder, { recursive: true });
    await writeFile(path.join(folder, `${session.id}.jsonl`), user(session.cwd, session.text));
  }
  return claudeDir;
}

describe('SessionHistory.listDistribution', () => {
  it('lists the history of the Claude Code folder of the distribution, each entry with its environment and Linux folder', async () => {
    const ubuntuDir = await claudeFolderWith([
      { project: '-home-me-demo', id: 'u1', cwd: '/home/me/demo', text: 'Fix the bug' },
      { project: '-srv-api', id: 'u2', cwd: '/srv/api', text: 'Add a route' },
    ]);
    const localDir = await claudeFolderWith([{ project: 'x', id: 'local-1', cwd: '/x', text: 'local' }]);
    const claudeDir = vi.fn(async () => ubuntuDir);
    const history = new SessionHistory({ claudeDir: localDir, wsl: { runningClaudeFolders: async () => [], claudeDir } });
    const list = await history.listDistribution('Ubuntu');
    expect(claudeDir).toHaveBeenCalledWith('Ubuntu');
    expect(list.map((entry) => [entry.id, entry.folder, entry.firstUserMessage, entry.environment]).sort()).toEqual([
      ['u1', '/home/me/demo', 'Fix the bug', 'Ubuntu'],
      ['u2', '/srv/api', 'Add a route', 'Ubuntu'],
    ]);
  });

  it('gives [] with no WSL option, or with no claudeDir of a distribution', async () => {
    const localDir = await claudeFolderWith([]);
    expect(await new SessionHistory({ claudeDir: localDir }).listDistribution('Ubuntu')).toEqual([]);
    expect(await new SessionHistory({ claudeDir: localDir, wsl: { runningClaudeFolders: async () => [] } }).listDistribution('Ubuntu')).toEqual([]);
  });

  it('rejects when the Claude Code folder of the distribution cannot be found', async () => {
    const history = new SessionHistory({
      claudeDir: await claudeFolderWith([]),
      wsl: {
        runningClaudeFolders: async () => [],
        claudeDir: async () => {
          throw new Error('no home');
        },
      },
    });
    await expect(history.listDistribution('Ubuntu')).rejects.toThrow();
  });

  it('list() keeps the local folder only, with no environment on its entries', async () => {
    const ubuntuDir = await claudeFolderWith([{ project: 'u', id: 'u1', cwd: '/home/me/demo', text: 'x' }]);
    const localDir = await claudeFolderWith([{ project: 'l', id: 'local-1', cwd: '/x', text: 'y' }]);
    const runningClaudeFolders = vi.fn(async () => [{ distribution: 'Ubuntu', claudeDir: ubuntuDir, procDir: '/proc' }]);
    const list = await new SessionHistory({ claudeDir: localDir, wsl: { runningClaudeFolders, claudeDir: async () => ubuntuDir } }).list();
    expect(list.map((entry) => entry.id)).toEqual(['local-1']);
    expect(list[0]).not.toHaveProperty('environment');
  });
});

describe('SessionHistory.get of a session of a distribution', () => {
  it('gives the session found in a running distribution with that distribution as its environment', async () => {
    const ubuntuDir = await claudeFolderWith([{ project: '-home-me-demo', id: 'wsl-term-1', cwd: '/home/me/demo', text: 'Started in a WSL terminal' }]);
    const history = new SessionHistory({
      claudeDir: await claudeFolderWith([]),
      wsl: { runningClaudeFolders: async () => [{ distribution: 'Ubuntu', claudeDir: ubuntuDir, procDir: '/proc' }] },
    });
    expect(await history.get('wsl-term-1')).toMatchObject({ id: 'wsl-term-1', folder: '/home/me/demo', environment: 'Ubuntu' });
  });

  it('gives a session of the local folder with no environment', async () => {
    const localDir = await claudeFolderWith([{ project: 'l', id: 'local-1', cwd: '/x', text: 'y' }]);
    const history = new SessionHistory({ claudeDir: localDir, wsl: { runningClaudeFolders: async () => [] } });
    expect(await history.get('local-1')).not.toHaveProperty('environment');
  });
});
