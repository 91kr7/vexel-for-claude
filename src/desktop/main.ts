import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { app, BrowserWindow, dialog, ipcMain, Menu, MenuItem, Notification, shell, systemPreferences, Tray, type WebContents } from 'electron';
import { type AttentionSession, connectAttention } from './attention-client.js';
import { type LaunchResult, launchBackend, stopStartedBackend } from './backend-launcher.js';
import { readLoginShellEnvironment, readWindowsPathEnvironment } from './login-shell-environment.js';
import { macAppMenuTemplate } from './mac-app-menu.js';
import { nodePathSwitchValue, WINDOWS_APP_USER_MODEL_ID } from './menu-entry.js';
import { createNotificationCenterServer } from './notification-center-server.js';
import { type NotificationCommand, NotificationRules } from './notification-rules.js';
import { groupNotificationTexts, notificationTexts } from './notification-texts.js';
import { publishToNtfy } from './ntfy-publisher.js';
import { confirmQuit } from './quit-check.js';
import { sendRemoteNotification } from './remote-notifier.js';
import { RemoteRule } from './remote-rule.js';
import { parseRemoteSettings, RemoteSettingsStore } from './remote-settings-store.js';
import { SoundRule } from './sound-rule.js';
import { startupPageUrl } from './startup-page.js';
import { SystemNotifications } from './system-notifications.js';
import { menuBarIconFile, trayIconFile, trayMenuTemplate, trayTooltip, windowsTrayIconFile } from './tray-icon.js';
import { connectWindowActions } from './window-actions.js';

const rootDir = fileURLToPath(new URL('../..', import.meta.url));
const iconsDir = path.join(rootDir, 'src/desktop/icons');
const iconPath = path.join(iconsDir, 'vexel-for-claude.png');
const windowIconPath = process.platform === 'win32' ? path.join(iconsDir, 'vexel-for-claude.ico') : iconPath;
const preloadPath = fileURLToPath(new URL('desktop-bridge.cjs', import.meta.url));
const OPEN_SESSION_CHANGED_CHANNEL = 'desktop-bridge:open-session-changed';
const OPEN_SESSION_CHANNEL = 'desktop-bridge:open-session';
const PLAY_SOUND_CHANNEL = 'desktop-bridge:play-sound';
const REMOTE_SETTINGS_READ_CHANNEL = 'desktop-bridge:remote-settings-read';
const REMOTE_SETTINGS_SAVE_CHANNEL = 'desktop-bridge:remote-settings-save';
const REMOTE_TEST_CHANNEL = 'desktop-bridge:remote-test';
const TEST_MESSAGE = { title: 'Vexel for Claude', message: 'Test notification. Remote notifications reach this device.' };
const PAGE_ZOOM_ROLES = new Set(['zoomin', 'zoomout', 'resetzoom']);

let mainWindow: BrowserWindow | undefined;
let tray: Tray | undefined;
let backend: LaunchResult | undefined;
let quitRunning = false;
let quitConfirmed = false;
const notificationRules = new NotificationRules();
const soundRule = new SoundRule();
const notificationCenter =
  process.platform === 'darwin' || process.platform === 'win32'
    ? createNotificationCenterServer((options) => new Notification(options), { windows: process.platform === 'win32' })
    : undefined;
const notifications = new SystemNotifications({
  appName: 'Vexel for Claude',
  iconPath,
  ...(notificationCenter ? { connect: async () => notificationCenter } : {}),
});

function showWindow(): void {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  if (mainWindow.isMinimized()) mainWindow.restore();
  mainWindow.show();
  mainWindow.focus();
}

function isWebAddress(address: string): boolean {
  return URL.canParse(address) && ['http:', 'https:'].includes(new URL(address).protocol);
}

// The page takes Ctrl+=, Ctrl++, Ctrl+- and Ctrl+0 for the terminal text, so the menu must not zoom the page.
function withoutPageZoom(menu: Menu): Menu {
  const items = menu.items
    .filter((item) => !PAGE_ZOOM_ROLES.has(item.role?.toLowerCase() ?? ''))
    .map((item) =>
      item.submenu ? new MenuItem({ label: item.label, role: item.role, submenu: withoutPageZoom(item.submenu) }) : item,
    );
  return Menu.buildFromTemplate(items);
}

