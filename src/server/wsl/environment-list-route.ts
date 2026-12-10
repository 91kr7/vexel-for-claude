import type { FastifyInstance } from 'fastify';
import type { WslDistribution } from './wsl-distribution-list.js';
import { WINDOWS_ENVIRONMENT } from './wsl-path.js';

export type EnvironmentEntry = { name: string; distribution: false } | { name: string; distribution: true; running: boolean; default: boolean };

export interface EnvironmentListDependencies {
  /** A fresh distribution list that starts none of them. */
  list: () => Promise<WslDistribution[]>;
}

export function registerEnvironmentListRoute(app: FastifyInstance, deps: EnvironmentListDependencies): void {
  app.get('/api/environments', async (): Promise<EnvironmentEntry[]> => {
    const distributions = await deps.list().catch(() => [] as WslDistribution[]);
    return [
      { name: WINDOWS_ENVIRONMENT, distribution: false },
      ...distributions.map((item) => ({ name: item.name, distribution: true as const, running: item.running, default: item.default })),
    ];
  });
}
