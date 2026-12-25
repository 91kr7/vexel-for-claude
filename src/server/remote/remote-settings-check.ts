import { isIPv4, isIPv6 } from 'node:net';
import { normalizePassword } from './password-hash.js';

export type RemoteField = 'port' | 'username' | 'password' | 'publicAddress' | 'publicPort';
export type RemoteReasons = Partial<Record<RemoteField, string>>;

export interface RemoteSettingsInput {
  port: string;
  username: string;
  password: string;
  publicAddress: string;
  publicPort?: string;
}

export interface RemoteSettingsValues {
  port: number;
  username: string;
  /** Absent when the saved password stays. */
  password?: string;
  publicAddress: string;
  /** Absent when the input has none, `undefined` when its text is empty. */
  publicPort?: number;
}

export interface RemoteSettingsContext {
  localPort: number;
  passwordSaved: boolean;
}

export type RemoteSettingsResult = { ok: true; values: RemoteSettingsValues } | { ok: false; reasons: RemoteReasons };

const USERNAME_MAX = 100;
const PASSWORD_MIN = 12;
const PASSWORD_MAX = 128;
const DOMAIN_MAX = 253;
const DOMAIN_LABEL = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;
const UNSPECIFIED = ['0.0.0.0', '::', '::ffff:0:0'];

const lengthOf = (text: string) => Array.from(text).length;

function canonicalHost(host: string): string | undefined {
  try {
    return new URL(`https://${host}/`).hostname;
  } catch {
    return undefined;
  }
}

/** The address as a browser writes it, or `undefined` when it is not valid. */
function canonicalAddress(text: string): string | undefined {
  if (isIPv4(text)) return UNSPECIFIED.includes(text) ? undefined : text;
  if (isIPv6(text)) {
    const address = canonicalHost(`[${text}]`)?.slice(1, -1);
    return address === undefined || UNSPECIFIED.includes(address) ? undefined : address;
  }
  const domain = text.toLowerCase();
  if (domain.length > DOMAIN_MAX || !domain.split('.').every((label) => DOMAIN_LABEL.test(label))) return undefined;
  // A browser reads names such as `1.2.3` or `0x7f` as an IPv4 address.
  return canonicalHost(domain) === domain && !/^\d+$/.test(domain.split('.').at(-1) ?? '') ? domain : undefined;
}

const isPort = (text: string) => /^\d{1,5}$/.test(text) && Number(text) >= 1 && Number(text) <= 65535;

function portReason(text: string, port: number, localPort: number): string | undefined {
  if (text === '') return 'Enter a port.';
  if (!isPort(text)) return 'The port must be a whole number from 1 to 65535.';
  if (port === localPort) return `Vexel already uses port ${port} on this PC. Choose another port.`;
  return undefined;
}

function usernameReason(username: string): string | undefined {
  if (username === '') return 'Enter a username.';
  return lengthOf(username) > USERNAME_MAX ? `The username can have at most ${USERNAME_MAX} characters.` : undefined;
}

function passwordReason(password: string, passwordSaved: boolean): string | undefined {
  if (password === '') return passwordSaved ? undefined : 'Enter a password.';
  const length = lengthOf(normalizePassword(password));
  if (length < PASSWORD_MIN) return `The password must have at least ${PASSWORD_MIN} characters.`;
  return length > PASSWORD_MAX ? `The password can have at most ${PASSWORD_MAX} characters.` : undefined;
}

function addressReason(text: string, address: string | undefined): string | undefined {
  if (text === '') return 'Enter the public address.';
  return address === undefined
    ? 'The public address must be an IP address or a domain name, without "https://", port or path.'
    : undefined;
}

function publicPortReason(text: string): string | undefined {
  return text === '' || isPort(text) ? undefined : 'The public port must be a whole number from 1 to 65535.';
}

export function checkRemoteSettings(input: RemoteSettingsInput, context: RemoteSettingsContext): RemoteSettingsResult {
  const portText = input.port.trim();
  const port = Number(portText);
  const addressText = input.publicAddress.trim();
  const publicAddress = canonicalAddress(addressText);
  const publicPortText = input.publicPort?.trim();
  const found: [RemoteField, string | undefined][] = [
    ['port', portReason(portText, port, context.localPort)],
    ['username', usernameReason(input.username)],
    ['password', passwordReason(input.password, context.passwordSaved)],
    ['publicAddress', addressReason(addressText, publicAddress)],
    ['publicPort', publicPortReason(publicPortText ?? '')],
  ];
  const reasons = Object.fromEntries(found.filter(([, reason]) => reason !== undefined)) as RemoteReasons;
  if (Object.keys(reasons).length > 0 || publicAddress === undefined) return { ok: false, reasons };
  return {
    ok: true,
    values: {
      port,
      username: input.username,
      ...(input.password !== '' && { password: input.password }),
      publicAddress,
      ...(publicPortText !== undefined && { publicPort: publicPortText === '' ? undefined : Number(publicPortText) }),
    },
  };
}
