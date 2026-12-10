// REQ tests of plan-windows_native, batch sessions-on-windows, against the real server process on Windows.
import { type ChildProcess, spawn } from 'node:child_process';
import http from 'node:http';
import { existsSync } from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { windowsFolderForm } from './folders/windows-folder-form.js';
import { FAKE_CLI, type WsClient, connectWs, delay, renderLines, tempDir, waitFor } from './test-support.js';

const repoRoot = fileURLToPath(new URL('../..', import.meta.url));
const onWindows = process.platform === 'win32';

let server: ChildProcess;
let port: number;
let base: string;
let project: string;
let dataDir: string;
const clients: WsClient[] = [];

function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const probe = net.createServer();
    probe.once('error', reject);
    probe.listen(0, '127.0.0.1', () => {
      const address = probe.address() as net.AddressInfo;
      probe.close(() => resolve(address.port));
    });
  });
}

function alive(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

/** A GET with a chosen Host header: fetch does not let a test set it. */
function getWithHost(url: string, host: string): Promise<number> {
  return new Promise((resolve, reject) => {
    const request = http.get(url, { headers: { host } }, (response) => {
      response.resume();
      resolve(response.statusCode ?? 0);
    });
    request.on('error', reject);
  });
}

const screen = async (client: WsClient) => (await renderLines(client.text())).join('\n');

async function waitForScreen(client: WsClient, text: string): Promise<void> {
  const deadline = Date.now() + 15_000;
  while (!(await screen(client)).includes(text)) {
    if (Date.now() > deadline) throw new Error(`Timed out waiting for ${text}; screen:\n${await screen(client)}`);
    await delay(100);
  }
}

async function startSession(folder: string): Promise<string> {
  const response = await fetch(`${base}/api/sessions`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ path: folder }),
  });
  expect(response.status).toBe(201);
  return ((await response.json()) as { id: string }).id;
}

