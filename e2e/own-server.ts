// A Vexel server of its own for one test: its home, data and Claude Code folders are demo folders, and its CLI is the fake one.
import { spawn } from 'node:child_process';
import { mkdir, mkdtemp, realpath, rm, utimes, writeFile } from 'node:fs/promises';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect } from '@playwright/test';

const repoRoot = fileURLToPath(new URL('..', import.meta.url));
const fakeClaude = fileURLToPath(new URL('../test-support/fake-claude.mjs', import.meta.url));

export interface OwnServer {
  url: string;
  /** The home folder of the server: the New session window opens on it. */
  home: string;
  /** Writes a past session of `home/<project>`, `hours` old, and creates the folder. */
  pastSession: (project: string, id: string, label: string, hours: number) => Promise<string>;
  stop: () => Promise<void>;
}

async function freePort(): Promise<number> {
  const probe = net.createServer();
  await new Promise<void>((resolve) => probe.listen(0, '127.0.0.1', resolve));
  const { port } = probe.address() as net.AddressInfo;
  await new Promise((resolve) => probe.close(resolve));
  return port;
}

export async function startOwnServer(name: string): Promise<OwnServer> {
  // The real path: the CLI reports its folder as macOS resolves it (/var -> /private/var).
  const root = await realpath(await mkdtemp(path.join(os.tmpdir(), `ai-client-e2e-${name}-`)));
  const home = path.join(root, 'home');
  const claudeDir = path.join(root, 'claude');
  await mkdir(home);
  await mkdir(path.join(claudeDir, 'projects'), { recursive: true });
  const port = await freePort();
  const url = `http://127.0.0.1:${port}`;
  const child = spawn(process.execPath, ['--import', 'tsx', 'src/server/main.ts'], {
    cwd: repoRoot,
    env: {
      ...process.env,
      HOME: home,
      NODE_ENV: 'production',
      PORT: String(port),
      AI_CLIENT_REMOTE_HOST: '127.0.0.1',
      AI_CLIENT_DATA_DIR: path.join(root, 'data'),
      CLAUDE_CONFIG_DIR: claudeDir,
      AI_CLIENT_CLAUDE_CLI: fakeClaude,
    },
    stdio: 'ignore',
  });
  await expect.poll(() => fetch(`${url}/api/health`).then((answer) => answer.status, () => 0), { timeout: 60_000 }).toBe(200);

  return {
    url,
    home,
    async pastSession(project, id, label, hours) {
      const folder = path.join(home, project);
      await mkdir(folder, { recursive: true });
      const dir = path.join(claudeDir, 'projects', folder.replace(/[^A-Za-z0-9]/g, '-'));
      await mkdir(dir, { recursive: true });
      const common = { cwd: folder, sessionId: id, isSidechain: false };
      const lines = [
        { ...common, type: 'user', message: { role: 'user', content: label } },
        { ...common, type: 'assistant', message: { role: 'assistant', content: [{ type: 'text', text: 'Done.' }] } },
      ];
      const file = path.join(dir, `${id}.jsonl`);
      await writeFile(file, lines.map((line) => `${JSON.stringify(line)}\n`).join(''));
      const modified = new Date(Date.now() - hours * 3_600_000);
      await utimes(file, modified, modified);
      return folder;
    },
    async stop() {
      if (child.exitCode === null && child.signalCode === null) {
        const exited = new Promise((resolve) => child.once('exit', resolve));
        child.kill('SIGTERM');
        const timer = setTimeout(() => child.kill('SIGKILL'), 10_000);
        await exited;
        clearTimeout(timer);
      }
      await rm(root, { recursive: true, force: true });
    },
  };
}
