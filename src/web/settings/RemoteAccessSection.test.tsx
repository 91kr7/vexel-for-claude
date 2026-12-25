// @vitest-environment jsdom
// Tests of plan-remote_access, batches remote-access-settings, certificate, public-port and remote-use: RemoteAccessSection spec. A fake backend answers the calls.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { RemoteAccessSection } from './RemoteAccessSection';
import { mount, run, unmountAll } from './settings-test-support';

const EMPTY = {
  enabled: false,
  port: null,
  username: '',
  passwordSet: false,
  publicAddress: '',
  publicPort: null,
  missing: ['port', 'username', 'password', 'publicAddress'],
  status: 'off',
};
const SAVED = { enabled: false, port: 8443, username: 'anna', passwordSet: true, publicAddress: 'a.example', publicPort: null, missing: [], status: 'off' };
const ACTIVE = { ...SAVED, enabled: true, status: 'active', address: 'https://a.example:8443' };
const PORT_IN_USE = { ...SAVED, enabled: true, status: 'not_active', reason: 'Port 8443 is already in use.' };
const EDITED = 'Save your changes before you turn on remote access.';

interface Call {
  url: string;
  method: string;
  body: unknown;
  answer: (status: number, body: unknown) => Promise<void>;
}

afterEach(() => {
  unmountAll();
  vi.unstubAllGlobals();
});

const flush = async () => {
  for (let index = 0; index < 5; index += 1) await new Promise((resolve) => setTimeout(resolve, 0));
};

/** Mounts the section with the load still open; every call waits for its `answer`. */
function start() {
  const calls: Call[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn((url: string, init?: RequestInit) => {
      return new Promise<Response>((resolve) => {
        calls.push({
          url,
          method: init?.method ?? 'GET',
          body: init?.body === undefined ? undefined : JSON.parse(String(init.body)),
          answer: async (status, body) => {
            resolve(new Response(JSON.stringify(body), { status }));
            await flush();
          },
        });
      });
    }),
  );
  const host = mount(<RemoteAccessSection />);
  const field = (name: string) =>
    [...host.querySelectorAll('label')].find((label) => label.textContent?.trim().startsWith(name))?.control as HTMLInputElement;
  return {
    host,
    calls,
    puts: () => calls.filter((call) => call.method === 'PUT'),
    posts: () => calls.filter((call) => call.method === 'POST'),
    link: () => host.querySelector<HTMLAnchorElement>('a[download]'),
    create: () => [...host.querySelectorAll('button')].find((button) => /^Create New Certificate/.test(button.getAttribute('aria-label') ?? button.textContent?.trim() ?? '')),
    toggle: () => host.querySelector<HTMLButtonElement>('[role="switch"]')!,
    save: () => [...host.querySelectorAll('button')].find((button) => button.textContent?.trim().startsWith('Save') || button.getAttribute('aria-label') === 'Save')!,
    status: () => host.querySelector('[role="status"]')?.textContent?.trim(),
    port: () => field('Port'),
    username: () => field('Username'),
    password: () => field('Password'),
    publicAddress: () => field('Public address'),
    publicPort: () => field('Public port'),
    fields: () => ['Port', 'Username', 'Password', 'Public address', 'Public port'].map(field),
  };
}

async function show(settings: object = EMPTY) {
  const section = start();
  await section.calls[0]!.answer(200, settings);
  return section;
}

