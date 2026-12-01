import type { BrowserWindow, IpcMain, IpcMainEvent, IpcMainInvokeEvent } from 'electron';

export const WINDOW_CLOSE_CHANNEL = 'desktop-bridge:window-close';
export const WINDOW_MINIMIZE_CHANNEL = 'desktop-bridge:window-minimize';
export const WINDOW_TOGGLE_MAXIMIZE_CHANNEL = 'desktop-bridge:window-toggle-maximize';
export const WINDOW_IS_MAXIMIZED_CHANNEL = 'desktop-bridge:window-is-maximized';
export const WINDOW_MAXIMIZED_CHANNEL = 'desktop-bridge:window-maximized';
export const APP_QUIT_CHANNEL = 'desktop-bridge:app-quit';

type WindowIpc = Pick<IpcMain, 'on' | 'handle'>;

export function connectWindowActions(
  window: BrowserWindow,
  ipc: WindowIpc,
  quitApp: () => void = () => {},
  platform: NodeJS.Platform = process.platform,
): void {
  const fromWindow = (event: IpcMainEvent | IpcMainInvokeEvent) => !window.isDestroyed() && event.sender === window.webContents;

  ipc.on(WINDOW_CLOSE_CHANNEL, (event) => {
    if (fromWindow(event)) window.close();
  });
  ipc.on(WINDOW_MINIMIZE_CHANNEL, (event) => {
    if (fromWindow(event)) window.minimize();
  });
  ipc.on(WINDOW_TOGGLE_MAXIMIZE_CHANNEL, (event) => {
    if (!fromWindow(event)) return;
    if (window.isMaximized()) window.unmaximize();
    else window.maximize();
  });
  ipc.on(APP_QUIT_CHANNEL, (event) => {
    if (fromWindow(event)) quitApp();
  });
  ipc.handle(WINDOW_IS_MAXIMIZED_CHANNEL, (event) => fromWindow(event) && window.isMaximized());

  let lastSent = window.isMaximized();
  const sendMaximized = () => {
    if (window.isDestroyed()) return;
    lastSent = window.isMaximized();
    window.webContents.send(WINDOW_MAXIMIZED_CHANNEL, lastSent);
  };
  window.on('maximize', sendMaximized).on('unmaximize', sendMaximized);

  // macOS zoom does not always emit maximize and unmaximize with the final state.
  if (platform === 'darwin') {
    window.on('resize', () => {
      if (!window.isDestroyed() && window.isMaximized() !== lastSent) sendMaximized();
    });
  }
}
