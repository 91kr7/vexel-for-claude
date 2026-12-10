// ProjectListStore with environments: plan-windows_native/REQ-77, REQ-78.
import { describe, expect, it } from 'vitest';
import { type Project, ProjectListStore, projectKeyOf } from './project-list-store';

const session = (lastActivity: string) => ({ id: `id-${lastActivity}`, label: 'Label', lastActivity, runningElsewhere: false });
const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

const GROUPS = [
  { folder: '/home/me/demo', available: true, environment: 'Ubuntu', sessions: [session('2026-12-09T10:00:00.000Z')] },
  { folder: '/home/me/demo', available: true, environment: 'Debian', sessions: [session('2026-12-09T09:00:00.000Z')] },
  { folder: 'C:\\work\\app', available: true, environment: 'Windows', sessions: [session('2026-12-09T08:00:00.000Z')] },
  { folder: '', available: false, environment: 'Arch', stopped: true, sessions: [] },
];

function marksOf(favorites: string[], removed: [string, string][] = []) {
  const snapshot = { favorites: new Set(favorites) as ReadonlySet<string>, removed: new Map(removed) as ReadonlyMap<string, string> };
  return { subscribe: () => () => {}, getSnapshot: () => snapshot };
}

async function projectsOf(marks: ReturnType<typeof marksOf>): Promise<Project[]> {
  const store = new ProjectListStore(async () => GROUPS, marks as never);
  store.load();
  await settle();
  const state = store.getSnapshot();
  if (state.kind !== 'ready') throw new Error(`not ready: ${state.kind}`);
  return state.projects;
}

describe('projectKeyOf', () => {
  it('is the folder for Windows or no environment, and <environment>:<folder> for a distribution', () => {
    expect(projectKeyOf({ folder: 'C:\\work\\app', environment: 'Windows' })).toBe('C:\\work\\app');
    expect(projectKeyOf({ folder: '/work/app' })).toBe('/work/app');
    expect(projectKeyOf({ folder: '/home/me/demo', environment: 'Ubuntu' })).toBe('Ubuntu:/home/me/demo');
  });
});

describe('ProjectListStore on a Windows backend', () => {
  it('gives one project per environment and folder, with its environment, and leaves out the stopped group', async () => {
    const projects = await projectsOf(marksOf([]));
    expect(projects.map((project) => [project.environment, project.folder])).toEqual([
      ['Ubuntu', '/home/me/demo'],
      ['Debian', '/home/me/demo'],
      ['Windows', 'C:\\work\\app'],
    ]);
  });

  it('a favorite of the Ubuntu project marks only that row, not the same path of Debian', async () => {
    const projects = await projectsOf(marksOf(['Ubuntu:/home/me/demo']));
    expect(projects.map((project) => [project.environment, project.favorite])).toEqual([
      ['Ubuntu', true],
      ['Debian', false],
      ['Windows', false],
    ]);
  });

  it('a mark saved under a bare Linux path marks no distribution project', async () => {
    const projects = await projectsOf(marksOf(['/home/me/demo']));
    expect(projects.every((project) => !project.favorite)).toBe(true);
  });

  it('a Windows folder keeps the key of its folder', async () => {
    const projects = await projectsOf(marksOf(['C:\\work\\app']));
    expect(projects.find((project) => project.environment === 'Windows')?.favorite).toBe(true);
  });

  it('a removal of the Debian project hides only that row', async () => {
    const projects = await projectsOf(marksOf([], [['Debian:/home/me/demo', '2026-12-09T11:00:00.000Z']]));
    expect(projects.map((project) => project.environment)).toEqual(['Ubuntu', 'Windows']);
  });
});

describe('ProjectListStore on Linux and macOS', () => {
  it('gives projects with no environment when the groups have none', async () => {
    const store = new ProjectListStore(async () => [{ folder: '/work/a', available: true, sessions: [session('2026-12-09T10:00:00.000Z')] }]);
    store.load();
    await settle();
    const state = store.getSnapshot();
    expect(state.kind === 'ready' && state.projects[0]).not.toHaveProperty('environment');
  });
});
