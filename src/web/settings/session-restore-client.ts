const PATH = '/api/session-restore';

export interface SessionRestoreChoices {
  enabled: boolean;
  /** Present on a Windows backend only. */
  startDistributions?: boolean;
}

async function choicesOf(response: Response): Promise<SessionRestoreChoices | null> {
  if (response.status !== 200) return null;
  const body = (await response.json()) as Partial<Record<keyof SessionRestoreChoices, unknown>> | null;
  if (typeof body?.enabled !== 'boolean') return null;
  const { enabled, startDistributions } = body;
  return typeof startDistributions === 'boolean' ? { enabled, startDistributions } : { enabled };
}

/** The choices about the sessions to restore at startup; `null` on failure. */
export async function loadSessionRestore(signal?: AbortSignal): Promise<SessionRestoreChoices | null> {
  try {
    return await choicesOf(await fetch(PATH, { signal }));
  } catch {
    return null;
  }
}

/** Saves a change and gives the saved choices; `null` on failure. */
export async function saveSessionRestore(change: Partial<SessionRestoreChoices>): Promise<SessionRestoreChoices | null> {
  try {
    return await choicesOf(
      await fetch(PATH, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(change) }),
    );
  } catch {
    return null;
  }
}
