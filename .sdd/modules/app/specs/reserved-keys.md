---
module: app
component: ReservedKeys
type: configuration
---

# ReservedKeys

**Purpose** → the key combinations that Claude Code, the desktop (macOS on the Mac, Windows on a Windows backend) and the browser use, each with its owner. A shortcut can never take them.

## Contract

- `reservedKeyOwner(press) → 'Claude Code' | 'the desktop' | 'the browser' | 'macOS' | 'Windows' | null` → the owner of a press, or `null` when no one owns it. `press` is a KeyPress of the ShortcutMap.
- "alone" below → exactly the modifiers named, no other one, Meta included. The owners are checked in the order of the table; the first one that has the combination is returned.
- Linux (`isMacPage()` and `isWindowsBackend()` false) → this table. Every listed combination is without Meta, so any Meta press belongs to the desktop.

  | Owner | Combinations |
  |-------|--------------|
  | Claude Code | Ctrl + any letter, alone. Alt + B, D, F, O, P, T, Y, M or V, alone. Ctrl+Enter. Ctrl+Shift+- (`Minus`) |
  | the desktop | Any press with Meta (Super). Alt+Tab, Alt+Shift+Tab, Alt+F1, Alt+F2, Alt+F4, Alt+F7, Alt+F8, Alt+F10, Alt+Space. Ctrl+Alt + any arrow, also with Shift. Ctrl+Alt+T, Ctrl+Alt+Delete |
  | the browser | Ctrl+Shift+T, Ctrl+Shift+N, Ctrl+Shift+W, Ctrl+Tab, Ctrl+Shift+Tab, Ctrl+PageUp, Ctrl+PageDown |

- macOS (`isMacPage()` true) → this table. Meta is Cmd, Alt is Option.

  | Owner | Combinations |
  |-------|--------------|
  | Claude Code | the same as on Linux |
  | macOS | Cmd + any letter that the browser does not have below, alone (Cmd+Q, W, H, M, C, V, X, Z, A and the others). Cmd+Tab, Cmd+Shift+Tab, Cmd+` (`Backquote`), Cmd+, (`Comma`), Cmd+Space, Cmd+Option+Space. Cmd+Option+H, M, D, Esc. Cmd+Shift+Q, Z, 3, 4, 5, / (`Slash`). Ctrl+Cmd+Q, F, D, Space. Ctrl+Shift+Cmd+3, 4, 5. Ctrl + any arrow, also with Shift. Ctrl+Space, Ctrl+Option+Space |
  | the browser | Cmd+T, N, L, R, D, F, G, P, S, O, Y, alone. Cmd + 1 … 9, alone. Not Cmd+0: it is the app's own text-size key, as Ctrl+0 on Linux. Cmd+Shift+T, N, W. Cmd+[ and Cmd+]. Cmd+Option + Left, Right, I, J, C, U |
  - a Meta press that is not in the table → no owner, e.g. ⌃⌘N.

- Windows backend (`isMacPage()` false, `isWindowsBackend()` true) → this table. Meta is the Windows key.

  | Owner | Combinations |
  |-------|--------------|
  | Claude Code | the same as on Linux |
  | Windows | Any press with Meta. Any press with both Ctrl and Alt, with or without Shift (Windows reads Ctrl+Alt as AltGr). Alt+Tab, Alt+Shift+Tab, Alt+Esc, Alt+F4, Alt+Space. Ctrl+Esc, Ctrl+Shift+Esc |
  | the browser | the same as on Linux |

  - e.g. Ctrl+Alt+N, Alt+F4, Win+N → Windows. Alt+F2 → no owner.

- the keys are physical keys (`code`): Ctrl+T is `KeyT` on every layout.
- e.g. Ctrl+T, Ctrl+W, Ctrl+N → Claude Code, not the browser, by the order above.

## Requirements served

- `plan-settings_dialog/REQ-29`
- `plan-macos_support/REQ-52`, `plan-macos_support/REQ-53`, `plan-macos_support/REQ-56`
- `plan-windows_native/REQ-49`, `plan-windows_native/REQ-51`, `plan-windows_native/REQ-52`, `plan-windows_native/REQ-53`

## Dependencies

- PagePlatform
