import { randomUUID } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import Fastify from 'fastify';
import fastifyStatic from '@fastify/static';
import fastifyWebsocket from '@fastify/websocket';
import { ActivityMonitor } from './activity/activity-monitor.js';
import { registerSubagentConversationRoute } from './activity/subagent-conversation-route.js';
import { registerSubagentItemContentRoute } from './activity/subagent-item-content-route.js';
import { registerTurnRoute } from './activity/turn-route.js';
import { registerBackendPlatformRoute } from './backend-platform-route.js';
import { registerConversationStreamRoute } from './external/conversation-stream-route.js';
import { ExternalSessionScanner } from './external/external-session-scanner.js';
import { registerItemContentRoute } from './external/item-content-route.js';
import { TranscriptReader } from './external/transcript-reader.js';
import { registerFolderRoute } from './folders/folder-route.js';
import { registerProjectFavoriteRoute } from './folders/project-favorite-route.js';
import { registerProjectMarkEventsRoute } from './folders/project-mark-events-route.js';
import { ProjectMarkStore, projectMarkKey } from './folders/project-mark-store.js';
import { registerProjectRemoveRoute } from './folders/project-remove-route.js';
import { registerChangesRoutes } from './git/changes-route.js';
import { GitRunner } from './git/git-runner.js';
import { registerHistoryRoutes } from './git/history-route.js';
import { registerRepositoryRoute } from './git/repository-route.js';
import { ExternalSessionCheck } from './history/external-session-check.js';
import { registerPastSessionFavoriteRoute } from './history/past-session-favorite-route.js';
import { registerPastSessionListRoute } from './history/past-session-list-route.js';
import { registerResumeSessionRoute, resumePastSession } from './history/resume-session-route.js';
import { SessionHistory } from './history/session-history.js';
import { registerInstalledVersionRoute } from './installed-version-route.js';
import { registerLocalAccessGuard } from './local-access-guard.js';
import { registerNewerVersionRoute } from './newer-version-route.js';
import { PlanLimitsReader } from './plan-limits-reader.js';
import { registerPlanUsageRoute } from './plan-usage-route.js';
import { ProcessList } from './processes/process-list.js';
import { LAUNCHER_VARIABLE, ProcessReader } from './processes/process-reader.js';
import { ProcessTerminator } from './processes/process-terminator.js';
import { registerProcessesRoute } from './processes/processes-route.js';
import { registerTerminateProcessRoute } from './processes/terminate-process-route.js';
import { processMarkerDirOf, recordWindowsProcesses } from './processes/windows-process-markers.js';
import { latestReleaseApiUrl } from './release-check.js';
import { registerServerShutdownRoute } from './server-shutdown-route.js';
import { registerAttachSessionRoute } from './sessions/attach-session-route.js';
import { AttentionMonitor } from './sessions/attention-monitor.js';
import { registerAttentionRoute } from './sessions/attention-route.js';
import { registerDismissSessionRoute } from './sessions/dismiss-session-route.js';
import { registerHookEventRoute } from './sessions/hook-event-route.js';
import { writeHookSettings } from './sessions/hook-settings.js';
import { registerFavoriteSessionRoute } from './sessions/favorite-session-route.js';
import { registerRenameSessionRoute } from './sessions/rename-session-route.js';
import { registerResumeEndedSessionRoute } from './sessions/resume-ended-session-route.js';
import { RunningToolMonitor } from './sessions/running-tool-monitor.js';
import { registerSessionEventsRoute } from './sessions/session-events-route.js';
import { registerSessionListRoute } from './sessions/session-list-route.js';
import { SessionFavoriteStore } from './sessions/session-favorite-store.js';
import { dataDirOf, SessionNameStore } from './sessions/session-name-store.js';
import { SessionRegistry } from './sessions/session-registry.js';
import { SessionStateTracker } from './sessions/session-state-tracker.js';
import { SessionRestore } from './sessions/session-restore.js';
import { registerSessionRestoreRoute } from './sessions/session-restore-route.js';
import { registerStartSessionRoute } from './sessions/start-session-route.js';
import { registerStopSessionRoute } from './sessions/stop-session-route.js';
import { UsageMonitor } from './sessions/usage-monitor.js';
import { checkForUpdate, registerUpdateCheckRoute } from './update-check-route.js';
import { registerDroppedPathRoute } from './wsl/dropped-path-route.js';
import { registerEnvironmentListRoute } from './wsl/environment-list-route.js';
import { WslDistributionAccess } from './wsl/wsl-distribution-access.js';
import { listWslDistributions } from './wsl/wsl-distribution-list.js';
import { WslHookRelay } from './wsl/wsl-hook-relay.js';
import { WINDOWS_ENVIRONMENT } from './wsl/wsl-path.js';

