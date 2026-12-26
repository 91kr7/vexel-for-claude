export type ResumeOutcome = { kind: 'resumed'; sessionId: string } | { kind: 'running-elsewhere' } | { kind: 'failed'; message: string };

const RESUME_ERRORS: Record<string, string> = {
  session_not_found: 'The session no longer exists.',
  folder_not_found: 'The project folder does not exist.',
};
const RESUME_FAILED = 'Could not resume the session.';

export async function requestResume(sessionId: string, force: boolean): Promise<ResumeOutcome> {
  try {
    const response = await fetch(`/api/sessions/${encodeURIComponent(sessionId)}/resume`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(force ? { force: true } : {}),
    });
    const body = (await response.json().catch(() => null)) as { id?: string; error?: string } | null;
    if (response.ok && typeof body?.id === 'string') return { kind: 'resumed', sessionId: body.id };
    if (response.status === 409 && body?.error === 'running_elsewhere' && !force) return { kind: 'running-elsewhere' };
    return { kind: 'failed', message: RESUME_ERRORS[body?.error ?? ''] ?? RESUME_FAILED };
  } catch {
    return { kind: 'failed', message: RESUME_FAILED };
  }
}
