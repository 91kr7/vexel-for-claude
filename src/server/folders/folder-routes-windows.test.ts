// plan-windows_native/REQ-8, REQ-9: the folder and project routes with Windows paths.
import { mkdir, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import Fastify, { type FastifyInstance } from 'fastify';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { tempDir } from '../test-support.js';
import { registerFolderRoute } from './folder-route.js';
import { registerProjectFavoriteRoute } from './project-favorite-route.js';
import { ProjectMarkStore } from './project-mark-store.js';
import { registerProjectRemoveRoute } from './project-remove-route.js';
import { windowsFolderForm } from './windows-folder-form.js';

let app: FastifyInstance;
let marks: ProjectMarkStore;
let dataDir: string;
let root: string;
let demo: string;

/** `folder` with a lower-case drive letter and path, and forward slashes. */
const loose = (folder: string) => folder.replaceAll('\\', '/').toLowerCase();
const drive = () => (root[0] ?? 'C').toUpperCase();

describe.runIf(process.platform === 'win32')('folder and project routes on Windows', () => {
  beforeAll(async () => {
    root = await tempDir('ai-client-routes-');
    await mkdir(path.join(root, 'Work', 'Demo', 'Sub'), { recursive: true });
    demo = await windowsFolderForm(path.join(root, 'Work', 'Demo'));
    dataDir = await tempDir('ai-client-marks-');
    marks = await ProjectMarkStore.load(dataDir);
    app = Fastify();
    registerFolderRoute(app);
    registerProjectFavoriteRoute(app, marks);
    registerProjectRemoveRoute(app, marks);
    await app.ready();
  });

  afterAll(async () => {
    await app.close();
    await rm(dataDir, { recursive: true, force: true });
  });

  const list = (folder?: string) =>
    app.inject({ method: 'GET', url: `/api/folders${folder === undefined ? '' : `?path=${encodeURIComponent(folder)}`}` });
  const favorite = (folder: unknown, value = true) =>
    app.inject({ method: 'PUT', url: '/api/projects/favorite', payload: { folder, favorite: value } });
  const remove = (folder: unknown) => app.inject({ method: 'POST', url: '/api/projects/remove', payload: { folder } });

  describe('GET /api/folders', () => {
    it.each([
      ['X:\\', (letter: string) => `${letter}:\\`],
      ['x:/', (letter: string) => `${letter.toLowerCase()}:/`],
      ['x:', (letter: string) => `${letter.toLowerCase()}:`],
    ])('the drive root %s lists as X:\\ with parent null', async (_label, typed) => {
      const response = await list(typed(drive()));
      expect(response.statusCode).toBe(200);
      expect(response.json()).toMatchObject({ path: `${drive()}:\\`, parent: null });
    });

    it('a folder typed in another case and with forward slashes lists in its Windows form, with its parent', async () => {
      const response = await list(`${loose(demo)}/`);
      expect(response.statusCode).toBe(200);
      expect(response.json()).toEqual({ path: demo, parent: path.join(root, 'Work'), folders: ['Sub'] });
    });

    it('a path that mixes backslashes and forward slashes lists in its Windows form', async () => {
      const response = await list(`${path.join(root, 'Work')}/Demo`);
      expect(response.statusCode).toBe(200);
      expect(response.json()).toMatchObject({ path: demo });
      // The page joins a drive root and a subfolder name as `C:\/Users`.
      const top = root.split('\\')[1] ?? '';
      expect((await list(`${drive()}:\\/${top}`)).json()).toMatchObject({ path: `${drive()}:\\${top}`, parent: `${drive()}:\\` });
    });

    it('without path lists the home folder in its Windows form', async () => {
      const response = await list();
      expect(response.statusCode).toBe(200);
      expect(response.json()).toMatchObject({ path: await windowsFolderForm(os.homedir()) });
    });

    it.each(['\\Windows', '\\\\server\\share', '/Users', 'relative\\dir'])('400 invalid_path for %s', async (folder) => {
      const response = await list(folder);
      expect(response.statusCode).toBe(400);
      expect(response.json()).toEqual({ error: 'invalid_path' });
    });

    it('404 folder_not_found for a missing drive-letter folder', async () => {
      const response = await list(path.join(root, 'missing'));
      expect(response.statusCode).toBe(404);
      expect(response.json()).toEqual({ error: 'folder_not_found' });
    });
  });

  describe('PUT /api/projects/favorite', () => {
    it('stores the mark of a Windows folder in its form, so the variants of one folder share it', async () => {
      expect((await favorite(`${loose(demo)}/`)).statusCode).toBe(204);
      expect(marks.isFavorite(demo)).toBe(true);
      expect((await favorite(demo.toUpperCase())).statusCode).toBe(204);
      expect(marks.favorites().filter((folder) => folder.toLowerCase() === demo.toLowerCase())).toEqual([demo]);
      expect((await favorite(loose(demo), false)).statusCode).toBe(204);
      expect(marks.isFavorite(demo)).toBe(false);
    });

    it('marks a missing Windows folder with its received case', async () => {
      const missing = `${drive().toLowerCase()}:/ai-client-missing/Gone/`;
      expect((await favorite(missing)).statusCode).toBe(204);
      expect(marks.isFavorite(`${drive()}:\\ai-client-missing\\Gone`)).toBe(true);
    });

    it.each(['\\Windows', '\\\\server\\share', '/work/x'])('400 invalid_path for %s', async (folder) => {
      const response = await favorite(folder);
      expect(response.statusCode).toBe(400);
      expect(response.json()).toEqual({ error: 'invalid_path' });
    });
  });

  describe('POST /api/projects/remove', () => {
    it('stores the removal of a Windows folder in its form', async () => {
      expect((await favorite(demo)).statusCode).toBe(204);
      expect((await remove(`${loose(demo)}\\`.replaceAll('/', '\\'))).statusCode).toBe(204);
      expect(Object.keys(marks.removals())).toContain(demo);
      expect(Object.keys(marks.removals()).filter((folder) => folder.toLowerCase() === demo.toLowerCase())).toEqual([demo]);
      expect(marks.isFavorite(demo)).toBe(false);
    });

    it.each(['\\Windows', '\\\\server\\share', '/work/x'])('400 invalid_path for %s', async (folder) => {
      const response = await remove(folder);
      expect(response.statusCode).toBe(400);
      expect(response.json()).toEqual({ error: 'invalid_path' });
    });
  });
});
