// The "⋯" menu of the open session and of a project, for the specs that use one of their entries.
import { type Page, expect } from '@playwright/test';
import { currentView } from './motion';

export const moreActions = (page: Page) => currentView(page).getByRole('button', { name: 'More actions', exact: true });
export const sessionMenu = (page: Page) => page.locator('[role="dialog"].action-menu');

export async function openSessionMenu(page: Page): Promise<void> {
  await moreActions(page).click();
  await expect(sessionMenu(page)).toBeVisible();
}

export async function chooseInSessionMenu(page: Page, entry: string): Promise<void> {
  await openSessionMenu(page);
  await sessionMenu(page).getByRole('button', { name: entry, exact: true }).click();
}

export const projectActions = (page: Page, project: string) => page.getByRole('button', { name: `Actions for ${project}`, exact: true });

export async function chooseInProjectMenu(page: Page, project: string, entry: string): Promise<void> {
  await projectActions(page, project).click();
  await sessionMenu(page).getByRole('button', { name: entry, exact: true }).click();
}
