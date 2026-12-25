// @vitest-environment jsdom
// Tests of plan-android_install, batch use-without-browser-bars: InstalledApp spec.
import { readFileSync } from 'node:fs';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mount, rerenderLast, run, unmountAll } from '../settings/settings-test-support';
import type { AccessKind } from './access-kind';
import { INSTALLED_APP_QUERY, isInstalledApp, useInstalledApp, useInstalledAppRule } from './installed-app';

class FakeMedia extends EventTarget {
  matches = true;
  change(matches: boolean) {
    this.matches = matches;
    run(() => this.dispatchEvent(new Event('change')));
  }
}

let media: FakeMedia;

function Reader() {
  return <output>{String(useInstalledApp())}</output>;
}

function Page({ kind }: { kind: AccessKind | null }) {
  const installed = useInstalledAppRule(kind);
  return (
    <>
      <b>{String(installed)}</b>
      <Reader />
    </>
  );
}

const marked = () => document.documentElement.hasAttribute('data-installed-app');

function expectRule(host: HTMLElement, value: boolean): void {
  const shown = [host.querySelector('b')!.textContent, host.querySelector('output')!.textContent];
  expect([...shown, isInstalledApp(), marked()]).toEqual([String(value), String(value), value, value]);
}

beforeEach(() => {
  media = new FakeMedia();
  vi.stubGlobal('matchMedia', (query: string) => (query === INSTALLED_APP_QUERY ? media : Object.assign(new FakeMedia(), { matches: false })));
});

afterEach(() => {
  unmountAll();
  vi.unstubAllGlobals();
});

describe('InstalledApp', () => {
  // spec InstalledApp: `null` counts as not local, so the rule works while the PC does not answer
  it.each([['remote' as const], [null]])('is true in the installed app with the kind %s', (kind) => {
    expectRule(mount(<Page kind={kind} />), true);
  });

  // plan-android_install: decision "Where the new controls appear"
  it('is false for the local client', () => {
    expectRule(mount(<Page kind="local" />), false);
  });

  // plan-android_install: decision "Where the new controls appear"
  it('is false in a browser tab', () => {
    media.matches = false;
    expectRule(mount(<Page kind="remote" />), false);
  });

  // spec InstalledApp: it follows each change of the window and of the kind
  it('follows the window and the kind', () => {
    const host = mount(<Page kind={null} />);
    media.change(false);
    expectRule(host, false);
    media.change(true);
    expectRule(host, true);
    rerenderLast(<Page kind="local" />);
    expectRule(host, false);
    rerenderLast(<Page kind="remote" />);
    expectRule(host, true);
  });

  // spec InstalledApp: no AppLayout on the page → false
  it('ends with the page', () => {
    mount(<Page kind="remote" />);
    unmountAll();
    expect([isInstalledApp(), marked()]).toEqual([false, false]);
  });

  // spec InstalledApp: no `matchMedia`, and a server render → false
  it('is false with no matchMedia, and in a server render', () => {
    vi.stubGlobal('matchMedia', undefined);
    expectRule(mount(<Page kind="remote" />), false);
    expect(renderToStaticMarkup(<Reader />)).toBe('<output>false</output>');
  });

  // spec InstalledApp: the login page writes the same query in its script and in its style
  it.each(['login.js', 'login.css'])('has the same query as %s', (file) => {
    expect(readFileSync(`src/server/remote/login-page/${file}`, 'utf8')).toContain(INSTALLED_APP_QUERY);
  });
});
