import { execFile } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

export const MENU_ENTRY_FILE = 'vexel-for-claude.desktop';

export interface MenuEntryOptions {
  repoRoot: string;
  electronPath: string;
  nodePath: string;
}

// Desktop Entry spec: quoting for reserved characters, then the string escape that doubles backslashes.
function execArgument(value: string): string {
  const escaped = value.replaceAll('%', '%%');
  const quoted = /[\s"'\\><~|&;$*?#()`]/.test(escaped)
    ? `"${escaped.replace(/["`$\\]/g, '\\$&')}"`
    : escaped;
  return quoted.replaceAll('\\', '\\\\');
}

// Ubuntu 24.04 AppArmor blocks the Chromium sandbox of an Electron run from node_modules: it aborts at launch.
export const ELECTRON_FLAGS = ['--no-sandbox'];

export function menuEntryContent({ repoRoot, electronPath, nodePath }: MenuEntryOptions): string {
  const exec = ['/usr/bin/env', `AI_CLIENT_NODE=${nodePath}`, electronPath, ...ELECTRON_FLAGS, repoRoot].map(execArgument).join(' ');
  return [
    '[Desktop Entry]',
    'Type=Application',
    'Name=Vexel for Claude',
    'Comment=Manage Claude Code sessions',
    `Exec=${exec}`,
    `Icon=${path.join(repoRoot, 'src/desktop/icons/vexel-for-claude.svg')}`,
    'Terminal=false',
    'Categories=Development;',
    'StartupWMClass=ai-client',
    '',
  ].join('\n');
}

export function applicationsDir(env: NodeJS.ProcessEnv, platform: NodeJS.Platform = process.platform): string {
  if (env.AI_CLIENT_APPLICATIONS_DIR) return env.AI_CLIENT_APPLICATIONS_DIR;
  if (platform === 'darwin') return path.join(os.homedir(), 'Applications');
  if (platform === 'win32') {
    const appData = env.APPDATA || path.win32.join(os.homedir(), 'AppData', 'Roaming');
    return path.win32.join(appData, 'Microsoft', 'Windows', 'Start Menu', 'Programs');
  }
  const dataHome = env.XDG_DATA_HOME || path.join(os.homedir(), '.local/share');
  return path.join(dataHome, 'applications');
}

export async function installMenuEntry(options: MenuEntryOptions & { targetDir: string }): Promise<string> {
  await mkdir(options.targetDir, { recursive: true });
  const file = path.join(options.targetDir, MENU_ENTRY_FILE);
  await writeFile(file, menuEntryContent(options));
  return file;
}

export const WINDOWS_SHORTCUT_FILE = 'Vexel for Claude.lnk';
export const WINDOWS_APP_USER_MODEL_ID = 'io.github.91kr7.vexel-for-claude';
// Electron takes the notification activator from the shortcut: with none it writes the shortcut again, without arguments.
export const WINDOWS_TOAST_ACTIVATOR_CLSID = '{7C0B6A52-3E0D-4C1B-9F64-5D2A8E91B7F3}';
// The shortcut Electron creates when its executable still has the original product name.
export const WINDOWS_ELECTRON_SHORTCUT_FILE = 'Electron.lnk';
// A shortcut cannot set environment variables: the Node path reaches the app as a command line switch.
export const NODE_PATH_SWITCH = '--ai-client-node';

export interface WindowsShortcut {
  target: string;
  args: string;
  workingDirectory: string;
  icon: string;
  description: string;
  appUserModelId: string;
  toastActivatorClsid: string;
}

