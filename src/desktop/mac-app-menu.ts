import type { MenuItemConstructorOptions } from 'electron';

export interface MacAppMenuActions {
  quit: () => void;
}

export function macAppMenuTemplate(actions: MacAppMenuActions): MenuItemConstructorOptions[] {
  return [
    {
      label: 'Vexel for Claude',
      submenu: [
        { role: 'about', label: 'About Vexel for Claude' },
        { type: 'separator' },
        { role: 'services' },
        { type: 'separator' },
        { role: 'hide', label: 'Hide Vexel for Claude' },
        { role: 'hideOthers' },
        { role: 'unhide' },
        { type: 'separator' },
        { label: 'Quit Vexel for Claude', accelerator: 'Command+Q', click: () => actions.quit() },
      ],
    },
    { role: 'editMenu' },
    {
      label: 'View',
      submenu: [{ role: 'reload' }, { role: 'forceReload' }, { role: 'toggleDevTools' }],
    },
    {
      label: 'Window',
      submenu: [
        { role: 'minimize' },
        { role: 'close', label: 'Close' },
      ],
    },
  ];
}
