import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import Fastify from 'fastify';
import { ActivityMonitor } from './activity/activity-monitor.js';
import { type ApplicationServices, registerApplicationRoutes } from './application-routes.js';
import { ExternalSessionScanner } from './external/external-session-scanner.js';
import { TranscriptReader } from './external/transcript-reader.js';
import { ProjectMarkStore } from './folders/project-mark-store.js';
import { GitRunner } from './git/git-runner.js';
import { ExternalSessionCheck } from './history/external-session-check.js';
import { SessionHistory } from './history/session-history.js';
import { registerLocalAccessGuard } from './local-access-guard.js';
import { PlanLimitsReader } from './plan-limits-reader.js';
import { ProcessList } from './processes/process-list.js';
import { LAUNCHER_VARIABLE, ProcessReader } from './processes/process-reader.js';
import { ProcessTerminator } from './processes/process-terminator.js';
import { latestReleaseApiUrl } from './release-check.js';
import { registerAccessKindRoute } from './remote/access-kind-route.js';
import { CertificateAuthority } from './remote/certificate-authority.js';
import { LoginBlock } from './remote/login-block.js';
import { LoginRegister } from './remote/login-register.js';
import { CredentialCheck } from './remote/password-hash.js';
import { PrivateFiles } from './remote/private-files.js';
import { RemoteAccessControl } from './remote/remote-access-control.js';
import { registerRemoteAccessSettingsRoutes } from './remote/remote-access-settings-route.js';
import { RemoteAccessStore } from './remote/remote-access-store.js';
import { registerRemoteApplication } from './remote/remote-application.js';
import { AttentionMonitor } from './sessions/attention-monitor.js';
import { registerHookEventRoute } from './sessions/hook-event-route.js';
import { writeHookSettings } from './sessions/hook-settings.js';
import { RunningToolMonitor } from './sessions/running-tool-monitor.js';
import { SessionFavoriteStore } from './sessions/session-favorite-store.js';
import { dataDirOf, SessionNameStore } from './sessions/session-name-store.js';
import { SessionRegistry } from './sessions/session-registry.js';
import { SessionStateTracker } from './sessions/session-state-tracker.js';
import { UsageMonitor } from './sessions/usage-monitor.js';
import { checkForUpdate } from './update-check-route.js';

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
// Shared by every remote listener, so a restart of the listener resets no count.
const remoteLogin = {
  logins: new LoginRegister(),
  block: new LoginBlock(),
  credentials: new CredentialCheck(() => remoteAccessStore.get()),
};
const remoteAccess = new RemoteAccessControl({
  store: remoteAccessStore,
  authority: new CertificateAuthority({ files: remoteFiles }),
  localPort: port,
  logins: remoteLogin.logins,
  onFailure: (reason, error) => app.log.warn({ err: error }, `Remote access is not active: ${reason}`),
  serve: (remoteApp, publicAddress) =>
    registerRemoteApplication(remoteApp, {
      ...remoteLogin,
      publicAddress,
      registerRoutes: (target) => registerApplicationRoutes(target, applicationServices),
    }),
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

tracker.onChange((summary, cause) => {
  if (cause.type === 'track') projectMarks.clearRemoval(summary.folder).catch((error: unknown) => app.log.error(error));
});
const processReader = new ProcessReader();
const applicationServices: ApplicationServices = {
  registry,
  tracker,
  names,
  favorites,
  projectMarks,
  history,
  externalCheck,
  externalScanner,
  transcriptReader,
  attentionMonitor,
  runningToolMonitor,
  usageMonitor,
  activityMonitor,
  gitRunner: new GitRunner(),
  planLimitsReader: new PlanLimitsReader(),
  releaseCheck,
  releaseCheckOptions,
  processList: new ProcessList({ reader: processReader, registry, tracker, ownPid: process.pid, appName: packageJson.name }),
  processTerminator: new ProcessTerminator({ reader: processReader, registry, ownPid: process.pid, appName: packageJson.name }),
  webRoot,
};

registerLocalAccessGuard(app, { viteDevPort });
await registerApplicationRoutes(app, applicationServices);
registerAccessKindRoute(app, 'local');
// These exist on the local listener only.
app.get('/api/health', async () => ({ status: 'ok' }));
registerHookEventRoute(app, tracker);
registerRemoteAccessSettingsRoutes(app, { store: remoteAccessStore, control: remoteAccess, localPort: port });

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
