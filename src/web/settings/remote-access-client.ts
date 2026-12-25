export type RemoteAccessField = 'port' | 'username' | 'password' | 'publicAddress' | 'publicPort';
export type RemoteAccessReasons = Partial<Record<RemoteAccessField, string>>;
/** Without `publicPort` the backend keeps the saved one. */
export type RemoteAccessValues = Record<Exclude<RemoteAccessField, 'publicPort'>, string> & { publicPort?: string };

export type CertificateNotice = 'ending' | 'expired' | 'unreadable';

interface SavedRemoteAccess {
  enabled: boolean;
  port: number | null;
  username: string;
  passwordSet: boolean;
  publicAddress: string;
  publicPort: number | null;
  missing: RemoteAccessField[];
  certificateNotice?: CertificateNotice;
}

export type RemoteAccessSettings = SavedRemoteAccess &
  ({ status: 'off' } | { status: 'active'; address: string } | { status: 'not_active'; reason: string });

export type RemoteAccessLoadResult = { status: 'loaded'; settings: RemoteAccessSettings } | { status: 'failed' };
export type RemoteAccessSaveResult =
  | { status: 'saved'; settings: RemoteAccessSettings }
  | { status: 'refused'; reasons: RemoteAccessReasons }
  | { status: 'failed' };

const ROUTE = '/api/remote-access/settings';
export const CERTIFICATE_URL = '/api/remote-access/certificate';
const NOTICES: readonly unknown[] = ['ending', 'expired', 'unreadable'];
const FIELDS: readonly string[] = ['port', 'username', 'password', 'publicAddress', 'publicPort'];

function isSettings(value: unknown): value is RemoteAccessSettings {
  if (typeof value !== 'object' || value === null) return false;
  const body = value as Record<string, unknown>;
  return (
    typeof body.enabled === 'boolean' &&
    (body.port === null || typeof body.port === 'number') &&
    typeof body.username === 'string' &&
    typeof body.passwordSet === 'boolean' &&
    typeof body.publicAddress === 'string' &&
    (body.publicPort === null || typeof body.publicPort === 'number') &&
    Array.isArray(body.missing) &&
    body.missing.every((field) => FIELDS.includes(field as string)) &&
    (body.certificateNotice === undefined || NOTICES.includes(body.certificateNotice)) &&
    (body.status === 'off' ||
      (body.status === 'active' && typeof body.address === 'string') ||
      (body.status === 'not_active' && typeof body.reason === 'string'))
  );
}

function isReasons(value: unknown): value is RemoteAccessReasons {
  if (typeof value !== 'object' || value === null) return false;
  return Object.entries(value).every(([field, reason]) => FIELDS.includes(field) && typeof reason === 'string');
}

export async function loadRemoteAccess(): Promise<RemoteAccessLoadResult> {
  try {
    const response = await fetch(ROUTE);
    const body: unknown = response.status === 200 ? await response.json() : undefined;
    return isSettings(body) ? { status: 'loaded', settings: body } : { status: 'failed' };
  } catch {
    return { status: 'failed' };
  }
}

async function send(url: string, request: RequestInit): Promise<RemoteAccessSaveResult> {
  try {
    const response = await fetch(url, request);
    const body: unknown = await response.json();
    if (response.status === 200 && isSettings(body)) return { status: 'saved', settings: body };
    const reasons = (body as { reasons?: unknown } | null)?.reasons;
    return response.status === 422 && isReasons(reasons) ? { status: 'refused', reasons } : { status: 'failed' };
  } catch {
    return { status: 'failed' };
  }
}

const put = (change: RemoteAccessValues | { enabled: boolean }): Promise<RemoteAccessSaveResult> =>
  send(ROUTE, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(change) });

export const saveRemoteAccess = (values: RemoteAccessValues): Promise<RemoteAccessSaveResult> => put(values);

export const switchRemoteAccess = (enabled: boolean): Promise<RemoteAccessSaveResult> => put({ enabled });

export const createRemoteCertificate = (): Promise<RemoteAccessSaveResult> => send(CERTIFICATE_URL, { method: 'POST' });
