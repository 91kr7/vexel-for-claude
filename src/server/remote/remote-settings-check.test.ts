// Tests of plan-remote_access, batches remote-access-settings and public-port: RemoteSettingsCheck spec.
import { describe, expect, it } from 'vitest';
import { type RemoteSettingsInput, checkRemoteSettings } from './remote-settings-check.js';
import { PASSWORD, VALID } from './remote-test-support.js';

const check = (change: Partial<RemoteSettingsInput> = {}, passwordSaved = false) =>
  checkRemoteSettings({ ...VALID, ...change }, { localPort: 4001, passwordSaved });
const reasonsOf = (change: Partial<RemoteSettingsInput>, passwordSaved = false) => {
  const result = check(change, passwordSaved);
  return result.ok ? {} : result.reasons;
};

const PORT_RANGE = 'The port must be a whole number from 1 to 65535.';
const BAD_ADDRESS = 'The public address must be an IP address or a domain name, without "https://", port or path.';

describe('RemoteSettingsCheck', () => {
  // plan-remote_access/REQ-3
  it('accepts the four valid values, with the port as a number', () => {
    expect(check()).toEqual({ ok: true, values: { port: 8443, username: 'anna', password: PASSWORD, publicAddress: 'vexel.example.com' } });
  });

  // plan-remote_access/REQ-4: one reason for each missing value
  it('gives one reason for each empty field', () => {
    expect(check({ port: '', username: '', password: '', publicAddress: '' })).toEqual({
      ok: false,
      reasons: {
        port: 'Enter a port.',
        username: 'Enter a username.',
        password: 'Enter a password.',
        publicAddress: 'Enter the public address.',
      },
    });
  });

  // plan-remote_access/REQ-4: only the wrong field has a reason
  it.each([
    ['port', '0', PORT_RANGE],
    ['port', '65536', PORT_RANGE],
    ['port', '-1', PORT_RANGE],
    ['port', '80.5', PORT_RANGE],
    ['port', '1e3', PORT_RANGE],
    ['port', '0x50', PORT_RANGE],
    ['port', 'https', PORT_RANGE],
    ['port', '4001', 'Vexel already uses port 4001 on this PC. Choose another port.'],
    ['username', 'u'.repeat(101), 'The username can have at most 100 characters.'],
    ['password', 'p'.repeat(129), 'The password can have at most 128 characters.'],
  ] as const)('refuses the %s "%s"', (field, value, reason) => {
    expect(reasonsOf({ [field]: value })).toEqual({ [field]: reason });
  });

  // plan-remote_access/REQ-5, REQ-17: the reason does not repeat the password
  it('refuses a password of 11 characters, says why and does not repeat it', () => {
    const reasons = reasonsOf({ password: 'Zq8!Zq8!Zq8' });
    expect(reasons).toEqual({ password: 'The password must have at least 12 characters.' });
    expect(JSON.stringify(reasons)).not.toContain('Zq8!');
  });

  it.each(['1', '65535', ' 8443 '])('accepts the port "%s"', (port) => {
    expect(check({ port })).toMatchObject({ ok: true, values: { port: Number(port) } });
  });

  // spec RemoteSettingsCheck: the limits count Unicode code points, the password after NFC
  it('counts code points at the limits of the username and the password', () => {
    expect(reasonsOf({ username: '😀'.repeat(100) })).toEqual({});
    expect(reasonsOf({ username: '😀'.repeat(101) })).toHaveProperty('username');
    for (const password of ['p'.repeat(12), 'p'.repeat(128), '😀'.repeat(12), '😀'.repeat(128)]) expect(reasonsOf({ password })).toEqual({});
    expect(reasonsOf({ password: '😀'.repeat(11) })).toHaveProperty('password');
    expect(reasonsOf({ password: 'e\u0301'.repeat(11) })).toHaveProperty('password');
    expect(reasonsOf({ password: 'e\u0301'.repeat(128) })).toEqual({});
  });

  // spec RemoteSettingsCheck: the username and the password are kept as typed
  it('keeps the spaces of the username and the password', () => {
    expect(check({ username: ' anna b ', password: '  spaces inside  ' })).toMatchObject({
      ok: true,
      values: { username: ' anna b ', password: '  spaces inside  ' },
    });
  });

  // spec RemoteSettingsCheck: an empty password keeps the saved one
  it('accepts an empty password when one is saved, and gives no password back', () => {
    const result = check({ password: '' }, true);
    expect(result).toEqual({ ok: true, values: { port: 8443, username: 'anna', publicAddress: 'vexel.example.com' } });
    expect(reasonsOf({ password: 'short' }, true)).toHaveProperty('password');
  });

  // plan-remote_access/REQ-48: 4001 is the port of the local listener, 8443 the port
  it.each(['1', '65535', ' 50443 ', '4001', '8443'])('accepts the public port "%s"', (publicPort) => {
    expect(check({ publicPort })).toMatchObject({ ok: true, values: { port: 8443, publicPort: Number(publicPort) } });
  });

  // plan-remote_access/REQ-48
  it.each(['0', '65536', '70000', '-1', '80.5', '1e3', '0x50', 'https', '50 443', '+443'])('refuses the public port "%s"', (publicPort) => {
    expect(reasonsOf({ publicPort })).toEqual({ publicPort: 'The public port must be a whole number from 1 to 65535.' });
  });

  // plan-remote_access/REQ-47: an empty text clears the value, an absent one says nothing
  it('accepts an empty public port, and tells it from an absent one', () => {
    for (const publicPort of ['', '  ']) {
      const result = check({ publicPort });
      expect(result.ok && Object.entries(result.values)).toContainEqual(['publicPort', undefined]);
    }
    const absent = check();
    expect(absent.ok && Object.keys(absent.values)).not.toContain('publicPort');
  });

  // plan-remote_access/REQ-3: an IP or a domain name
  it.each([
    ['203.0.113.7', '203.0.113.7'],
    [' 203.0.113.7 ', '203.0.113.7'],
    ['2001:db8::1', '2001:db8::1'],
    ['2001:0DB8:0:0:0:0:0:1', '2001:db8::1'],
    ['Vexel.Example.COM', 'vexel.example.com'],
    ['my-pc.example.org', 'my-pc.example.org'],
    ['xn--caff-8oa.example', 'xn--caff-8oa.example'],
  ])('accepts the public address "%s" as "%s"', (typed, publicAddress) => {
    expect(check({ publicAddress: typed })).toMatchObject({ ok: true, values: { publicAddress } });
  });

  // plan-remote_access/REQ-4
  it.each([
    'https://vexel.example.com',
    'vexel.example.com:8443',
    'vexel.example.com/path',
    '203.0.113.7:8443',
    '[2001:db8::1]',
    'fe80::1%en0',
    '0.0.0.0',
    '::',
    '0:0:0:0:0:0:0:0',
    '0',
    '0x0',
    '256.1.1.1',
    '1.2.3',
    'caffè.example',
    'two words.example',
    '-a.example.com',
    'a..example.com',
    `${'a'.repeat(64)}.example.com`,
    'user@example.com',
    'example.com?x=1',
    'example.com#x',
    'a_b\nc',
  ])('refuses the public address "%s"', (publicAddress) => {
    expect(reasonsOf({ publicAddress })).toEqual({ publicAddress: BAD_ADDRESS });
  });
});
