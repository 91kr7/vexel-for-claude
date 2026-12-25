// @vitest-environment jsdom
// Tests of plan-android_install, batch use-without-browser-bars: UnfinishedLayout spec.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { unfinishedLayout } from './unfinished-layout';

let frames: FrameRequestCallback[];
const start = { width: window.innerWidth, height: window.innerHeight };

/** The window has a new size, and its `resize` event has not come yet. */
function newSize(width: number, height: number): void {
  Object.assign(window, { innerWidth: width, innerHeight: height });
}

beforeEach(() => {
  frames = [];
  vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => frames.push(callback));
});

afterEach(() => {
  newSize(start.width, start.height);
  window.dispatchEvent(new Event('resize'));
  vi.unstubAllGlobals();
});

describe('unfinishedLayout', () => {
  // plan-android_install/REQ-5
  it('gives nothing to wait for while the window keeps its size', () => {
    expect(unfinishedLayout()).toBeUndefined();
  });

  // plan-android_install/REQ-5: a phone that rotates
  it.each([
    ['width', 844, start.height],
    ['height', start.width, 390],
  ])('waits for the next frame after a new %s with no resize event', async (_name, width, height) => {
    newSize(width, height);
    const ended = vi.fn();
    void unfinishedLayout()!.then(ended);
    await Promise.resolve();
    expect(ended).not.toHaveBeenCalled();
    frames[0]!(0);
    await Promise.resolve();
    expect(ended).toHaveBeenCalledTimes(1);
    expect(unfinishedLayout(), 'never more than one frame').toBeUndefined();
  });

  // spec UnfinishedLayout: the components already have the window size
  it('gives nothing to wait for after the resize event', () => {
    newSize(844, 390);
    window.dispatchEvent(new Event('resize'));
    expect(unfinishedLayout()).toBeUndefined();
  });
});
