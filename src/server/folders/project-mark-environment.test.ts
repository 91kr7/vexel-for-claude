// Project marks of one environment: plan-windows_native/REQ-78.
import { readFile, rm } from 'node:fs/promises';
import path from 'node:path';
import Fastify, { type FastifyInstance } from 'fastify';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { tempDir } from '../test-support.js';
import { registerProjectFavoriteRoute } from './project-favorite-route.js';
import { ProjectMarkStore, projectMarkKey, requestedMarkKey } from './project-mark-store.js';
import { registerProjectRemoveRoute } from './project-remove-route.js';

describe('projectMarkKey', () => {
  it('keeps the folder as the key of a Windows folder or of a folder with no environment', () => {
    expect(projectMarkKey('C:\\work\\demo')).toBe('C:\\work\\demo');
    expect(projectMarkKey('C:\\work\\demo', 'Windows')).toBe('C:\\work\\demo');
    expect(projectMarkKey('/home/me/demo')).toBe('/home/me/demo');
  });

  it('prefixes the folder of a distribution with its name', () => {
    expect(projectMarkKey('/home/me/demo', 'Ubuntu')).toBe('Ubuntu:/home/me/demo');
    expect(projectMarkKey('/home/me/demo', 'Debian')).toBe('Debian:/home/me/demo');
  });
});

describe('requestedMarkKey', () => {
  it('on Windows, gives the distribution key of the Linux folder form', async () => {
    expect(await requestedMarkKey('/home//me/demo/', 'Ubuntu', 'win32')).toBe('Ubuntu:/home/me/demo');
  });

  it.each([
    ['a relative folder', 'home/me', 'Ubuntu'],
    ['a Windows folder', 'C:\\work', 'Ubuntu'],
    ['an invalid name', '/home/me', 'bad name'],
    ['the name ..', '/home/me', '..'],
  ])('on Windows, gives undefined for %s in a distribution', async (_name, folder, environment) => {
    expect(await requestedMarkKey(folder, environment, 'win32')).toBeUndefined();
  });

  it('on Linux, ignores the environment and keeps the folder key', async () => {
    expect(await requestedMarkKey('/home/me/demo', 'Ubuntu', 'linux')).toBe('/home/me/demo');
    expect(await requestedMarkKey('relative', undefined, 'linux')).toBeUndefined();
  });
});

describe('mark routes with an environment', () => {
  let app: FastifyInstance;
  let marks: ProjectMarkStore;
  let dir: string;

  beforeEach(async () => {
    dir = await tempDir('ai-client-project-mark-environment-');
    marks = await ProjectMarkStore.load(dir);
    app = Fastify();
    registerProjectFavoriteRoute(app, marks);
    registerProjectRemoveRoute(app, marks);
    await app.ready();
  });

  afterEach(async () => {
    await app.close();
    await rm(dir, { recursive: true, force: true });
  });

  const favorite = (body: object) => app.inject({ method: 'PUT', url: '/api/projects/favorite', payload: body });
  const remove = (body: object) => app.inject({ method: 'POST', url: '/api/projects/remove', payload: body });
  const saved = async () => JSON.parse(await readFile(path.join(dir, 'project-marks.json'), 'utf8')) as { favorites: string[]; removed: Record<string, string> };

  describe.runIf(process.platform === 'win32')('on a Windows backend', () => {
    it('a favorite of the Ubuntu folder marks only the Ubuntu key, not the same path of Debian', async () => {
      expect((await favorite({ folder: '/home/me/demo', favorite: true, environment: 'Ubuntu' })).statusCode).toBe(204);
      expect(marks.isFavorite('Ubuntu:/home/me/demo')).toBe(true);
      expect(marks.isFavorite('Debian:/home/me/demo')).toBe(false);
      expect(marks.isFavorite('/home/me/demo')).toBe(false);
      expect((await saved()).favorites).toEqual(['Ubuntu:/home/me/demo']);
    });

    it('a removal of a distribution folder is stored under its key', async () => {
      expect((await remove({ folder: '/home/me/demo/', environment: 'Debian' })).statusCode).toBe(204);
      expect(Object.keys((await saved()).removed)).toEqual(['Debian:/home/me/demo']);
    });

    it('a removal of the Ubuntu folder clears only the Ubuntu favorite', async () => {
      await favorite({ folder: '/home/me/demo', favorite: true, environment: 'Ubuntu' });
      await favorite({ folder: '/home/me/demo', favorite: true, environment: 'Debian' });
      await remove({ folder: '/home/me/demo', environment: 'Ubuntu' });
      expect(marks.isFavorite('Ubuntu:/home/me/demo')).toBe(false);
      expect(marks.isFavorite('Debian:/home/me/demo')).toBe(true);
    });

    it('environment "Windows" keeps the key of a Windows folder as before', async () => {
      const folder = await tempDir('ai-client-project-mark-win-');
      expect((await favorite({ folder, favorite: true, environment: 'Windows' })).statusCode).toBe(204);
      expect((await saved()).favorites).toHaveLength(1);
      expect((await saved()).favorites[0]!.includes(':\\')).toBe(true);
      expect((await saved()).favorites[0]!.startsWith('Windows:')).toBe(false);
    });

    it.each([
      ['a relative Linux folder', { folder: 'home/me', environment: 'Ubuntu' }],
      ['a Windows folder in a distribution', { folder: 'C:\\work', environment: 'Ubuntu' }],
      ['an invalid distribution name', { folder: '/home/me', environment: 'bad name' }],
    ])('400 invalid_path for %s, and nothing changes', async (_name, body) => {
      const favoriteResponse = await favorite({ ...body, favorite: true });
      expect(favoriteResponse.statusCode).toBe(400);
      expect(favoriteResponse.json()).toEqual({ error: 'invalid_path' });
      const removeResponse = await remove(body);
      expect(removeResponse.statusCode).toBe(400);
      expect(removeResponse.json()).toEqual({ error: 'invalid_path' });
      expect(marks.favorites()).toEqual([]);
      expect(marks.removals()).toEqual({});
    });
  });

  describe.runIf(process.platform !== 'win32')('on Linux and macOS', () => {
    it('ignores the environment: the mark is stored for the folder as sent', async () => {
      expect((await favorite({ folder: '/home/me/demo', favorite: true, environment: 'Ubuntu' })).statusCode).toBe(204);
      expect((await remove({ folder: '/home/me/other', environment: 'Debian' })).statusCode).toBe(204);
      expect((await saved()).favorites).toEqual(['/home/me/demo']);
      expect(Object.keys((await saved()).removed)).toEqual(['/home/me/other']);
    });
  });
});
