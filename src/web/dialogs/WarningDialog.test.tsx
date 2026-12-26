import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { WarningDialog } from './WarningDialog';

const render = (accent?: 'error' | 'attn') =>
  renderToStaticMarkup(
    <WarningDialog title="Azione rischiosa" description="Testo del rischio." primaryLabel="Procedi" onPrimary={() => {}} onCancel={() => {}} accent={accent}>
      <p>Contenuto</p>
    </WarningDialog>,
  );

describe('WarningDialog', () => {
  // plan-claude_sessions_client-ui_redesign/REQ-28, WarningDialog: role alertdialog, modal
  it('is a modal alert dialog', () => {
    const html = render();
    expect(html).toMatch(/<[a-z]+\b[^>]*\srole="alertdialog"[^>]*\saria-modal="true"|<[a-z]+\b[^>]*\saria-modal="true"[^>]*\srole="alertdialog"/);
    expect(html).not.toContain('role="dialog"');
  });
});
