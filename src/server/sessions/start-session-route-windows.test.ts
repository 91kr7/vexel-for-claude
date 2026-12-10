// plan-windows_native/REQ-3, REQ-8, REQ-9: POST /api/sessions with Windows paths.
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import Fastify, { type FastifyInstance } from 'fastify';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { windowsFolderForm } from '../folders/windows-folder-form.js';
import { FAKE_CLI, tempDir, waitFor } from '../test-support.js';
import { SessionNameStore } from './session-name-store.js';
import { SessionRegistry } from './session-registry.js';
import { registerStartSessionRoute } from './start-session-route.js';

let app: FastifyInstance;
let registry: SessionRegistry;
let demo: string;

describe.runIf(process.platform === 'win32')('POST /api/sessions on Windows', () => {
  beforeAll(async () => {
    const root = await tempDir('ai-client-start-');
    await mkdir(path.join(root, 'Work', 'Demo'), { recursive: true });
    demo = await windowsFolderForm(path.join(root, 'Work', 'Demo'));
    const command = path.join(root, 'fakeclaude.cmd');
    await writeFile(command, `@node "${FAKE_CLI}" %*\r\n`);
    registry = new SessionRegistry({ command });
    app = Fastify();
    registerStartSessionRoute(app, { registry, tracker: { claudeSessionId: () => undefined }, names: new SessionNameStore() });
    await app.ready();
  });

  afterAll(async () => {
    for (const session of registry.list()) {
      session.stop();
      await waitFor(() => session.exited, 'session end', 15_000);
    }
    await app.close();
  }, 60_000);

  const start = (payload: object) => app.inject({ method: 'POST', url: '/api/sessions', payload });

  it('starts the session in the Windows form of a folder typed in another case with forward slashes', async () => {
    const response = await start({ path: `${demo.replaceAll('\\', '/').toLowerCase()}/` });
    expect(response.statusCode).toBe(201);
    expect(registry.get(response.json<{ id: string }>().id)?.cwd).toBe(demo);
  });

  it('a bare drive letter starts the session in the drive root', async () => {
    const letter = (demo[0] ?? 'C').toUpperCase();
    const response = await start({ path: `${letter.toLowerCase()}:` });
    expect(response.statusCode).toBe(201);
    expect(registry.get(response.json<{ id: string }>().id)?.cwd).toBe(`${letter}:\\`);
  });

  it.each(['\\Windows', '\\\\server\\share', '/work/x', 'relative\\dir'])('400 invalid_path for %s, and no session starts', async (folder) => {
    const before = registry.list().length;
    const response = await start({ path: folder });
    expect(response.statusCode).toBe(400);
    expect(response.json()).toEqual({ error: 'invalid_path' });
    expect(registry.list()).toHaveLength(before);
  });

  it('404 folder_not_found for a missing drive-letter folder', async () => {
    const response = await start({ path: `${demo}\\missing` });
    expect(response.statusCode).toBe(404);
    expect(response.json()).toEqual({ error: 'folder_not_found' });
  });
});