describe.runIf(onWindows)('plan-windows_native, sessions on Windows, real server', () => {
  beforeAll(async () => {
    const root = await tempDir('ai-client-win-server-');
    project = path.join(root, 'Work', 'Demo');
    await mkdir(project, { recursive: true });
    project = await windowsFolderForm(project);
    const claudeDir = path.join(root, 'claude');
    await mkdir(claudeDir);
    dataDir = path.join(root, 'data');
    // The fake CLI is a .mjs file, which a ConPTY does not run: a .cmd shim runs it, as npm installs Claude Code.
    const cli = path.join(root, 'fakeclaude.cmd');
    await writeFile(cli, `@node "${FAKE_CLI}" %*\r\n`);
    port = await freePort();
    base = `http://127.0.0.1:${port}`;
    // The real node process, not a wrapper, so the cleanup reaches it (knowledge base tests-stop-their-processes).
    server = spawn(process.execPath, ['--import', 'tsx', 'src/server/main.ts'], {
      cwd: repoRoot,
      env: { ...process.env, PORT: String(port), CLAUDE_CONFIG_DIR: claudeDir, AI_CLIENT_DATA_DIR: dataDir, AI_CLIENT_CLAUDE_CLI: cli },
      stdio: 'ignore',
    });
    let healthy = false;
    const deadline = Date.now() + 30_000;
    while (!healthy && Date.now() < deadline) {
      healthy = await fetch(`${base}/api/health`).then((r) => r.ok, () => false);
      if (!healthy) await delay(200);
    }
    if (!healthy) throw new Error('server did not start');
  }, 45_000);

  afterAll(async () => {
    for (const client of clients) client.socket.terminate();
    if (server?.pid !== undefined) {
      server.kill();
      await waitFor(() => !alive(server.pid ?? 0), 'server end', 10_000).catch(() => undefined);
    }
  }, 20_000);

  describe('plan-windows_native/REQ-1 the backend starts on Windows and serves the browser client', () => {
    it('answers the health check', async () => {
      const response = await fetch(`${base}/api/health`);
      expect(response.status).toBe(200);
      expect(await response.json()).toEqual({ status: 'ok' });
    });

    it.runIf(existsSync(path.join(repoRoot, 'dist', 'web', 'index.html')))('serves the page of the browser client', async () => {
      const response = await fetch(`${base}/`);
      expect(response.status).toBe(200);
      expect(response.headers.get('content-type')).toContain('text/html');
      expect(await response.text()).toContain('<div id="root"');
    });
  });

  describe('plan-windows_native/REQ-25 the backend tells the page it runs on Windows', () => {
    it('serves the backend platform signal with "windows", uncached, to a request with no Origin', async () => {
      const response = await fetch(`${base}/api/backend-platform.js`);
      expect(response.status).toBe(200);
      expect(response.headers.get('content-type')).toBe('text/javascript; charset=utf-8');
      expect(response.headers.get('cache-control')).toBe('no-store');
      const attributes = new Map<string, string>();
      new Function('document', await response.text())({ documentElement: { setAttribute: (name: string, value: string) => attributes.set(name, value) } });
      expect(Object.fromEntries(attributes)).toEqual({ 'data-backend-platform': 'windows' });
    });
  });

  describe('plan-windows_native/REQ-2 requests from a machine that is not local are refused', () => {
    const externalAddress = Object.values(os.networkInterfaces())
      .flat()
      .find((info) => info?.family === 'IPv4' && !info.internal)?.address;

    it.skipIf(externalAddress === undefined)('does not accept connections on a network address', async () => {
      const error = await new Promise<NodeJS.ErrnoException | null>((resolve) => {
        const socket = net.connect({ host: externalAddress, port });
        socket.setTimeout(3000, () => {
          socket.destroy();
          resolve({ code: 'TIMEOUT' } as NodeJS.ErrnoException);
        });
        socket.on('connect', () => {
          socket.destroy();
          resolve(null);
        });
        socket.on('error', resolve);
      });
      expect(error).not.toBeNull();
    });

    it('a request whose Host is not local gets 403', async () => {
      expect(await getWithHost(`${base}/api/health`, `192.168.1.20:${port}`)).toBe(403);
      expect(await getWithHost(`${base}/api/health`, `localhost:${port}`)).toBe(200);
    });

    it('a request from another origin gets 403', async () => {
      const response = await fetch(`${base}/api/health`, { headers: { origin: `http://192.168.1.20:${port}` } });
      expect(response.status).toBe(403);
      expect(await response.json()).toEqual({ error: 'forbidden' });
    });
  });

  describe('plan-windows_native/REQ-3 a hosted session starts, takes input and stops', () => {
    it('starts in the folder, shows its terminal, takes input and stops', async () => {
      const id = await startSession(`${project.replaceAll('\\', '/').toLowerCase()}/`);
      const client = connectWs(`ws://127.0.0.1:${port}/api/sessions/${id}/attach`, { Origin: base });
      clients.push(client);
      await waitForScreen(client, 'READY');
      expect(await screen(client)).toContain(`CWD:${project}`);
      const listed = (await (await fetch(`${base}/api/sessions`)).json()) as { id: string; folder: string }[];
      expect(listed.find((session) => session.id === id)?.folder).toBe(project);

      // A slash command fires no hook in the fake CLI: it only proves that the input reaches it.
      client.send({ type: 'input', data: '/pid\r' });
      await waitForScreen(client, 'PID:');
      const cliPid = Number(/PID:(\d+)/.exec(await screen(client))?.[1] ?? 0);
      expect(alive(cliPid)).toBe(true);

      const stop = await fetch(`${base}/api/sessions/${id}/stop`, { method: 'POST' });
      expect(stop.status).toBeLessThan(300);
      expect(await client.closed).toBe(1000);
      await waitFor(() => !alive(cliPid), 'end of the CLI process', 10_000);
    }, 60_000);

    it('the session names are saved under the data folder of the server', async () => {
      const id = await startSession(project);
      const response = await fetch(`${base}/api/sessions/${id}/name`, {
        method: 'PUT',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ name: 'Windows session' }),
      });
      expect(response.status).toBeLessThan(300);
      await waitFor(() => existsSync(path.join(dataDir, 'session-names.json')), 'names file', 5000);
      const client = connectWs(`ws://127.0.0.1:${port}/api/sessions/${id}/attach`, { Origin: base });
      clients.push(client);
      await waitForScreen(client, 'READY');
      await fetch(`${base}/api/sessions/${id}/stop`, { method: 'POST' });
      expect(await client.closed).toBe(1000);
    }, 30_000);
  });
});
