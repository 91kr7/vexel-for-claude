// plan-windows_native/REQ-1, REQ-9: the data folder of the client on Windows.
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { dataDirOf } from './session-name-store.js';

// The separator follows the host: compare with forward slashes only.
const slashes = (folder: string) => folder.replaceAll('\\', '/');

describe('dataDirOf on Windows', () => {
  it('is <LOCALAPPDATA>/ai-client when AI_CLIENT_DATA_DIR is not set', () => {
    expect(slashes(dataDirOf({ LOCALAPPDATA: 'C:\\Users\\dev\\AppData\\Local' }, 'win32'))).toBe('C:/Users/dev/AppData/Local/ai-client');
  });

  it('falls back to <home>/AppData/Local/ai-client without LOCALAPPDATA', () => {
    expect(slashes(dataDirOf({}, 'win32'))).toBe(slashes(path.join(os.homedir(), 'AppData', 'Local', 'ai-client')));
    expect(slashes(dataDirOf({ LOCALAPPDATA: '' }, 'win32'))).toBe(slashes(path.join(os.homedir(), 'AppData', 'Local', 'ai-client')));
  });

  it('ignores XDG_DATA_HOME', () => {
    expect(slashes(dataDirOf({ LOCALAPPDATA: 'D:\\Local', XDG_DATA_HOME: '/xdg' }, 'win32'))).toBe('D:/Local/ai-client');
  });

  it('AI_CLIENT_DATA_DIR wins', () => {
    expect(dataDirOf({ AI_CLIENT_DATA_DIR: 'E:\\data', LOCALAPPDATA: 'D:\\Local' }, 'win32')).toBe('E:\\data');
  });
});

describe.each(['linux', 'darwin'] as const)('dataDirOf on %s', (platform) => {
  it('keeps <XDG_DATA_HOME>/ai-client and ignores LOCALAPPDATA', () => {
    expect(slashes(dataDirOf({ XDG_DATA_HOME: '/xdg', LOCALAPPDATA: 'D:\\Local' }, platform))).toBe('/xdg/ai-client');
  });

  it('defaults to ~/.local/share/ai-client', () => {
    expect(slashes(dataDirOf({}, platform))).toBe(slashes(path.join(os.homedir(), '.local', 'share', 'ai-client')));
  });
});
