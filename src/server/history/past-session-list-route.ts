import { stat } from 'node:fs/promises';
import type { FastifyInstance } from 'fastify';
import type { SessionFavoriteStore } from '../sessions/session-favorite-store.js';
import type { SessionNameStore } from '../sessions/session-name-store.js';
import type { SessionRegistry } from '../sessions/session-registry.js';
import { labelOf, type SessionStateTracker } from '../sessions/session-state-tracker.js';
import type { WslDistribution } from '../wsl/wsl-distribution-list.js';
import { isDistributionName } from '../wsl/wsl-path.js';
import type { ExternalSessionCheck } from './external-session-check.js';
import type { PastSession, SessionHistory } from './session-history.js';

export interface PastSessionEntry {
  id: string;
  label: string;
  lastActivity: string;
  runningElsewhere: boolean;
  favorite?: true;
}

export interface PastSessionGroup {
  folder: string;
  available: boolean;
  sessions: PastSessionEntry[];
  environment?: string;
  /** A stopped distribution: an empty group with an empty folder. */
  stopped?: true;
}

export interface PastSessionListWsl {
  /** The distributions with their state; starts none of them. */
  distributions: () => Promise<WslDistribution[]>;
  isFolder: (distribution: string, linuxPath: string) => Promise<boolean>;
}

export interface PastSessionListDependencies {
  history: Pick<SessionHistory, 'list'> & Partial<Pick<SessionHistory, 'listDistribution'>>;
  /** Environment of the local sessions, e.g. "Windows". Default: none. */
  environment?: string;
  /** Set on a Windows backend: the history of the WSL distributions. */
  wsl?: PastSessionListWsl;
  externalCheck: Pick<ExternalSessionCheck, 'runningSessionIds'>;
  registry: Pick<SessionRegistry, 'list'>;
  tracker: Pick<SessionStateTracker, 'liveClaudeSessionIds'>;
  names?: Pick<SessionNameStore, 'get'>;
  favorites?: Pick<SessionFavoriteStore, 'has'>;
}

async function isFolder(path: string): Promise<boolean> {
  try {
    return (await stat(path)).isDirectory();
  } catch {
    return false;
  }
}

interface Listed {
  sessions: PastSession[];
  stopped: string[];
}

async function listSessions(deps: PastSessionListDependencies, environment: string | undefined): Promise<Listed> {
  const { wsl } = deps;
  const listDistribution = (name: string) => deps.history.listDistribution?.(name).catch(() => []) ?? Promise.resolve([]);
  if (environment !== undefined && environment !== deps.environment) {
    return { sessions: await listDistribution(environment), stopped: [] };
  }
  if (wsl === undefined || environment !== undefined) return { sessions: await deps.history.list(), stopped: [] };
  const [local, distributions] = await Promise.all([deps.history.list(), wsl.distributions().catch(() => [])]);
  const running = distributions.filter((item) => item.running).map((item) => item.name);
  const lists = await Promise.all(running.map(listDistribution));
  return {
    sessions: [...local, ...lists.flat()],
    stopped: distributions.filter((item) => !item.running).map((item) => item.name),
  };
}

export function registerPastSessionListRoute(app: FastifyInstance, deps: PastSessionListDependencies): void {
  app.get<{ Querystring: { environment?: string } }>('/api/past-sessions', async (request, reply) => {
    const requested = request.query.environment;
    if (requested !== undefined && (deps.wsl === undefined || (requested !== deps.environment && !isDistributionName(requested)))) {
      return reply.code(400).send({ error: 'invalid_environment' });
    }
    const hostedPids = deps.registry
      .list()
      .filter((session) => !session.exited)
      .map((session) => session.pid);
    const [{ sessions, stopped }, runningElsewhere] = await Promise.all([
      listSessions(deps, requested),
      deps.externalCheck.runningSessionIds(hostedPids),
    ]);
    const hosted = deps.tracker.liveClaudeSessionIds();
    const groups = new Map<string, { environment: string | undefined; folder: string; entries: PastSessionEntry[] }>();
    const byRecency = [...sessions].sort((a, b) => b.lastModified.getTime() - a.lastModified.getTime());
    for (const session of byRecency) {
      if (session.folder === null || session.firstUserMessage === null || hosted.has(session.id)) continue;
      const environment = session.environment ?? deps.environment;
      const key = session.environment === undefined ? session.folder : `${session.environment}:${session.folder}`;
      const group = groups.get(key) ?? { environment, folder: session.folder, entries: [] };
      group.entries.push({
        id: session.id,
        label: deps.names?.get(session.id) ?? labelOf(session.firstUserMessage),
        lastActivity: session.lastModified.toISOString(),
        runningElsewhere: runningElsewhere.has(session.id),
        ...(deps.favorites?.has(session.id) && { favorite: true as const }),
      });
      groups.set(key, group);
    }
    const listed: PastSessionGroup[] = await Promise.all(
      [...groups.values()].map(async ({ environment, folder, entries }) => {
        const { wsl } = deps;
        const inDistribution = wsl !== undefined && environment !== undefined && environment !== deps.environment;
        const available = inDistribution ? await wsl.isFolder(environment, folder) : await isFolder(folder);
        return { folder, available, sessions: entries, ...(environment !== undefined && { environment }) };
      }),
    );
    const stoppedGroups: PastSessionGroup[] = stopped.map((environment) => ({
      folder: '',
      available: false,
      sessions: [],
      environment,
      stopped: true,
    }));
    return [...listed, ...stoppedGroups];
  });
}
