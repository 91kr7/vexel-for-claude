// @vitest-environment jsdom
// Tests of plan-remote_access, batch phone-screen: PhoneLayout.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PHONE_LAYOUT_QUERY, isPhoneLayout, usePhoneLayout } from './phone-layout';
import { mount, run, unmountAll } from './settings/settings-test-support';

class FakeMedia extends EventTarget {
  constructor(public matches: boolean) {
    super();
  }
  change(matches: boolean) {
    this.matches = matches;
    this.dispatchEvent(new Event('change'));
  }
}

function fakeMedia(matches: boolean): FakeMedia {
  const media = new FakeMedia(matches);
  vi.stubGlobal('matchMedia', (query: string) => (query === PHONE_LAYOUT_QUERY ? media : new FakeMedia(false)));
  return media;
}

const Shown = () => <p>{usePhoneLayout() ? 'phone' : 'pc'}</p>;

afterEach(() => {
  unmountAll();
  vi.unstubAllGlobals();
});

describe('PhoneLayout', () => {
  // plan-remote_access/REQ-45
  it('is active up to 600 px of width and only with touch as main pointer', () => {
    expect(PHONE_LAYOUT_QUERY).toBe('(max-width: 600px) and (pointer: coarse)');
  });

  // PhoneLayout: every rule sits in one media block with the same query; a keyframe alone changes nothing on the PC
  it('keeps every phone style inside one media block with the query of the constant', () => {
    const css = readFileSync(path.join(import.meta.dirname, 'phone-layout.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    const topLevel: string[] = [];
    let depth = 0;
    let prelude = '';
    for (const char of css) {
      if (char === '{' && depth++ === 0) topLevel.push(prelude.trim());
      if (depth === 0) prelude += char;
      if (char === '}' && --depth === 0) prelude = '';
    }
    expect(topLevel.filter((rule) => !rule.startsWith('@keyframes vx-phone-'))).toEqual([`@media ${PHONE_LAYOUT_QUERY}`]);
  });

  // PhoneLayout: isPhoneLayout
  it('reads the query now, and is false where the page has no matchMedia', () => {
    const media = fakeMedia(true);
    expect(isPhoneLayout()).toBe(true);
    media.matches = false;
    expect(isPhoneLayout()).toBe(false);
    vi.stubGlobal('matchMedia', undefined);
    expect(isPhoneLayout()).toBe(false);
  });

  // PhoneLayout: usePhoneLayout
  it('renders the component again after each change, and gives false on the server', () => {
    const media = fakeMedia(false);
    const host = mount(<Shown />);
    expect(host.textContent).toBe('pc');
    run(() => media.change(true));
    expect(host.textContent).toBe('phone');
    run(() => media.change(false));
    expect(host.textContent).toBe('pc');
    media.matches = true;
    expect(renderToStaticMarkup(<Shown />)).toBe('<p>pc</p>');
  });
});
