// @vitest-environment jsdom
// plan-unified_ui, batch projects-and-start: the entries of the "⋯" menu of a project, and where the focus goes.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { keydown, mount, run, unmountAll } from '../settings/settings-test-support';
import { ProjectMenu } from './ProjectMenu';
import type { Project } from './project-list-store';

afterEach(() => {
  unmountAll();
  vi.unstubAllGlobals();
});

const PROJECT: Project = { folder: '/home/u/shop-api', lastActivity: '2026-12-26T10:00:00.000Z', available: true, favorite: false };

function openMenu(extra: Partial<Project> = {}, focusButton = true) {
  const calls: string[] = [];
  vi.stubGlobal('fetch', vi.fn(async (url: string) => {
    calls.push(url);
    return new Response(null, { status: 204 });
  }));
  const host = mount(
    <ProjectMenu
      project={{ ...PROJECT, ...extra }}
      onNewSession={() => calls.push('new')}
      onResumeSession={() => calls.push('resume')}
      onToggleFavorite={() => calls.push('favorite')}
      onRemoveFailedChange={() => {}}
    />,
  );
  const button = host.querySelector('button')!;
  // As with the keyboard: `click()` alone does not focus the button in jsdom.
  if (focusButton) button.focus();
  run(() => button.click());
  return { button, calls };
}

const entries = () => [...document.querySelectorAll<HTMLButtonElement>('[role="dialog"] .menu-item')];
const entry = (name: string) => entries().find((item) => item.textContent?.trim() === name)!;

describe('ProjectMenu', () => {
  // plan-unified_ui/REQ-40
  it.each([
    [false, 'Add to favorites'],
    [true, 'Remove from favorites'],
  ])('with favorite %s has its four entries, with "%s"', (favorite, name) => {
    const { button } = openMenu({ favorite });
    expect(button.getAttribute('aria-label')).toBe('Actions for shop-api');
    expect(button.getAttribute('aria-expanded')).toBe('true');
    expect(entries().map((item) => item.textContent?.trim())).toEqual(['New session', 'Resume a session', name, 'Remove from the list']);
    expect(entries().every((item) => !item.disabled)).toBe(true);
  });

  // plan-unified_ui/REQ-40, REQ-42, REQ-43
  it.each([
    ['New session', 'new'],
    ['Resume a session', 'resume'],
    ['Add to favorites', 'favorite'],
    ['Remove from the list', '/api/projects/remove'],
  ])('"%s" closes the menu, gives the focus back and runs only its action', (name, call) => {
    const { button, calls } = openMenu();
    run(() => entry(name).click());
    expect(calls).toEqual([call]);
    expect(button.getAttribute('aria-expanded')).toBe('false');
    expect(document.activeElement).toBe(button);
  });

  // plan-unified_ui/REQ-44
  it('with a missing folder disables "New session" only', () => {
    const { calls } = openMenu({ available: false });
    expect(entries().map((item) => item.disabled)).toEqual([true, false, false, false]);
    run(() => entry('New session').click());
    expect(calls).toEqual([]);
  });

  // plan-unified_ui/REQ-88
  it('Esc closes the menu, runs nothing and gives the focus back', () => {
    const { button, calls } = openMenu();
    keydown(document.activeElement!, 'Escape');
    expect(button.getAttribute('aria-expanded')).toBe('false');
    expect(document.activeElement).toBe(button);
    expect(calls).toEqual([]);
  });

  // plan-unified_ui/REQ-88: Safari focuses no button on a click or a tap
  it.each([
    ['Esc', () => keydown(document.activeElement!, 'Escape')],
    ['the close button', () => run(() => document.querySelector<HTMLButtonElement>('[aria-label="Close (Esc)"]')!.click())],
    ['a click outside', () => run(() => document.querySelector<HTMLElement>('.modal-backdrop')!.click())],
  ])('%s gives the focus to the button also when the click did not focus it', (_way, close) => {
    const { button, calls } = openMenu({}, false);
    expect(document.activeElement).not.toBe(button);
    close();
    expect(button.getAttribute('aria-expanded')).toBe('false');
    expect(document.activeElement).toBe(button);
    expect(calls).toEqual([]);
  });
});
