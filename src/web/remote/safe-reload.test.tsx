// @vitest-environment jsdom
// Tests of plan-android_install, batch use-without-browser-bars: useSafeReload, ReloadButton and UnreachableMessage specs.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mount, run, unmountAll } from '../settings/settings-test-support';
import { useInstalledAppRule } from './installed-app';
import { useReachCheck } from './reach-check';
import { ReloadButton } from './ReloadButton';
import { UnreachableMessage } from './UnreachableMessage';

let installed: boolean;
let requests: { resolve: (response: Response) => void; reject: (error: unknown) => void }[];
const reload = vi.fn();

function Page() {
  const active = useInstalledAppRule('remote');
  const unreachable = useReachCheck(active);
  return (
    <>
      <input />
      <ReloadButton className="theme-switch" />
      {unreachable && <UnreachableMessage />}
    </>
  );
}

const reloadButton = () => document.querySelector<HTMLButtonElement>('button[aria-label="Reload"]');
const message = () => document.querySelector<HTMLDialogElement>('dialog[role="alertdialog"]');
const tryAgain = () => [...message()!.querySelectorAll('button')].find((button) => button.textContent!.includes('Try Again'))!;
const busy = (button: Element) => [button.getAttribute('aria-busy'), button.getAttribute('aria-disabled')];
const settle = async () => {
  await vi.advanceTimersByTimeAsync(0);
  run(() => undefined);
};
const answers = async () => {
  requests.at(-1)!.resolve(new Response('{}', { status: 401 }));
  await settle();
};
const fails = async () => {
  requests.at(-1)!.reject(new TypeError('Failed to fetch'));
  await settle();
};
const press = (button: HTMLElement) => run(() => button.click());

/** The page after its first check, which the PC answered. */
async function open(): Promise<void> {
  mount(<Page />);
  await answers();
}

beforeEach(() => {
  vi.useFakeTimers();
  installed = true;
  requests = [];
  reload.mockReset();
  vi.stubGlobal('matchMedia', () => Object.assign(new EventTarget(), { matches: installed }));
  vi.stubGlobal('location', { reload });
  vi.stubGlobal('fetch', () => new Promise<Response>((resolve, reject) => requests.push({ resolve, reject })));
  // jsdom may have no modal dialogs.
  Object.assign(HTMLDialogElement.prototype, {
    showModal(this: HTMLDialogElement) {
      this.setAttribute('open', '');
    },
    close(this: HTMLDialogElement) {
      this.removeAttribute('open');
    },
  });
});

afterEach(() => {
  unmountAll();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('ReloadButton', () => {
  // plan-android_install: decision "Where the new controls appear"
  it('shows nothing outside the installed app', () => {
    installed = false;
    mount(<Page />);
    expect(reloadButton()).toBeNull();
  });

  // plan-android_install/REQ-12: decision "Try Again" and the reload button
  it('loads the page again only after the PC answered, and stays busy until then', async () => {
    await open();
    press(reloadButton()!);
    expect(busy(reloadButton()!)).toEqual(['true', 'true']);
    press(reloadButton()!);
    expect(requests).toHaveLength(2);
    expect(reload).not.toHaveBeenCalled();
    await answers();
    expect(reload).toHaveBeenCalledTimes(1);
    expect(busy(reloadButton()!), 'busy until the page goes').toEqual(['true', 'true']);
  });

  // plan-android_install/REQ-15: one failed check is enough
  it('shows the message after one failed check, and loads nothing', async () => {
    await open();
    press(reloadButton()!);
    await fails();
    expect(message()).not.toBeNull();
    expect(message()!.open).toBe(true);
    expect(reload).not.toHaveBeenCalled();
    expect(busy(reloadButton()!)).toEqual([null, null]);
  });

  // spec ReloadButton: a press does not take the focus from the terminal
  it('keeps the focus where it is at a press', async () => {
    await open();
    const pressed = new MouseEvent('mousedown', { bubbles: true, cancelable: true });
    reloadButton()!.dispatchEvent(pressed);
    expect(pressed.defaultPrevented).toBe(true);
  });
});

describe('UnreachableMessage', () => {
  async function openMessage(): Promise<void> {
    await open();
    press(reloadButton()!);
    await fails();
  }

  // plan-android_install/REQ-14
  it('is named by its text, and offers "Try Again"', async () => {
    await openMessage();
    const name = document.getElementById(message()!.getAttribute('aria-labelledby')!)!;
    expect(name.textContent).toBe('Cannot reach the PC.');
    expect(tryAgain()).toBeDefined();
  });

  // plan-android_install/REQ-15
  it('stays when the PC still does not answer', async () => {
    await openMessage();
    press(tryAgain());
    expect(busy(tryAgain())).toEqual(['true', 'true']);
    press(tryAgain());
    expect(requests).toHaveLength(3);
    await fails();
    expect(message()!.open).toBe(true);
    expect(busy(tryAgain())).toEqual([null, null]);
    expect(reload).not.toHaveBeenCalled();
  });

  // plan-android_install/REQ-16
  it('loads the page again when the PC answers', async () => {
    await openMessage();
    press(tryAgain());
    await answers();
    expect(reload).toHaveBeenCalledTimes(1);
  });

  // spec UnreachableMessage: Esc and the back gesture of Android do not close it
  it('refuses to close, and opens again when the browser closes it', async () => {
    await openMessage();
    const cancel = new Event('cancel', { cancelable: true });
    run(() => message()!.dispatchEvent(cancel));
    expect(cancel.defaultPrevented).toBe(true);
    message()!.close();
    run(() => message()!.dispatchEvent(new Event('close')));
    expect(message()!.open).toBe(true);
  });
});