function runNotificationCommands(commands: NotificationCommand[]): void {
  for (const command of commands) {
    if (command.type === 'show') {
      const { event, replaces } = command;
      void notifications.show({ sessionId: event.sessionId, replaces, kind: event.kind, ...notificationTexts(event) });
    } else if (command.type === 'show-group') {
      const { sessionId, replaces, kind, events } = command;
      void notifications.show({ sessionId, replaces, kind, ...groupNotificationTexts(events) });
    } else {
      void notifications.close(command.sessionId);
    }
  }
}

function openNotifiedSession(sessionId: string): void {
  if (process.platform === 'darwin') app.focus({ steal: true });
  showWindow();
  // Windows keeps a focused window behind the foreground app; a short always-on-top lifts it in front.
  if (process.platform === 'win32' && mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.setAlwaysOnTop(true);
    mainWindow.focus();
    mainWindow.setAlwaysOnTop(false);
  }
  if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send(OPEN_SESSION_CHANNEL, sessionId);
}

function updateTray(sessions: readonly AttentionSession[]): void {
  if (!tray || tray.isDestroyed()) return;
  const iconFile =
    process.platform === 'darwin' ? menuBarIconFile : process.platform === 'win32' ? windowsTrayIconFile : trayIconFile;
  tray.setImage(path.join(iconsDir, iconFile(sessions.length)));
  tray.setToolTip(trayTooltip(sessions.length));
  const actions = { openWindow: showWindow, quit: () => app.quit(), openSession: openNotifiedSession };
  tray.setContextMenu(Menu.buildFromTemplate(trayMenuTemplate(actions, sessions)));
}

async function requestQuit(): Promise<void> {
  if (quitRunning) return;
  quitRunning = true;
  try {
    const readyBackend = backend?.status === 'ready' ? backend : undefined;
    if (!(await confirmQuit(readyBackend, (options) => dialog.showMessageBox(options)))) return;
    await stopStartedBackend();
    quitConfirmed = true;
    app.quit();
  } finally {
    quitRunning = false;
  }
}

// The page asks it after the user confirmed terminating the current instance: no second question.
async function quitWithoutQuestion(): Promise<void> {
  if (quitConfirmed) return;
  quitConfirmed = true;
  await stopStartedBackend();
  app.quit();
}

// Mutter's auto-maximize maximizes a frameless window when it maps; the window opens at its own size.
function undoAutoMaximize(window: BrowserWindow): void {
  const keepStartSize = () => {
    const [width, height] = window.getSize();
    if (window.isMaximized() || (width === 1280 && height === 800)) return;
    window.setSize(1280, 800);
    window.center();
  };
  const undo = () => {
    window.on('resize', keepStartSize);
    setTimeout(() => window.off('resize', keepStartSize), 1000);
    window.unmaximize();
  };
  window.once('maximize', undo);
  setTimeout(() => window.off('maximize', undo), 2000);
}