const HOST = '127.0.0.1';
const port = Number(process.env.PORT ?? 3000);
const webRoot = fileURLToPath(new URL('../../dist/web', import.meta.url));
// Set only by `npm run dev`: a missing or invalid value means production.
const viteDevPort = parsePort(process.env.AI_CLIENT_VITE_DEV_PORT);
const onWindows = process.platform === 'win32';
// The Windows marker file of this server keeps the launcher marker removed below.
const startEnvironment = { ...process.env };
// The launcher marker names who started this server: the sessions and the processes they start must not inherit it.
delete process.env[LAUNCHER_VARIABLE];

function parsePort(value: string | undefined): number | undefined {
  const port = Number(value);
  return value !== undefined && /^\d+$/.test(value) && port >= 1 && port <= 65535 ? port : undefined;
}

const packageJson = JSON.parse(readFileSync(new URL('../../package.json', import.meta.url), 'utf8')) as {
  name: string;
  version: string;
  repository: { url: string };
};
const releaseSourceUrl = process.env.AI_CLIENT_RELEASE_SOURCE_URL || latestReleaseApiUrl(packageJson.repository.url);
const releaseCheckOptions = { sourceUrl: releaseSourceUrl, installedVersion: packageJson.version };
// Not awaited: the check and the changelogs must never delay the listen.
const releaseCheck = checkForUpdate(releaseCheckOptions);

const app = Fastify({ logger: true });
const settingsPath = await writeHookSettings(`http://${HOST}:${port}`);
const wslAccess = onWindows ? new WslDistributionAccess() : undefined;
// Hook events of the hosted WSL sessions come back through this relay: nothing in WSL connects to Windows.
const wslRelayDir = `/tmp/ai-client-hosted-${randomUUID()}`;
const wslRelay =
  wslAccess &&
  new WslHookRelay({
    relayDir: wslRelayDir,
    deliver: (sessionId, event) => void tracker.applyHookEvent(sessionId, event),
    keepAlive: async (distribution) =>
      registry.list().some((session) => !session.exited && session.environment === distribution) &&
      (await listWslDistributions()).some((item) => item.name === distribution && item.running),
  });
const registry = new SessionRegistry({
  settingsPath,
  ...(wslAccess && {
    wsl: { relayDir: wslRelayDir, run: (distribution, command) => wslAccess.run(distribution, command), relay: wslRelay },
  }),
});
const names = await SessionNameStore.load(dataDirOf());
const favorites = await SessionFavoriteStore.load(dataDirOf());
const projectMarks = await ProjectMarkStore.load(dataDirOf());
// On Windows every entry names its environment: "Windows" or its WSL distribution.
const environment = onWindows ? { environment: WINDOWS_ENVIRONMENT } : {};
const wsl = wslAccess ? { wsl: wslAccess } : {};
const tracker = new SessionStateTracker({ names, favorites, ...environment });
registry.onSessionStart((session) => tracker.track(session));
const sessionRestore = await SessionRestore.load({ dataDir: dataDirOf(), tracker });
// Windows has no /proc: the process reader takes the markers and folders from these files.
if (onWindows) await recordWindowsProcesses({ dir: processMarkerDirOf(dataDirOf()), registry, ownEnvironment: startEnvironment });
const history = new SessionHistory(wsl);
const externalCheck = new ExternalSessionCheck(wsl);
const externalScanner = new ExternalSessionScanner({
  check: externalCheck,
  history,
  hostedPids: () => registry.hostedPids(),
  hostedSessionIds: () => tracker.liveClaudeSessionIds(),
  names,
  favorites,
  ...environment,
});
const transcriptReader = new TranscriptReader(wsl);
const attentionMonitor = new AttentionMonitor({ tracker, scanner: externalScanner, registry });
const runningToolMonitor = new RunningToolMonitor({ tracker, scanner: externalScanner, reader: transcriptReader });
const usageMonitor = new UsageMonitor({ tracker, scanner: externalScanner, reader: transcriptReader });
const activityMonitor = new ActivityMonitor({ tracker, scanner: externalScanner, reader: transcriptReader });

registerLocalAccessGuard(app, { viteDevPort });
await app.register(fastifyWebsocket);