function type(input: HTMLInputElement, value: string): void {
  const setValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!;
  run(() => {
    setValue.call(input, value);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
}

const descriptionOf = (element: HTMLElement) =>
  (element.getAttribute('aria-describedby') ?? '')
    .split(' ')
    .map((id) => document.getElementById(id)?.textContent?.trim() ?? '')
    .join(' ')
    .trim();

describe('RemoteAccessSection', () => {
  it('keeps every control disabled until the settings load', async () => {
    const section = start();
    const disabled = () => [section.toggle(), section.save(), ...section.fields()].map((control) => control.disabled);
    expect(disabled()).toEqual(Array(7).fill(true));
    await section.calls[0]!.answer(200, SAVED);
    expect(disabled()).toEqual(Array(7).fill(false));
  });

  it('says that the load failed, and keeps the controls disabled', async () => {
    const section = start();
    await section.calls[0]!.answer(500, {});
    expect(section.host.textContent).toContain('Could not load the remote access settings.');
    expect([section.toggle(), section.save(), ...section.fields()].every((control) => control.disabled)).toBe(true);
  });

  // plan-remote_access/REQ-2, REQ-3, REQ-4, REQ-6, REQ-7
  it('shows the switch off and locked, the five empty fields and "No password set" at first', async () => {
    const section = await show();
    expect(section.toggle().textContent?.trim()).toBe('Allow remote access');
    expect(section.toggle().getAttribute('aria-checked')).toBe('false');
    expect(section.toggle().disabled).toBe(true);
    expect(descriptionOf(section.toggle())).toBe(
      'Before you turn on remote access, save the missing values: port, username, password, public address.',
    );
    expect(section.fields().map((input) => input.value)).toEqual(['', '', '', '', '']);
    expect(section.password().type).toBe('password');
    expect(section.password().getAttribute('autocomplete')).toBe('new-password');
    expect(section.host.textContent).toContain('No password set');
    expect(section.status()).toBe('Off');
  });

  // plan-remote_access/REQ-4
  it('names only the values still missing', async () => {
    const section = await show({ ...SAVED, passwordSet: false, missing: ['password'] });
    expect(descriptionOf(section.toggle())).toBe('Before you turn on remote access, save the missing values: password.');
  });

  // plan-remote_access/REQ-6
  it('shows the saved values, with "Password set" and an empty "Password" field', async () => {
    const section = await show(SAVED);
    expect(section.fields().map((input) => input.value)).toEqual(['8443', 'anna', '', 'a.example', '']);
    expect(section.host.textContent).toContain('Password set');
    expect(section.host.textContent).not.toContain('No password set');
    expect(section.toggle().disabled).toBe(false);
  });

  // plan-remote_access/REQ-7, REQ-8, REQ-9
  it.each([
    [ACTIVE, 'Active: https://a.example:8443'],
    [PORT_IN_USE, 'Not active: Port 8443 is already in use.'],
  ])('shows the status', async (settings, text) => {
    const section = await show(settings);
    expect(section.status()).toBe(text);
    expect(section.toggle().getAttribute('aria-checked')).toBe('true');
  });

  it('saves the values together, with a spinner and read-only fields until the answer', async () => {
    const section = await show();
    type(section.port(), '8443');
    type(section.username(), 'anna');
    type(section.password(), 'correct horse battery');
    type(section.publicAddress(), 'A.example');
    expect(section.puts()).toHaveLength(0);
    const idle = section.save().innerHTML;
    run(() => section.save().click());
    expect(section.puts().map((call) => call.body)).toEqual([
      { port: '8443', username: 'anna', password: 'correct horse battery', publicAddress: 'A.example', publicPort: '' },
    ]);
    expect(section.fields().every((input) => input.readOnly)).toBe(true);
    expect(section.save().innerHTML, 'the spinner shows').not.toBe(idle);
    run(() => section.save().click());
    run(() => section.toggle().click());
    expect(section.puts(), 'a press during the request does nothing').toHaveLength(1);

    await section.puts()[0]!.answer(200, SAVED);
    expect(section.fields().map((input) => input.value)).toEqual(['8443', 'anna', '', 'a.example', '']);
    expect(section.fields().some((input) => input.readOnly)).toBe(false);
    expect(section.host.textContent).not.toContain('No password set');
    expect(section.toggle().disabled).toBe(false);
  });

  // plan-remote_access/REQ-4, REQ-5
  it('shows each reason at its field, keeps the typed values, and drops a reason when the user types there', async () => {
    const section = await show();
    type(section.port(), '8443');
    type(section.password(), 'eight888');
    run(() => section.save().click());
    const short = 'The password must have at least 12 characters.';
    await section.puts()[0]!.answer(422, { error: 'invalid_values', reasons: { password: short, publicAddress: 'Enter the public address.' } });
    expect(section.fields().map((input) => input.getAttribute('aria-invalid') === 'true')).toEqual([false, false, true, true, false]);
    expect(descriptionOf(section.password())).toContain(short);
    expect(descriptionOf(section.publicAddress())).toContain('Enter the public address.');
    expect(section.fields().map((input) => input.value)).toEqual(['8443', '', 'eight888', '', '']);
    expect(section.toggle().disabled).toBe(true);

    type(section.password(), 'eight8888');
    expect(section.password().getAttribute('aria-invalid')).not.toBe('true');
    expect(section.host.textContent).not.toContain(short);
    expect(section.host.textContent).toContain('Enter the public address.');

    run(() => section.save().click());
    await section.puts()[1]!.answer(200, SAVED);
    expect(section.host.textContent).not.toContain('Enter the public address.');
  });

  it('says that a save failed and keeps the typed values', async () => {
    const section = await show(SAVED);
    type(section.username(), 'bruno');
    run(() => section.save().click());
    await section.puts()[0]!.answer(500, { error: 'save_failed' });
    expect(section.host.textContent).toContain('Could not save the settings. Try again.');
    expect(section.username().value).toBe('bruno');
  });

  // plan-remote_access/REQ-7, REQ-8
  it('the switch applies at once, and follows the answer', async () => {
    const section = await show(SAVED);
    run(() => section.toggle().click());
    expect(section.puts().map((call) => call.body)).toEqual([{ enabled: true }]);
    run(() => section.toggle().click());
    run(() => section.save().click());
    expect(section.puts(), 'a press during the request does nothing').toHaveLength(1);
    await section.puts()[0]!.answer(200, ACTIVE);
    expect(section.toggle().getAttribute('aria-checked')).toBe('true');
    expect(section.status()).toBe('Active: https://a.example:8443');
  });

  it('says that the switch failed, and leaves it as it was', async () => {
    const section = await show(SAVED);
    run(() => section.toggle().click());
    await section.puts()[0]!.answer(500, { error: 'save_failed' });
    expect(section.host.textContent).toContain('Could not change remote access. Try again.');
    expect(section.toggle().getAttribute('aria-checked')).toBe('false');
  });

  // spec RemoteAccessSection: a failed change loads the settings again; the message and the typed text stay
  it.each([
    ['switch', 'Could not change remote access. Try again.'],
    ['save', 'Could not save the settings. Try again.'],
  ] as const)('follows the backend after a failed %s, and keeps the message and the typed text', async (action, message) => {
    const section = await show(ACTIVE);
    type(section.username(), 'bruno');
    type(section.password(), 'typed password');
    run(() => section[action === 'switch' ? 'toggle' : 'save']().click());
    await section.puts()[0]!.answer(500, { error: 'save_failed' });
    expect(section.calls.map((call) => call.method)).toEqual(['GET', 'PUT', 'GET']);
    await section.calls[2]!.answer(200, { ...SAVED, passwordSet: false });
    expect(section.toggle().getAttribute('aria-checked')).toBe('false');
    expect(section.status()).toBe('Off');
    expect(section.host.textContent).toContain('No password set');
    expect(section.username().value).toBe('bruno');
    expect(section.password().value).toBe('typed password');
    expect(section.host.textContent).toContain(message);
  });

  // spec RemoteAccessSection: a failed load after a failed change changes nothing
  it('keeps everything when the settings do not load after a failed switch', async () => {
    const section = await show(ACTIVE);
    run(() => section.toggle().click());
    await section.puts()[0]!.answer(500, { error: 'save_failed' });
    await section.calls[2]!.answer(500, {});
    expect(section.toggle().getAttribute('aria-checked')).toBe('true');
    expect(section.status()).toBe('Active: https://a.example:8443');
    expect(section.host.textContent).toContain('Could not change remote access. Try again.');
    expect(section.host.textContent).not.toContain('Could not load the remote access settings.');
    expect(section.fields().every((field) => !field.disabled)).toBe(true);
  });

  // spec RemoteAccessSection: a new action ignores the answer of the load that still runs
  it('ignores the settings of the load when a new action started before', async () => {
    const section = await show(ACTIVE);
    run(() => section.toggle().click());
    await section.puts()[0]!.answer(500, { error: 'save_failed' });
    run(() => section.toggle().click());
    expect(section.puts()).toHaveLength(2);
    await section.puts()[1]!.answer(200, SAVED);
    await section.calls[2]!.answer(200, ACTIVE);
    expect(section.toggle().getAttribute('aria-checked')).toBe('false');
    expect(section.status()).toBe('Off');
  });

  // decision "Section": an edit that is not saved locks the switch while it is off
  it.each(['port', 'username', 'password', 'publicAddress', 'publicPort'] as const)('locks the switch while an edit of %s is not saved', async (name) => {
    const section = await show(SAVED);
    const saved = section[name]().value;
    type(section[name](), 'edited');
    expect(section.toggle().disabled).toBe(true);
    expect(descriptionOf(section.toggle())).toBe(EDITED);
    type(section[name](), saved);
    expect(section.toggle().disabled).toBe(false);
  });

  // decision "Section": the switch can always be turned off
  it('never locks the switch while it is on, and keeps the typed text when it goes off', async () => {
    const section = await show(PORT_IN_USE);
    type(section.port(), '9443');
    expect(section.toggle().disabled).toBe(false);
    run(() => section.toggle().click());
    expect(section.puts().map((call) => call.body)).toEqual([{ enabled: false }]);
    await section.puts()[0]!.answer(200, SAVED);
    expect(section.port().value).toBe('9443');
    expect(section.toggle().disabled).toBe(true);
    expect(descriptionOf(section.toggle())).toBe(EDITED);
  });

  it('"Save" works with no edit, to try a failed start again', async () => {
    const section = await show(PORT_IN_USE);
    run(() => section.save().click());
    expect(section.puts().map((call) => call.body)).toEqual([{ port: '8443', username: 'anna', password: '', publicAddress: 'a.example', publicPort: '' }]);
    await section.puts()[0]!.answer(200, ACTIVE);
    expect(section.status()).toBe('Active: https://a.example:8443');
  });
});

describe('RemoteAccessSection: the public port', () => {
  const PORT_HELP = 'Vexel opens this port on this PC.';
  const PUBLIC_PORT_HELP = 'The port you open on the router. Leave it empty if it is the same as Port.';
  const forward = (from: number, to: number) => `On the router, forward port ${from} to port ${to} of this PC.`;

  // plan-remote_access/REQ-46, REQ-48
  it('comes right after "Public address", is saved with the other values and shows the saved one', async () => {
    const section = await show(SAVED);
    const inputs = [...section.host.querySelectorAll('input')];
    expect(inputs.indexOf(section.publicPort())).toBe(inputs.indexOf(section.publicAddress()) + 1);
    type(section.publicPort(), ' 50443 ');
    run(() => section.save().click());
    expect(section.puts()[0]!.body).toMatchObject({ port: '8443', publicPort: ' 50443 ' });
    await section.puts()[0]!.answer(200, { ...SAVED, publicPort: 50443 });
    expect(section.publicPort().value).toBe('50443');
    expect(section.toggle().disabled).toBe(false);
  });

  // plan-remote_access/REQ-48, REQ-52
  it('has its help text in the description, also together with a reason, as "Port" has', async () => {
    const section = await show(SAVED);
    expect(descriptionOf(section.port())).toBe(PORT_HELP);
    expect(descriptionOf(section.publicPort())).toBe(PUBLIC_PORT_HELP);
    type(section.publicPort(), '70000');
    run(() => section.save().click());
    const reasons = { port: 'The port must be a whole number from 1 to 65535.', publicPort: 'The public port must be a whole number from 1 to 65535.' };
    await section.puts()[0]!.answer(422, { error: 'invalid_values', reasons });
    for (const [input, help, reason] of [
      [section.port(), PORT_HELP, reasons.port],
      [section.publicPort(), PUBLIC_PORT_HELP, reasons.publicPort],
    ] as const) {
      expect(input.getAttribute('aria-invalid')).toBe('true');
      expect(descriptionOf(input)).toContain(help);
      expect(descriptionOf(input)).toContain(reason);
    }
    expect(section.publicPort().value).toBe('70000');
    type(section.publicPort(), '50443');
    expect(section.publicPort().getAttribute('aria-invalid')).not.toBe('true');
    expect(descriptionOf(section.publicPort())).toBe(PUBLIC_PORT_HELP);
  });

  // plan-remote_access/REQ-47, REQ-52
  it('is in the router line with the saved values, twice the port when it is empty, and no line without a saved port', async () => {
    const section = await show(SAVED);
    expect(section.host.textContent).toContain(forward(8443, 8443));
    type(section.publicPort(), '50443');
    type(section.port(), '9443');
    expect(section.host.textContent, 'typed values are not in the line').toContain(forward(8443, 8443));
    run(() => section.save().click());
    await section.puts()[0]!.answer(200, { ...SAVED, port: 9443, publicPort: 50443 });
    expect(section.host.textContent).toContain(forward(50443, 9443));
    unmountAll();
    expect((await show(EMPTY)).host.textContent).not.toContain('On the router, forward');
  });
});

describe('RemoteAccessSection: the certificate', () => {
  const REPEAT = 'Create a new one, save it and repeat the steps below. The iPhone can connect again only after these steps.';
  const NOTICES = [
    ['ending', 'The certificate ends in less than 30 days.', true],
    ['expired', 'The certificate has expired.', false],
    ['unreadable', 'The saved certificate cannot be read.', false],
  ] as const;

  // plan-remote_access/REQ-20
  it('offers "Save Certificate" as a download once the settings load, also with the switch off', async () => {
    const section = start();
    expect(section.link()).toBeNull();
    await section.calls[0]!.answer(200, EMPTY);
    expect(section.link()?.textContent?.trim()).toBe('Save Certificate');
    expect(section.link()?.getAttribute('href')).toBe('/api/remote-access/certificate');
    expect(section.link()?.getAttribute('download')).toBe('vexel-for-claude.cer');
    expect(section.create()).toBeUndefined();
  });

  it('offers no certificate after a failed load', async () => {
    const section = start();
    await section.calls[0]!.answer(500, {});
    expect(section.link()).toBeNull();
    expect(section.create()).toBeUndefined();
  });

  // plan-remote_access/REQ-22
  it('always shows the four trust steps as a numbered list', async () => {
    const section = start();
    const steps = () => [...section.host.querySelectorAll('ol > li')].map((step) => step.textContent?.trim());
    const expected = [
      'Send the file to the iPhone, for example with AirDrop or by email.',
      'Open the file on the iPhone and allow the profile download.',
      'Open Settings → General → VPN & Device Management, choose the Vexel for Claude profile and tap Install.',
      'Open Settings → General → About → Certificate Trust Settings and turn on Vexel for Claude.',
    ];
    expect(steps()).toEqual(expected);
    await section.calls[0]!.answer(200, SAVED);
    expect(steps()).toEqual(expected);
    expect([...section.host.querySelectorAll('h3, h4, h5')].map((heading) => heading.textContent?.trim())).toContain('Certificate for the iPhone');
  });

  // plan-remote_access/REQ-25
  it.each(NOTICES)('tells that the certificate is %s and offers a new one', async (certificateNotice, text, usable) => {
    const section = await show({ ...SAVED, certificateNotice });
    expect(section.host.textContent).toContain(text);
    expect(section.host.textContent).toContain(REPEAT);
    expect(section.create()?.disabled).toBe(false);
    expect(section.link() !== null).toBe(usable);
  });

  // plan-remote_access/REQ-25
  it('creates a new certificate with a spinner, then the notice goes, the status follows and the typed text stays', async () => {
    const reason = 'The certificate has expired. Create a new one.';
    const section = await show({ ...SAVED, enabled: true, status: 'not_active', reason, certificateNotice: 'expired' });
    type(section.username(), 'bruno');
    const idle = section.create()!.innerHTML;
    run(() => section.create()!.click());
    expect(section.posts().map((call) => [call.url, call.body])).toEqual([['/api/remote-access/certificate', undefined]]);
    expect(section.create()!.innerHTML, 'the spinner shows').not.toBe(idle);
    run(() => section.create()!.click());
    run(() => section.save().click());
    run(() => section.toggle().click());
    expect([section.posts().length, section.puts().length], 'a press during the request does nothing').toEqual([1, 0]);

    await section.posts()[0]!.answer(200, ACTIVE);
    expect(section.create()).toBeUndefined();
    expect(section.host.textContent).not.toContain(REPEAT);
    expect(section.link()).not.toBeNull();
    expect(section.status()).toBe('Active: https://a.example:8443');
    expect(section.username().value).toBe('bruno');
  });

  it('says that the new certificate failed, and keeps the notice', async () => {
    const section = await show({ ...SAVED, certificateNotice: 'unreadable' });
    run(() => section.create()!.click());
    await section.posts()[0]!.answer(500, { error: 'certificate_failed' });
    expect(section.host.textContent).toContain('Could not create the certificate. Try again.');
    expect(section.host.textContent).toContain('The saved certificate cannot be read.');
    run(() => section.create()!.click());
    expect(section.posts()).toHaveLength(2);
  });
});
