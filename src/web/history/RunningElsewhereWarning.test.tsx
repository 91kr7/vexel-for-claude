import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { RunningElsewhereWarning } from './RunningElsewhereWarning';

const buttonLabels = (html: string) => [...html.matchAll(/<button([^>]*)>([\s\S]*?)<\/button>/g)].map((m) => m[1]?.match(/\saria-label="([^"]*)"/)?.[1] ?? m[2]?.replace(/<[^>]*>/g, '').trim());

describe('RunningElsewhereWarning', () => {
  // plan-claude_sessions_client/REQ-27
  it('is a modal alert dialog with the title, the risk text and the buttons "Cancel" and "Resume Anyway"', () => {
    const html = renderToStaticMarkup(<RunningElsewhereWarning onConfirm={() => {}} onCancel={() => {}} />);
    expect(html).toContain('role="alertdialog"');
    expect(html).toContain('aria-modal="true"');
    expect(html).toContain('Session Running in a Terminal');
    expect(html).toContain(
      'This session is still running in another terminal. If you resume it here too, the two instances can damage the conversation.',
    );
    expect(buttonLabels(html)).toEqual(['Close (Esc)', 'Cancel', 'Resume Anyway']);
  });
});
