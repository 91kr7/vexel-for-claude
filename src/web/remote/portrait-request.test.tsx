// @vitest-environment jsdom
// Tests of plan-unified_ui, batch phone-app: PortraitRequest spec (REQ-17, REQ-96).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mount, rerenderLast, unmountAll } from '../settings/settings-test-support';
import { usePortraitRequest } from './portrait-request';

const refusals: unknown[] = [];
const onRefusal = (reason: unknown) => refusals.push(reason);

function Page({ installedApp }: { installedApp: boolean }) {
  usePortraitRequest(installedApp);
  return null;
}

/** Longer than the time in which Node reports a promise that nobody handles. */
const settle = () => new Promise((resolve) => setTimeout(resolve, 20));
const giveOrientation = (orientation: unknown) => Object.defineProperty(window.screen, 'orientation', { configurable: true, value: orientation });

beforeEach(() => {
  refusals.length = 0;
  process.on('unhandledRejection', onRefusal);
});

afterEach(() => {
  unmountAll();
  process.off('unhandledRejection', onRefusal);
  Reflect.deleteProperty(window.screen, 'orientation');
});

describe('PortraitRequest', () => {
  it('asks for portrait once when the page becomes the installed app, and never in a browser page', async () => {
    const lock = vi.fn().mockResolvedValue(undefined);
    giveOrientation({ lock });
    mount(<Page installedApp={false} />);
    await settle();
    expect(lock).not.toHaveBeenCalled();
    rerenderLast(<Page installedApp />);
    rerenderLast(<Page installedApp />);
    await settle();
    expect(lock.mock.calls).toEqual([['portrait']]);
  });

  it.each<[string, unknown]>([
    ['the browser refuses the lock', { lock: () => Promise.reject(new DOMException('Refused', 'NotSupportedError')) }],
    ['the lock throws at once', { lock: () => { throw new DOMException('Refused', 'SecurityError'); } }],
    ['the browser has no lock', {}],
    ['the browser has no orientation', undefined],
  ])('gives no error when %s', async (_name, orientation) => {
    giveOrientation(orientation);
    expect(() => mount(<Page installedApp />)).not.toThrow();
    await settle();
    expect(refusals).toEqual([]);
  });
});
