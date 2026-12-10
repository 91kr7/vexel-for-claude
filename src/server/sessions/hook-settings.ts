import { mkdtemp, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const HOOK_FORWARDER = fileURLToPath(new URL('./hook-forwarder.mjs', import.meta.url));
const HOOK_TIMEOUT_SECONDS = 10;
const TOOL_EVENTS = ['PreToolUse', 'PostToolUse', 'PermissionRequest'] as const;

function shellQuote(value: string): string {
  return `'${value.replaceAll("'", `'\\''`)}'`;
}

export function hookCommand(serverUrl: string): string {
  return [process.execPath, HOOK_FORWARDER, serverUrl].map(shellQuote).join(' ');
}

// Exec form on Windows: Claude Code runs it with no shell, so with or without Git for Windows.
function hookHandler(serverUrl: string, platform: NodeJS.Platform): object {
  if (platform === 'win32') {
    return { type: 'command', command: process.execPath, args: [HOOK_FORWARDER, serverUrl], timeout: HOOK_TIMEOUT_SECONDS };
  }
  return { type: 'command', command: hookCommand(serverUrl), timeout: HOOK_TIMEOUT_SECONDS };
}

export function buildHookSettings(serverUrl: string, platform: NodeJS.Platform = process.platform): object {
  return hookSettingsOf(hookHandler(serverUrl, platform));
}

/** The settings with `handler` on every hook event that the client follows. */
export function hookSettingsOf(handler: object): object {
  const hooks = [handler];
  return {
    hooks: {
      UserPromptSubmit: [{ hooks }],
      ...Object.fromEntries(TOOL_EVENTS.map((event) => [event, [{ matcher: '*', hooks }]])),
      Notification: [{ matcher: 'permission_prompt|elicitation_dialog|idle_prompt', hooks }],
      Stop: [{ hooks }],
    },
  };
}

export async function writeHookSettings(serverUrl: string, dir?: string): Promise<string> {
  const folder = dir ?? (await mkdtemp(path.join(os.tmpdir(), 'ai-client-hooks-')));
  const file = path.join(folder, 'hook-settings.json');
  await writeFile(file, `${JSON.stringify(buildHookSettings(serverUrl), null, 2)}\n`, { mode: 0o600 });
  return file;
}
