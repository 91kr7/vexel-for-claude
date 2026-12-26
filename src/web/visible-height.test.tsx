// @vitest-environment jsdom
// Tests of plan-remote_access, batch phone-screen: VisibleHeight.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mount, rerenderLast, run, unmountAll } from './settings/settings-test-support';
import { useVisibleHeight } from './visible-height';

const PAGE_HEIGHT = 800;
const root = document.documentElement;

class FakeViewport extends EventTarget {
  height = PAGE_HEIGHT;
  scale = 1;
  offsetTop = 0;
  change(values: Partial<Pick<FakeViewport, 'height' | 'scale' | 'offsetTop'>>, type = 'resize') {
    Object.assign(this, values);
    run(() => this.dispatchEvent(new Event(type)));
  }
}

let viewport: FakeViewport;
let meta: HTMLMetaElement;
const scrollTo = vi.fn();

function Page({ active }: { active: boolean }) {
  useVisibleHeight(active);
  return <input />;
}

const height = () => root.style.getPropertyValue('--visible-height');
const keyboard = () => root.hasAttribute('data-keyboard');

beforeEach(() => {
  viewport = new FakeViewport();
  vi.stubGlobal('visualViewport', viewport);
  vi.stubGlobal('scrollTo', scrollTo.mockClear());
  Object.defineProperty(root, 'clientHeight', { configurable: true, value: PAGE_HEIGHT });
  meta = document.createElement('meta');
  meta.name = 'viewport';
  meta.content = 'width=device-width, initial-scale=1.0, user-scalable=no';
  document.head.append(meta);
});

afterEach(() => {
  unmountAll();
  meta.remove();
  vi.unstubAllGlobals();
  Reflect.deleteProperty(root, 'clientHeight');
});

describe('VisibleHeight', () => {
  // plan-remote_access/REQ-42
  it('follows the visual viewport in whole px while the keyboard opens and closes', () => {
    mount(<Page active />);
    expect(height()).toBe('800px');
    viewport.change({ height: 463.6 });
    expect(height()).toBe('464px');
    expect(keyboard()).toBe(true);
    viewport.change({ height: PAGE_HEIGHT });
    expect(height()).toBe('800px');
    expect(keyboard()).toBe(false);
  });

  // VisibleHeight: more than 120 px under the page height
  it('marks the keyboard only past 120 px, so a browser bar is not a keyboard', () => {
    mount(<Page active />);
    viewport.change({ height: PAGE_HEIGHT - 120 });
    expect(keyboard()).toBe(false);
    viewport.change({ height: PAGE_HEIGHT - 121 });
    expect(keyboard()).toBe(true);
  });

  // VisibleHeight: a focused input scrolls into view
  it('scrolls the focused field into view after a change of the height', () => {
    const field = mount(<Page active />).querySelector('input')!;
    field.scrollIntoView = vi.fn();
    viewport.change({ height: 500 });
    expect(field.scrollIntoView).not.toHaveBeenCalled();
    field.focus();
    viewport.change({ height: 450 });
    expect(field.scrollIntoView).toHaveBeenCalledTimes(1);
  });

  // VisibleHeight: the page goes back to its top
  it('puts the page back to its top when the browser moves it, but not during a zoom by hand', () => {
    mount(<Page active />);
    viewport.change({ offsetTop: 200 }, 'scroll');
    expect(scrollTo).toHaveBeenCalledWith(0, 0);
    scrollTo.mockClear();
    viewport.change({ scale: 2, height: PAGE_HEIGHT / 2 });
    expect(scrollTo).not.toHaveBeenCalled();
    expect(height()).toBe('800px');
    expect(keyboard()).toBe(false);
  });

  // VisibleHeight: the viewport meta, and the clean up; plan-unified_ui/REQ-97: the refusal of the zoom stays
  it('sets viewport-fit=cover while active, and leaves nothing on the page after', () => {
    const first = meta.content;
    mount(<Page active />);
    expect(meta.content).toContain('viewport-fit=cover');
    expect(meta.content).toContain('user-scalable=no');
    viewport.change({ height: 400 });
    rerenderLast(<Page active={false} />);
    expect(meta.content).toBe(first);
    expect(height()).toBe('');
    expect(keyboard()).toBe(false);
    viewport.change({ height: 300 });
    expect(height()).toBe('');
  });

  // plan-remote_access/REQ-45
  it('changes nothing while not active or with no visual viewport', () => {
    const first = meta.content;
    mount(<Page active={false} />);
    viewport.change({ height: 400 });
    expect([height(), keyboard(), meta.content]).toEqual(['', false, first]);
    unmountAll();
    vi.stubGlobal('visualViewport', undefined);
    mount(<Page active />);
    expect([height(), keyboard()]).toEqual(['', false]);
  });
});
