// Preloaded into the desktop app by e2e/desktop-windows-launch.spec.ts (`-r`), with the tray recorder. No toast reaches the desktop:
// `show` records the notification and answers `show` (or `failed` when `nextFailure` is set), and `close` only records the close.
// It also records the always-on-top and focus calls of the windows, in order.
require('./windows-tray-recorder.cjs');
const { BrowserWindow, Notification } = require('electron');

const record = { notifications: [], windowCalls: [], nextFailure: undefined };
globalThis.notificationRecord = record;

Notification.prototype.show = function () {
  if (!record.notifications.includes(this)) record.notifications.push(this);
  this.e2eClosed = false;
  const failure = record.nextFailure;
  setImmediate(() => (failure === undefined ? this.emit('show', {}) : this.emit('failed', {}, failure)));
};

Notification.prototype.close = function () {
  this.e2eClosed = true;
};

for (const method of ['setAlwaysOnTop', 'focus']) {
  const original = BrowserWindow.prototype[method];
  BrowserWindow.prototype[method] = function (...args) {
    record.windowCalls.push(method === 'setAlwaysOnTop' ? `setAlwaysOnTop(${args[0]})` : 'focus');
    return original.apply(this, args);
  };
}
