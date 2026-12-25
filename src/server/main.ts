import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import Fastify from 'fastify';
import fastifyStatic from '@fastify/static';
import fastifyWebsocket from '@fastify/websocket';
import { ActivityMonitor } from './activity/activity-monitor.js';
import { registerSubagentConversationRoute } from './activity/subagent-conversation-route.js';
import { registerSubagentItemContentRoute } from './activity/subagent-item-content-route.js';
import { registerTurnRoute } from './activity/turn-route.js';
import { registerConversationStreamRoute } from './external/conversation-stream-route.js';
import { ExternalSessionScanner } from './external/external-session-scanner.js';
import { registerItemContentRoute } from './external/item-content-route.js';
import { TranscriptReader } from './external/transcript-reader.js';
import { registerFolderRoute } from './folders/folder-route.js';
import { registerProjectFavoriteRoute } from './folders/project-favorite-route.js';
import { registerProjectMarkEventsRoute } from './folders/project-mark-events-route.js';
import { ProjectMarkStore } from './folders/project-mark-store.js';
import { registerProjectRemoveRoute } from './folders/project-remove-route.js';
import { registerChangesRoutes } from './git/changes-route.js';
import { GitRunner } from './git/git-runner.js';
import { registerHistoryRoutes } from './git/history-route.js';
import { registerRepositoryRoute } from './git/repository-route.js';
import { ExternalSessionCheck } from './history/external-session-check.js';
import { registerPastSessionFavoriteRoute } from './history/past-session-favorite-route.js';
import { registerPastSessionListRoute } from './history/past-session-list-route.js';
import { registerResumeSessionRoute } from './history/resume-session-route.js';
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
import { latestReleaseApiUrl } from './release-check.js';
import { CertificateAuthority } from './remote/certificate-authority.js';
import { PrivateFiles } from './remote/private-files.js';
import { RemoteAccessControl } from './remote/remote-access-control.js';
import { registerRemoteAccessSettingsRoutes } from './remote/remote-access-settings-route.js';
import { RemoteAccessStore } from './remote/remote-access-store.js';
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
import { registerStartSessionRoute } from './sessions/start-session-route.js';
import { registerStopSessionRoute } from './sessions/stop-session-route.js';
import { UsageMonitor } from './sessions/usage-monitor.js';
import { checkForUpdate, registerUpdateCheckRoute } from './update-check-route.js';

const HOST = '127.0.0.1';
const port = Number(process.env.PORT ?? 3000);
const webRoot = fileURLToPath(new URL('../../dist/web', import.meta.url));
// Set only by `npm run dev`: a missing or invalid value means production.
const viteDevPort = parsePort(process.env.AI_CLIENT_VITE_DEV_PORT);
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
const registry = new SessionRegistry({ settingsPath });
const names = await SessionNameStore.load(dataDirOf());
const favorites = await SessionFavoriteStore.load(dataDirOf());
const projectMarks = await ProjectMarkStore.load(dataDirOf());
const remoteFiles = new PrivateFiles(dataDirOf());
const remoteAccessStore = await RemoteAccessStore.load(remoteFiles);
const remoteAccess = new RemoteAccessControl({
  store: remoteAccessStore,
  authority: new CertificateAuthority({ files: remoteFiles }),
  localPort: port,
  onFailure: (reason, error) => app.log.warn({ err: error }, `Remote access is not active: ${reason}`),
});
const tracker = new SessionStateTracker({ names, favorites });
registry.onSessionStart((session) => tracker.track(session));
const history = new SessionHistory();
const externalCheck = new ExternalSessionCheck();
const externalScanner = new ExternalSessionScanner({
  check: externalCheck,
  history,
  hostedPids: () => registry.hostedPids(),
  hostedSessionIds: () => tracker.liveClaudeSessionIds(),
  names,
  favorites,
});
const transcriptReader = new TranscriptReader();
const attentionMonitor = new AttentionMonitor({ tracker, scanner: externalScanner, registry });
const runningToolMonitor = new RunningToolMonitor({ tracker, scanner: externalScanner, reader: transcriptReader });
const usageMonitor = new UsageMonitor({ tracker, scanner: externalScanner, reader: transcriptReader });
const activityMonitor = new ActivityMonitor({ tracker, scanner: externalScanner, reader: transcriptReader });

registerLocalAccessGuard(app, { viteDevPort });
await app.register(fastifyWebsocket);

app.get('/api/health', async () => ({ status: 'ok' }));
registerStartSessionRoute(app, { registry, tracker, names });
registerStopSessionRoute(app, registry);
registerDismissSessionRoute(app, tracker, externalScanner);
registerRenameSessionRoute(app, { tracker, scanner: externalScanner, names });
registerFavoriteSessionRoute(app, { tracker, scanner: externalScanner, favorites });
registerResumeEndedSessionRoute(app, { tracker, history, registry, externalCheck, scanner: externalScanner });
registerAttachSessionRoute(app, registry, tracker);
registerSessionListRoute(app, tracker, externalScanner, runningToolMonitor, usageMonitor, activityMonitor);
registerSessionEventsRoute(app, tracker, externalScanner, runningToolMonitor, usageMonitor, activityMonitor);
registerTurnRoute(app, { monitor: activityMonitor, tracker, scanner: externalScanner });
registerSubagentConversationRoute(app, { tracker, scanner: externalScanner, reader: transcriptReader });
registerSubagentItemContentRoute(app, { tracker, scanner: externalScanner, reader: transcriptReader });
registerHookEventRoute(app, tracker);
registerFolderRoute(app);
registerProjectFavoriteRoute(app, projectMarks);
registerProjectRemoveRoute(app, projectMarks);
registerProjectMarkEventsRoute(app, projectMarks);
tracker.onChange((summary, cause) => {
  if (cause.type === 'track') projectMarks.clearRemoval(summary.folder).catch((error: unknown) => app.log.error(error));
});
const gitRunner = new GitRunner();
registerRepositoryRoute(app, gitRunner);
registerChangesRoutes(app, gitRunner);
registerHistoryRoutes(app, gitRunner);
registerPastSessionListRoute(app, { history, externalCheck, registry, tracker, names, favorites });
registerResumeSessionRoute(app, { history, registry });
registerPastSessionFavoriteRoute(app, { history, favorites });
registerConversationStreamRoute(app, { scanner: externalScanner, reader: transcriptReader });
registerItemContentRoute(app, { scanner: externalScanner, reader: transcriptReader });
registerAttentionRoute(app, attentionMonitor);
registerPlanUsageRoute(app, new PlanLimitsReader());
registerNewerVersionRoute(app, releaseCheck);
registerInstalledVersionRoute(app, packageJson.version);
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
registerRemoteAccessSettingsRoutes(app, { store: remoteAccessStore, control: remoteAccess, localPort: port });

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
void remoteAccess.apply();

async function stopServer(): Promise<void> {
  await remoteAccess.stop();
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