app.get('/api/health', async () => ({ status: 'ok' }));
registerStartSessionRoute(app, { registry, tracker, names, ...wsl });
registerStopSessionRoute(app, registry);
registerDismissSessionRoute(app, tracker, externalScanner);
registerRenameSessionRoute(app, { tracker, scanner: externalScanner, names });
registerFavoriteSessionRoute(app, { tracker, scanner: externalScanner, favorites });
registerResumeEndedSessionRoute(app, { tracker, history, registry, externalCheck, scanner: externalScanner, ...wsl });
registerAttachSessionRoute(app, registry, tracker);
registerSessionRestoreRoute(app, { restore: sessionRestore, wsl: onWindows });
registerSessionListRoute(app, tracker, externalScanner, runningToolMonitor, usageMonitor, activityMonitor);
registerSessionEventsRoute(app, tracker, externalScanner, runningToolMonitor, usageMonitor, activityMonitor);
registerTurnRoute(app, { monitor: activityMonitor, tracker, scanner: externalScanner });
registerSubagentConversationRoute(app, { tracker, scanner: externalScanner, reader: transcriptReader });
registerSubagentItemContentRoute(app, { tracker, scanner: externalScanner, reader: transcriptReader });
registerHookEventRoute(app, tracker);
registerFolderRoute(app, wsl);
registerProjectFavoriteRoute(app, projectMarks);
registerProjectRemoveRoute(app, projectMarks);
registerProjectMarkEventsRoute(app, projectMarks);
tracker.onChange((summary, cause) => {
  if (cause.type !== 'track') return;
  projectMarks.clearRemoval(projectMarkKey(summary.folder, summary.environment)).catch((error: unknown) => app.log.error(error));
});
const gitRunner = new GitRunner();
registerRepositoryRoute(app, gitRunner, wsl);
registerChangesRoutes(app, gitRunner, wsl);
registerHistoryRoutes(app, gitRunner, wsl);
registerPastSessionListRoute(app, {
  history,
  externalCheck,
  registry,
  tracker,
  names,
  favorites,
  ...environment,
  ...(wslAccess && {
    wsl: { distributions: () => listWslDistributions(), isFolder: (d: string, p: string) => wslAccess.isFolder(d, p) },
  }),
});
registerResumeSessionRoute(app, { history, registry, ...wsl });
registerPastSessionFavoriteRoute(app, { history, favorites });
registerConversationStreamRoute(app, { scanner: externalScanner, reader: transcriptReader });
registerItemContentRoute(app, { scanner: externalScanner, reader: transcriptReader });
registerAttentionRoute(app, attentionMonitor);
registerPlanUsageRoute(app, new PlanLimitsReader(wsl));
registerNewerVersionRoute(app, releaseCheck);
registerInstalledVersionRoute(app, packageJson.version);
registerBackendPlatformRoute(app);
registerUpdateCheckRoute(app, releaseCheckOptions);
const processReader = new ProcessReader();
registerProcessesRoute(
  app,
  new ProcessList({ reader: processReader, registry, tracker, ownPid: process.pid, appName: packageJson.name }),
);
registerTerminateProcessRoute(
  app,
  new ProcessTerminator({ reader: processReader, registry, ownPid: process.pid, appName: packageJson.name }),
);
if (wslAccess) {
  registerEnvironmentListRoute(app, { list: () => listWslDistributions() });
  registerDroppedPathRoute(app, {
    distributionOf: (sessionId) => {
      const session = registry.get(sessionId);
      return session === undefined ? null : session.environment;
    },
  });
}
if (onWindows) {
  registerServerShutdownRoute(app, () => {
    stopping ??= stopServer();
  });
}

// In dev the page comes from Vite, so dist/web may not exist yet.
if (existsSync(webRoot)) {
  await app.register(fastifyStatic, { root: webRoot });
}

// A page that reconnects to a fresh server must not see running external sessions as ended.
await externalScanner.scan().catch(() => undefined);
externalScanner.start();
runningToolMonitor.start();
usageMonitor.start();
activityMonitor.start();
await app.listen({ host: HOST, port });
// After the listen: the hooks of the restored sessions need the server.
void sessionRestore.restore({
  runningElsewhere: () => externalCheck.runningSessionIds(registry.hostedPids()),
  ...(wslAccess && { startDistribution: (distribution: string) => wslAccess.start(distribution) }),
  resume: async (id) => {
    const result = await resumePastSession({ history, registry, ...wsl }, id);
    if ('error' in result) app.log.warn({ claudeSessionId: id, error: result.error }, 'session not restored');
  },
  onError: (subject, error) => app.log.error({ subject, err: error }, 'session not restored'),
});

async function stopServer(): Promise<void> {
  // First: a session that ends below must stay among the ones to restore.
  await sessionRestore.stop();
  wslRelay?.stop();
  runningToolMonitor.stop();
  usageMonitor.stop();
  activityMonitor.stop();
  const running = registry.list().filter((session) => !session.exited);
  await Promise.all(
    running.map(
      (session) =>
        new Promise<void>((resolve) => {
          session.onExit(resolve);
          session.stop();
        }),
    ),
  );
  await app.close();
  process.exit(0);
}

let stopping: Promise<void> | undefined;
for (const signal of ['SIGTERM', 'SIGINT'] as const) {
  process.on(signal, () => {
    stopping ??= stopServer();
  });
}