/** Quotes one argument so that CommandLineToArgvW gives it back unchanged. */
export function windowsCommandLineArgument(value: string): string {
  if (value !== '' && !/[\s"]/.test(value)) return value;
  const escaped = value.replace(/(\\*)"/g, '$1$1\\"').replace(/(\\+)$/, '$1$1');
  return `"${escaped}"`;
}

export function windowsShortcut({ repoRoot, electronPath, nodePath }: MenuEntryOptions): WindowsShortcut {
  return {
    target: electronPath,
    args: [repoRoot, `${NODE_PATH_SWITCH}=${nodePath}`].map(windowsCommandLineArgument).join(' '),
    // Electron accepts the shortcut only with the folder of its executable here.
    workingDirectory: path.win32.dirname(electronPath),
    icon: path.win32.join(repoRoot, 'src', 'desktop', 'icons', 'vexel-for-claude.ico'),
    description: 'Manage Claude Code sessions',
    appUserModelId: WINDOWS_APP_USER_MODEL_ID,
    toastActivatorClsid: WINDOWS_TOAST_ACTIVATOR_CLSID,
  };
}

/** The Node path given to the app by the shortcut, if any. */
export function nodePathSwitchValue(argv: readonly string[]): string | undefined {
  const prefix = `${NODE_PATH_SWITCH}=`;
  const value = argv.find((arg) => arg.startsWith(prefix))?.slice(prefix.length);
  return value || undefined;
}

// WScript.Shell cannot set the AppUserModelID: the shortcut is written through IShellLinkW and IPropertyStore.
// The values come from environment variables, so no value is ever put in the script.
const SHORTCUT_SCRIPT = String.raw`
$ErrorActionPreference = 'Stop'
Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;
using System.Runtime.InteropServices.ComTypes;
using System.Text;
[ComImport, Guid("000214F9-0000-0000-C000-000000000046"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IShellLinkW {
  void GetPath([Out, MarshalAs(UnmanagedType.LPWStr)] StringBuilder file, int max, IntPtr data, uint flags);
  void GetIDList(out IntPtr list);
  void SetIDList(IntPtr list);
  void GetDescription([Out, MarshalAs(UnmanagedType.LPWStr)] StringBuilder name, int max);
  void SetDescription([MarshalAs(UnmanagedType.LPWStr)] string name);
  void GetWorkingDirectory([Out, MarshalAs(UnmanagedType.LPWStr)] StringBuilder dir, int max);
  void SetWorkingDirectory([MarshalAs(UnmanagedType.LPWStr)] string dir);
  void GetArguments([Out, MarshalAs(UnmanagedType.LPWStr)] StringBuilder args, int max);
  void SetArguments([MarshalAs(UnmanagedType.LPWStr)] string args);
  void GetHotkey(out short key);
  void SetHotkey(short key);
  void GetShowCmd(out int show);
  void SetShowCmd(int show);
  void GetIconLocation([Out, MarshalAs(UnmanagedType.LPWStr)] StringBuilder icon, int max, out int index);
  void SetIconLocation([MarshalAs(UnmanagedType.LPWStr)] string icon, int index);
  void SetRelativePath([MarshalAs(UnmanagedType.LPWStr)] string path, uint reserved);
  void Resolve(IntPtr window, uint flags);
  void SetPath([MarshalAs(UnmanagedType.LPWStr)] string file);
}
[StructLayout(LayoutKind.Sequential, Pack = 4)]
struct PropertyKey { public Guid FormatId; public uint PropertyId; }
[ComImport, Guid("886D8EEB-8CF2-4446-8D02-CDBA1DBDCF99"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IPropertyStore {
  void GetCount(out uint count);
  void GetAt(uint index, out PropertyKey key);
  void GetValue(ref PropertyKey key, IntPtr value);
  void SetValue(ref PropertyKey key, IntPtr value);
  void Commit();
}
public static class AiClientShortcut {
  [DllImport("ole32.dll")] static extern int PropVariantClear(IntPtr value);
  public static void Write(string file, string target, string args, string dir, string icon, string description, string appId, string activator) {
    var link = (IShellLinkW)Activator.CreateInstance(Type.GetTypeFromCLSID(new Guid("00021401-0000-0000-C000-000000000046")));
    link.SetPath(target);
    link.SetArguments(args);
    link.SetWorkingDirectory(dir);
    link.SetIconLocation(icon, 0);
    link.SetDescription(description);
    var store = (IPropertyStore)link;
    SetProperty(store, 5, 31, Marshal.StringToCoTaskMemUni(appId));
    IntPtr clsid = Marshal.AllocCoTaskMem(16);
    Marshal.Copy(new Guid(activator).ToByteArray(), 0, clsid, 16);
    SetProperty(store, 26, 72, clsid);
    store.Commit();
    ((IPersistFile)link).Save(file, true);
  }
  // True when the shortcut has the given AppUserModelID.
  public static bool HasAppId(string file, string appId) {
    var link = Activator.CreateInstance(Type.GetTypeFromCLSID(new Guid("00021401-0000-0000-C000-000000000046")));
    ((IPersistFile)link).Load(file, 0);
    var key = AppUserModelKey(5);
    IntPtr value = EmptyVariant();
    try {
      ((IPropertyStore)link).GetValue(ref key, value);
      return Marshal.ReadInt16(value, 0) == 31 && Marshal.PtrToStringUni(Marshal.ReadIntPtr(value, 8)) == appId;
    } finally {
      PropVariantClear(value);
      Marshal.FreeCoTaskMem(value);
    }
  }
  static PropertyKey AppUserModelKey(uint id) {
    return new PropertyKey { FormatId = new Guid("9F4C2855-9F79-4B39-A8D0-E1D42DE1D5F3"), PropertyId = id };
  }
  static IntPtr EmptyVariant() {
    IntPtr value = Marshal.AllocCoTaskMem(24);
    for (int i = 0; i < 24; i++) Marshal.WriteByte(value, i, 0);
    return value;
  }
  // The variant owns the pointer: PropVariantClear frees it.
  static void SetProperty(IPropertyStore store, uint id, short type, IntPtr pointer) {
    var key = AppUserModelKey(id);
    IntPtr value = EmptyVariant();
    try {
      Marshal.WriteInt16(value, 0, type);
      Marshal.WriteIntPtr(value, 8, pointer);
      store.SetValue(ref key, value);
    } finally {
      PropVariantClear(value);
      Marshal.FreeCoTaskMem(value);
    }
  }
}
'@
[AiClientShortcut]::Write($env:AI_CLIENT_SHORTCUT_FILE, $env:AI_CLIENT_SHORTCUT_TARGET, $env:AI_CLIENT_SHORTCUT_ARGS, $env:AI_CLIENT_SHORTCUT_DIR, $env:AI_CLIENT_SHORTCUT_ICON, $env:AI_CLIENT_SHORTCUT_DESCRIPTION, $env:AI_CLIENT_SHORTCUT_APP_ID, $env:AI_CLIENT_SHORTCUT_ACTIVATOR)
$old = $env:AI_CLIENT_SHORTCUT_OLD_FILE
if (Test-Path -LiteralPath $old -PathType Leaf) {
  $ours = $false
  try { $ours = [AiClientShortcut]::HasAppId($old, $env:AI_CLIENT_SHORTCUT_APP_ID) } catch { }
  if ($ours) { Remove-Item -LiteralPath $old -Force }
}
# A caught error above must not become the exit code.
exit 0
`;

function writeWindowsShortcut(file: string, oldFile: string, shortcut: WindowsShortcut): Promise<void> {
  const systemRoot = process.env.SystemRoot || 'C:\\Windows';
  const powershell = path.win32.join(systemRoot, 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
  const script = Buffer.from(SHORTCUT_SCRIPT, 'utf16le').toString('base64');
  const env = {
    ...process.env,
    AI_CLIENT_SHORTCUT_FILE: file,
    AI_CLIENT_SHORTCUT_OLD_FILE: oldFile,
    AI_CLIENT_SHORTCUT_TARGET: shortcut.target,
    AI_CLIENT_SHORTCUT_ARGS: shortcut.args,
    AI_CLIENT_SHORTCUT_DIR: shortcut.workingDirectory,
    AI_CLIENT_SHORTCUT_ICON: shortcut.icon,
    AI_CLIENT_SHORTCUT_DESCRIPTION: shortcut.description,
    AI_CLIENT_SHORTCUT_APP_ID: shortcut.appUserModelId,
    AI_CLIENT_SHORTCUT_ACTIVATOR: shortcut.toastActivatorClsid,
  };
  return new Promise((resolve, reject) => {
    execFile(powershell, ['-NoProfile', '-NonInteractive', '-EncodedCommand', script], { env, windowsHide: true }, (error, _stdout, stderr) => {
      if (error) reject(new Error(`Cannot write the shortcut ${file}: ${stderr.trim() || error.message}`));
      else resolve();
    });
  });
}

export async function installWindowsShortcut(options: MenuEntryOptions & { targetDir: string }): Promise<string> {
  await mkdir(options.targetDir, { recursive: true });
  const file = path.win32.join(options.targetDir, WINDOWS_SHORTCUT_FILE);
  const oldFile = path.win32.join(options.targetDir, WINDOWS_ELECTRON_SHORTCUT_FILE);
  await writeWindowsShortcut(file, oldFile, windowsShortcut(options));
  return file;
}