async function start(serverEnvironment?: Promise<NodeJS.ProcessEnv>): Promise<void> {
  const mac = process.platform === 'darwin';
  const windows = process.platform === 'win32';
  const applicationMenu = Menu.getApplicationMenu();
  if (mac) Menu.setApplicationMenu(Menu.buildFromTemplate(macAppMenuTemplate({ quit: () => app.quit() })));
  else if (applicationMenu) Menu.setApplicationMenu(withoutPageZoom(applicationMenu));
  tray = new Tray(windowIconPath);
  updateTray([]);
  // On Windows the context menu opens on a right click; a left click reopens the window.
  if (windows) tray.on('click', () => showWindow());
  // App-level value: a double click on a drag area maximizes or restores, whatever the system setting.
  if (mac) systemPreferences.setUserDefault('AppleActionOnDoubleClick', 'string', 'Maximize');

  const current = new BrowserWindow({
    width: 1280,
    height: 800,
    title: 'Vexel for Claude',
    icon: windowIconPath,
    backgroundColor: '#0b0b0e',
    autoHideMenuBar: true,
    frame: false,
    ...(mac ? { fullscreenable: false } : {}),
    // The thick frame keeps the Windows frame behaviours: resize from every edge, Snap, shadow.
    ...(windows ? { thickFrame: true, resizable: true, maximizable: true } : {}),
    webPreferences: { preload: preloadPath },
  });
  mainWindow = current;
  // Windows does not maximize a new window by itself: a Win+Up right after the launch must stay.
  if (!windows) undoAutoMaximize(current);
  current.webContents.setWindowOpenHandler(({ url }) => {
    if (isWebAddress(url)) void shell.openExternal(url);
    return { action: 'deny' };
  });
  const updateWindowFocus = () =>
    runNotificationCommands(
      notificationRules.setWindowFocused(current.isFocused() && current.isVisible() && !current.isMinimized()),
    );
  current.on('focus', updateWindowFocus).on('blur', updateWindowFocus).on('hide', updateWindowFocus).on('minimize', updateWindowFocus);
  ipcMain.on(OPEN_SESSION_CHANGED_CHANNEL, (event, sessionId: unknown) => {
    if (current.isDestroyed() || event.sender !== current.webContents) return;
    if (typeof sessionId === 'string' || sessionId === null) runNotificationCommands(notificationRules.setOpenSession(sessionId));
  });
  const remoteSettings = new RemoteSettingsStore(path.join(app.getPath('userData'), 'remote-notifications.json'));
  const fromWindow = (sender: WebContents) => !current.isDestroyed() && sender === current.webContents;
  ipcMain.handle(REMOTE_SETTINGS_READ_CHANNEL, (event) => (fromWindow(event.sender) ? remoteSettings.read() : undefined));
  ipcMain.handle(REMOTE_SETTINGS_SAVE_CHANNEL, async (event, value: unknown) => {
    const settings = parseRemoteSettings(value);
    if (fromWindow(event.sender) && settings) await remoteSettings.save(settings);
  });
  ipcMain.handle(REMOTE_TEST_CHANNEL, async (event) => {
    if (!fromWindow(event.sender)) return undefined;
    const { topicUrl, token } = await remoteSettings.read();
    return publishToNtfy({ topicUrl, token }, TEST_MESSAGE);
  });
  const remoteRule = new RemoteRule({
    onSend: (send) => void sendRemoteNotification(send, { settings: remoteSettings, publish: publishToNtfy }),
  });
  connectWindowActions(current, ipcMain, () => void quitWithoutQuestion());
  notifications.onClick(openNotifiedSession);
  notifications.onClosed((sessionId) => notificationRules.notificationClosed(sessionId));
  current.on('close', (event) => {
    if (quitConfirmed) return;
    event.preventDefault();
    current.hide();
  });
  await current.loadURL(startupPageUrl({ kind: 'loading' }));

  // The Start menu shortcut gives the Node path as a switch: a shortcut cannot set environment variables.
  const nodePath = process.platform === 'win32' ? nodePathSwitchValue(process.argv) : undefined;
  const result = await launchBackend({
    rootDir,
    logFile: path.join(app.getPath('logs'), 'backend.log'),
    env: await serverEnvironment,
    ...(nodePath ? { nodePath } : {}),
  });
  backend = result;
  if (current.isDestroyed() || quitRunning || quitConfirmed) return;
  if (result.status === 'ready') {
    connectAttention(result.origin, {
      onEvent: (event) => {
        remoteRule.receiveEvent(event);
        if (soundRule.receiveEvent(event) && !current.isDestroyed()) current.webContents.send(PLAY_SOUND_CHANNEL);
        runNotificationCommands(notificationRules.receiveEvent(event));
      },
      onNeedsInput: (sessions) => {
        remoteRule.receiveNeedsInput(sessions);
        updateTray(sessions);
        runNotificationCommands(notificationRules.receiveNeedsInput(sessions));
      },
    });
    await current.loadURL(`${result.origin}/`);
  } else {
    await current.loadURL(startupPageUrl({ kind: 'error', outputLines: result.outputLines }));
  }
}

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  // A Mac app opened from the Dock or Spotlight gets no shell PATH: the backend takes the login shell's environment.
  // On Windows the app may hold an old PATH: the backend takes the one a new terminal gets.
  const serverEnvironment =
    process.platform === 'darwin' ? readLoginShellEnvironment() : process.platform === 'win32' ? readWindowsPathEnvironment() : undefined;
  // The AppUserModelID of the Start menu shortcut: the taskbar groups the window under it, with its name and icon.
  if (process.platform === 'win32') app.setAppUserModelId(WINDOWS_APP_USER_MODEL_ID);
  app.on('second-instance', showWindow);
  app.on('activate', showWindow);
  app.on('before-quit', (event) => {
    if (quitConfirmed) return;
    event.preventDefault();
    void requestQuit();
  });
  void app.whenReady().then(() => start(serverEnvironment));
}
