import { existsSync } from 'node:fs';
import fastifyStatic from '@fastify/static';
import fastifyWebsocket from '@fastify/websocket';
import type { FastifyInstance } from 'fastify';
import type { ActivityMonitor } from './activity/activity-monitor.js';
import { registerSubagentConversationRoute } from './activity/subagent-conversation-route.js';
import { registerSubagentItemContentRoute } from './activity/subagent-item-content-route.js';
import { registerTurnRoute } from './activity/turn-route.js';
import { registerConversationStreamRoute } from './external/conversation-stream-route.js';
import type { ExternalSessionScanner } from './external/external-session-scanner.js';
import { registerItemContentRoute } from './external/item-content-route.js';
import type { TranscriptReader } from './external/transcript-reader.js';
import { registerFolderRoute } from './folders/folder-route.js';
import { registerProjectFavoriteRoute } from './folders/project-favorite-route.js';
import { registerProjectMarkEventsRoute } from './folders/project-mark-events-route.js';
import type { ProjectMarkStore } from './folders/project-mark-store.js';
import { registerProjectRemoveRoute } from './folders/project-remove-route.js';
import { registerChangesRoutes } from './git/changes-route.js';
import type { GitRunner } from './git/git-runner.js';
import { registerHistoryRoutes } from './git/history-route.js';
import { registerRepositoryRoute } from './git/repository-route.js';
import type { ExternalSessionCheck } from './history/external-session-check.js';
import { registerPastSessionFavoriteRoute } from './history/past-session-favorite-route.js';
import { registerPastSessionListRoute } from './history/past-session-list-route.js';
import { registerResumeSessionRoute } from './history/resume-session-route.js';
import type { SessionHistory } from './history/session-history.js';
import { registerInstalledVersionRoute } from './installed-version-route.js';
import { registerNewerVersionRoute } from './newer-version-route.js';
import type { PlanLimitsReader } from './plan-limits-reader.js';
import { registerPlanUsageRoute } from './plan-usage-route.js';
import type { ProcessList } from './processes/process-list.js';
import type { ProcessTerminator } from './processes/process-terminator.js';
import { registerProcessesRoute } from './processes/processes-route.js';
import { registerTerminateProcessRoute } from './processes/terminate-process-route.js';
import type { ReleaseCheckResult } from './release-check.js';
import { registerAnswerRoute } from './sessions/answer-route.js';
import { registerAttachSessionRoute } from './sessions/attach-session-route.js';
import type { AttentionMonitor } from './sessions/attention-monitor.js';
import { registerAttentionRoute } from './sessions/attention-route.js';
import { registerDismissSessionRoute } from './sessions/dismiss-session-route.js';
import { registerFavoriteSessionRoute } from './sessions/favorite-session-route.js';
import { registerMessageRoute } from './sessions/message-route.js';
import { registerRenameSessionRoute } from './sessions/rename-session-route.js';
import { registerResumeEndedSessionRoute } from './sessions/resume-ended-session-route.js';
import type { RunningToolMonitor } from './sessions/running-tool-monitor.js';
import { registerSessionEventsRoute } from './sessions/session-events-route.js';
import type { SessionFavoriteStore } from './sessions/session-favorite-store.js';
import { registerSessionListRoute } from './sessions/session-list-route.js';
import type { SessionNameStore } from './sessions/session-name-store.js';
import type { SessionRegistry } from './sessions/session-registry.js';
import type { SessionStateTracker } from './sessions/session-state-tracker.js';
import { registerStartSessionRoute } from './sessions/start-session-route.js';
import { registerStopSessionRoute } from './sessions/stop-session-route.js';
import type { UsageMonitor } from './sessions/usage-monitor.js';
import { registerUpdateCheckRoute, type UpdateCheckOptions } from './update-check-route.js';

export interface ApplicationServices {
  registry: SessionRegistry;
  tracker: SessionStateTracker;
  names: SessionNameStore;
  favorites: SessionFavoriteStore;
  projectMarks: ProjectMarkStore;
  history: SessionHistory;
  externalCheck: ExternalSessionCheck;
  externalScanner: ExternalSessionScanner;
  transcriptReader: TranscriptReader;
  attentionMonitor: AttentionMonitor;
  runningToolMonitor: RunningToolMonitor;
  usageMonitor: UsageMonitor;
  activityMonitor: ActivityMonitor;
  gitRunner: GitRunner;
  planLimitsReader: PlanLimitsReader;
  releaseCheck: Promise<ReleaseCheckResult>;
  releaseCheckOptions: UpdateCheckOptions;
  processList: ProcessList;
  processTerminator: ProcessTerminator;
  webRoot: string;
}

/** Routes of both listeners. A route for the local listener only is registered in main.ts. */
export async function registerApplicationRoutes(app: FastifyInstance, services: ApplicationServices): Promise<void> {
  const {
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
    gitRunner,
    planLimitsReader,
    releaseCheck,
    releaseCheckOptions,
    processList,
    processTerminator,
    webRoot,
  } = services;

  await app.register(fastifyWebsocket);

  registerStartSessionRoute(app, { registry, tracker, names });
  registerStopSessionRoute(app, registry);
  registerDismissSessionRoute(app, tracker, externalScanner);
  registerRenameSessionRoute(app, { tracker, scanner: externalScanner, names });
  registerFavoriteSessionRoute(app, { tracker, scanner: externalScanner, favorites });
  registerResumeEndedSessionRoute(app, { tracker, history, registry, externalCheck, scanner: externalScanner });
  registerAttachSessionRoute(app, registry, tracker);
  registerMessageRoute(app, { registry, tracker });
  registerAnswerRoute(app, { registry, tracker });
  registerSessionListRoute(app, tracker, externalScanner, runningToolMonitor, usageMonitor, activityMonitor);
  registerSessionEventsRoute(app, tracker, externalScanner, runningToolMonitor, usageMonitor, activityMonitor);
  registerTurnRoute(app, { monitor: activityMonitor, tracker, scanner: externalScanner });
  registerSubagentConversationRoute(app, { tracker, scanner: externalScanner, reader: transcriptReader });
  registerSubagentItemContentRoute(app, { tracker, scanner: externalScanner, reader: transcriptReader });
  registerFolderRoute(app);
  registerProjectFavoriteRoute(app, projectMarks);
  registerProjectRemoveRoute(app, projectMarks);
  registerProjectMarkEventsRoute(app, projectMarks);
  registerRepositoryRoute(app, gitRunner);
  registerChangesRoutes(app, gitRunner);
  registerHistoryRoutes(app, gitRunner);
  registerPastSessionListRoute(app, { history, externalCheck, registry, tracker, names, favorites });
  registerResumeSessionRoute(app, { history, registry });
  registerPastSessionFavoriteRoute(app, { history, favorites });
  registerConversationStreamRoute(app, { scanner: externalScanner, reader: transcriptReader });
  registerItemContentRoute(app, { scanner: externalScanner, reader: transcriptReader });
  registerAttentionRoute(app, attentionMonitor);
  registerPlanUsageRoute(app, planLimitsReader);
  registerNewerVersionRoute(app, releaseCheck);
  registerInstalledVersionRoute(app, releaseCheckOptions.installedVersion);
  registerUpdateCheckRoute(app, releaseCheckOptions);
  registerProcessesRoute(app, processList);
  registerTerminateProcessRoute(app, processTerminator);

  // In dev the page comes from Vite, so dist/web may not exist yet.
  if (existsSync(webRoot)) {
    await app.register(fastifyStatic, { root: webRoot });
  }
}
