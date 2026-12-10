// Preloaded into the desktop app by e2e/desktop-windows-launch.spec.ts (`-r`): Electron lists no trays and has no getter for the
// image, tooltip and menu of a tray, so this records each tray and the last value the app sets on it, in `globalThis.trayRecord`.
const { Tray } = require('electron');

const record = { trays: [], image: undefined, tooltip: undefined, menu: undefined };
globalThis.trayRecord = record;

for (const [method, key] of [
  ['setImage', 'image'],
  ['setToolTip', 'tooltip'],
  ['setContextMenu', 'menu'],
]) {
  const original = Tray.prototype[method];
  Tray.prototype[method] = function (value, ...rest) {
    if (!record.trays.includes(this)) record.trays.push(this);
    record[key] = value;
    return original.call(this, value, ...rest);
  };
}
