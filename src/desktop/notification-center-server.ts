import type { NotificationServer } from './system-notifications.js';

export interface CenterNotificationOptions {
  title: string;
  body: string;
  silent: boolean;
}

export interface CenterNotification {
  on(event: 'show' | 'click' | 'close', listener: () => void): unknown;
  on(event: 'failed', listener: (event: unknown, error: string) => void): unknown;
  show(): void;
  close(): void;
}

export type CreateCenterNotification = (options: CenterNotificationOptions) => CenterNotification;

const REPLY_TIMEOUT_MS = 5_000;
const DEFAULT_ACTION = 'default';

export function createNotificationCenterServer(createNotification: CreateCenterNotification): NotificationServer {
  const notifications = new Map<number, CenterNotification>();
  let lastId = 0;
  let onAction: (id: number, actionKey: string) => void = () => {};
  let onClosed: (id: number) => void = () => {};

  const forget = (id: number): CenterNotification | undefined => {
    const notification = notifications.get(id);
    notifications.delete(id);
    return notification;
  };

  const showNotification = (notification: CenterNotification): Promise<void> =>
    new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => {
        notification.close();
        reject(new Error('No reply from Notification Center.'));
      }, REPLY_TIMEOUT_MS);
      notification.on('show', () => {
        clearTimeout(timer);
        resolve();
      });
      notification.on('failed', (_event, error) => {
        clearTimeout(timer);
        reject(new Error(error));
      });
      notification.show();
    });

  return {
    async capabilities() {
      return [];
    },
    async notify({ replacesId, summary, body }) {
      const notification = createNotification({ title: summary, body, silent: true });
      const id = ++lastId;
      notification.on('click', () => {
        if (!notifications.has(id)) return;
        onAction(id, DEFAULT_ACTION);
        if (forget(id)) onClosed(id);
      });
      notification.on('close', () => {
        if (forget(id)) onClosed(id);
      });
      await showNotification(notification);
      notifications.set(id, notification);
      forget(replacesId)?.close();
      return id;
    },
    async closeNotification(id) {
      forget(id)?.close();
    },
    onActionInvoked(listener) {
      onAction = listener;
    },
    onNotificationClosed(listener) {
      onClosed = listener;
    },
    disconnect() {},
  };
}
