// Tests of plan-remote_access, batch remote-access-settings: RemoteAccessClient spec.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { loadRemoteAccess, saveRemoteAccess, switchRemoteAccess } from './remote-access-client';

const VIEW = { enabled: false, port: 8443, username: 'anna', passwordSet: true, publicAddress: 'a.example', missing: [], status: 'off' };
const VALUES = { port: '8443', username: 'anna', password: 'typed password', publicAddress: 'a.example' };

afterEach(() => {
  vi.unstubAllGlobals();
});

function answer(status: number, body: unknown) {
  const fetcher = vi.fn((_url: string, _init?: RequestInit) => Promise.resolve(new Response(typeof body === 'string' ? body : JSON.stringify(body), { status })));
  vi.stubGlobal('fetch', fetcher);
  return fetcher;
}

const calls = {
  load: () => loadRemoteAccess(),
  save: () => saveRemoteAccess(VALUES),
  switch: () => switchRemoteAccess(true),
};

describe('RemoteAccessClient', () => {
  it.each([
    VIEW,
    { ...VIEW, port: null, username: '', passwordSet: false, publicAddress: '', missing: ['port', 'username', 'password', 'publicAddress'] },
    { ...VIEW, enabled: true, status: 'active', address: 'https://a.example:8443' },
    { ...VIEW, enabled: true, status: 'not_active', reason: 'Port 8443 is already in use.' },
  ])('loads the settings %j', async (view) => {
    const fetcher = answer(200, view);
    expect(await loadRemoteAccess()).toEqual({ status: 'loaded', settings: view });
    expect(fetcher.mock.calls[0]?.[0]).toBe('/api/remote-access/settings');
  });

  // plan-remote_access/REQ-4
  it.each([
    ['save', VALUES],
    ['switch', { enabled: true }],
  ] as const)('%s sends its body with PUT and gives the saved settings, or the reasons', async (name, body) => {
    const fetcher = answer(200, VIEW);
    expect(await calls[name]()).toEqual({ status: 'saved', settings: VIEW });
    const [url, init] = fetcher.mock.calls[0]!;
    expect(url).toBe('/api/remote-access/settings');
    expect(init?.method).toBe('PUT');
    expect(JSON.parse(String(init?.body))).toEqual(body);
    answer(422, { error: 'invalid_values', reasons: { port: 'Enter a port.' } });
    expect(await calls[name]()).toEqual({ status: 'refused', reasons: { port: 'Enter a port.' } });
  });

  it.each(['load', 'save', 'switch'] as const)('%s gives "failed" for a network error, another status or a malformed answer', async (name) => {
    vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new TypeError('offline'))));
    expect(await calls[name]()).toEqual({ status: 'failed' });
    for (const [status, body] of [
      [500, { error: 'save_failed' }],
      [400, { error: 'invalid_body' }],
      [403, { error: 'forbidden' }],
      [200, 'not json'],
      [200, null],
      [200, {}],
      [200, { ...VIEW, status: 'other' }],
      [200, { ...VIEW, status: 'active' }],
    ] as const) {
      answer(status, body);
      expect(await calls[name](), `${status} ${JSON.stringify(body)}`).toEqual({ status: 'failed' });
    }
  });

  it.each(['save', 'switch'] as const)('%s gives "failed" for a malformed refusal', async (name) => {
    for (const body of ['not json', 'null', '{}']) {
      answer(422, body);
      expect(await calls[name](), body).toEqual({ status: 'failed' });
    }
  });
});
