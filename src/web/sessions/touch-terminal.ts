import { isPhoneLayout } from '../phone-layout';
import { isInstalledApp } from '../remote/installed-app';

/** Whether the terminal is used by touch, with an on-screen keyboard: the phone layout, and the installed app at every width. */
export function isTouchTerminal(): boolean {
  return isPhoneLayout() || isInstalledApp();
}
