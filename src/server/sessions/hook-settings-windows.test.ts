// plan-windows_native/REQ-3: the hooks of a hosted session on Windows, in the exec form with no shell.
import { spawn } from 'node:child_process';
import http from 'node:http';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildHookSettings, hookCommand } from './hook-settings.js';

const SERVER_URL = 'http://127.0.0.1:45678';
const FORWARDER = fileURLToPath(new URL('./hook-forwarder.mjs', import.meta.url));
const EVENTS = ['Notification', 'PermissionRequest', 'PostToolUse', 'PreToolUse', 'Stop', 'UserPromptSubmit'];

type Hook = { type: string; command: string; args?: string[]; timeout: number };
type Settings = { hooks: Record<string, { matcher?: string; hooks: Hook[] }[]> };

describe('buildHookSettings on Windows', () => {
  const settings = buildHookSettings(SERVER_URL, 'win32') as Settings;

  it('has only the key hooks, with the six events', () => {
    expect(Object.keys(settings)).toEqual(['hooks']);
    expect(Object.keys(settings.hooks).sort()).toEqual([...EVENTS].sort());
  });

  it('every event has one exec-form hook: node, then the forwarder and the server url', () => {
    for (const event of EVENTS) {
      const groups = settings.hooks[event] ?? [];
      expect(groups, event).toHaveLength(1);
      expect(groups[0]?.hooks, event).toEqual([{ type: 'command', command: process.execPath, args: [FORWARDER, SERVER_URL], timeout: 10 }]);
    }
  });

  it('keeps the matchers of Linux', () => {
    const linux = buildHookSettings(SERVER_URL, 'linux') as Settings;
    for (const event of EVENTS) expect(settings.hooks[event]?.[0]?.matcher, event).toBe(linux.hooks[event]?.[0]?.matcher);
  });

  it.each(['linux', 'darwin'] as const)('on %s the hook stays the single-quoted shell command', (platform) => {
    const other = buildHookSettings(SERVER_URL, platform) as Settings;
    for (const event of EVENTS) {
      expect(other.hooks[event]?.[0]?.hooks, event).toEqual([{ type: 'command', command: hookCommand(SERVER_URL), timeout: 10 }]);
    }
  });
});

describe('the exec-form hook run with no shell', () => {
  const requests: { url: string; contentType: string | undefined; body: string }[] = [];
  let server: http.Server;
  let serverUrl: string;

  beforeAll(async () => {
    server = http.createServer((request, response) => {
      let body = '';
      request.on('data', (chunk) => (body += chunk));
      request.on('end', () => {
        requests.push({ url: request.url ?? '', contentType: request.headers['content-type'], body });
        response.statusCode = 204;
        response.end();
      });
    });
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    const address = server.address();
    if (address === null || typeof address === 'string') throw new Error('no address');
    serverUrl = `http://127.0.0.1:${address.port}`;
  });

  afterAll(() => new Promise<void>((resolve) => server.close(() => resolve())));

  it('posts the hook input to the session hook-events route and exits 0 with no output', async () => {
    const hook = (buildHookSettings(serverUrl, 'win32') as Settings).hooks.Stop?.[0]?.hooks[0];
    expect(hook?.args).toBeDefined();
    const input = JSON.stringify({ hook_event_name: 'Stop', session_id: 'abc' });
    const result = await new Promise<{ code: number | null; output: string }>((resolve, reject) => {
      const child = spawn(hook?.command ?? '', hook?.args ?? [], { shell: false, env: { ...process.env, AI_CLIENT_SESSION_ID: 'session-1' } });
      let output = '';
      child.stdout.on('data', (chunk) => (output += chunk));
      child.stderr.on('data', (chunk) => (output += chunk));
      child.on('error', reject);
      child.on('close', (code) => resolve({ code, output }));
      child.stdin.end(input);
    });
    expect(result).toEqual({ code: 0, output: '' });
    expect(requests).toEqual([{ url: '/api/sessions/session-1/hook-events', contentType: 'application/json', body: input }]);
  });
});
