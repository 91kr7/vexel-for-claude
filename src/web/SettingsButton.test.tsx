// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SettingsButton } from './SettingsButton';
import { mount, run, unmountAll } from './settings/settings-test-support';
import { pageUserShortcutKeys } from './user-shortcut-keys';

afterEach(() => {
  unmountAll();
  pageUserShortcutKeys().restoreAll();
  vi.restoreAllMocks();
});

describe('SettingsButton', () => {
  // plan-settings_dialog/REQ-1, REQ-3: one button named "Settings", with the settings shortcut in its tooltip, opening a dialog
  it('is one native button named "Settings" with the tooltip "Settings (Alt+S)" and aria-haspopup dialog', () => {
    const host = mount(<SettingsButton onOpen={() => {}} />);
    const buttons = host.querySelectorAll('button');
    expect(buttons).toHaveLength(1);
    const button = buttons[0] as HTMLButtonElement;
    expect(button.type).toBe('button');
    expect(button.getAttribute('aria-label')).toBe('Settings');
    expect(button.getAttribute('aria-haspopup')).toBe('dialog');
    const tooltip = button.querySelector('.vx-tooltip');
    expect(tooltip?.textContent).toBe('Settings (Alt+S)');
    expect(tooltip?.getAttribute('aria-hidden')).toBe('true');
  });

  // plan-macos_support/REQ-54: on macOS the tooltip shows the Mac key of the settings
  it('shows the tooltip "Settings (⌃⌘S)" on macOS', () => {
    vi.spyOn(navigator, 'platform', 'get').mockReturnValue('MacIntel');
    const host = mount(<SettingsButton onOpen={() => {}} />);
    expect(host.querySelector('.vx-tooltip')?.textContent).toBe('Settings (⌃⌘S)');
  });

  // plan-unified_ui/REQ-8, spec SettingsButton: a visible name; the icon and the tooltip are decorative
  it('has a decorative icon and shows its name outside the hidden tooltip', () => {
    const host = mount(<SettingsButton onOpen={() => {}} />);
    expect(host.querySelector('svg')?.getAttribute('aria-hidden')).toBe('true');
    const clone = host.cloneNode(true) as HTMLElement;
    for (const hidden of clone.querySelectorAll('[aria-hidden="true"]')) hidden.remove();
    expect(clone.textContent?.trim()).toBe('Settings');
  });

  // plan-settings_dialog/REQ-4: a click calls onOpen and the button keeps the focus
  it('calls onOpen once on a click and keeps the focus', () => {
    const onOpen = vi.fn();
    const host = mount(<SettingsButton onOpen={onOpen} />);
    const button = host.querySelector('button') as HTMLButtonElement;
    button.focus();
    run(() => button.click());
    expect(onOpen).toHaveBeenCalledTimes(1);
    expect(document.activeElement).toBe(button);
    const press = new MouseEvent('mousedown', { bubbles: true, cancelable: true });
    button.dispatchEvent(press);
    expect(press.defaultPrevented, 'a mouse press does not move the focus away').toBe(false);
  });

  // plan-settings_dialog/REQ-37, REQ-38: the tooltip follows the keys of "Shortcut settings" at once
  it('changes the tooltip at once when the keys of "Shortcut settings" change', () => {
    const host = mount(<SettingsButton onOpen={() => {}} />);
    const tooltip = () => host.querySelector('.vx-tooltip')?.textContent;
    run(() => pageUserShortcutKeys().set('shortcut-settings', { code: 'F2', modifiers: ['Ctrl', 'Shift'] }));
    expect(tooltip()).toBe('Settings (Ctrl+Shift+F2)');
    run(() => pageUserShortcutKeys().restore('shortcut-settings'));
    expect(tooltip()).toBe('Settings (Alt+S)');
  });
});
