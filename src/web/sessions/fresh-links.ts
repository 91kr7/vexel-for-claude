import type { Terminal } from '@xterm/xterm';

/** xterm.js remembers the links of the row under the pointer, also after its text changed: they are read again at the next pointer event. */
export function keepLinksFresh(terminal: Terminal, container: HTMLElement, signal: AbortSignal): void {
  const screen = container.querySelector('.xterm-screen');
  if (!screen) return;
  let outdated = false;
  const subscription = terminal.onRender(() => {
    outdated = true;
  });
  signal.addEventListener('abort', () => subscription.dispose());

  const readLinksAgain = (event: Event) => {
    if (!outdated) return;
    outdated = false;
    const { clientX, clientY, altKey } = event as MouseEvent;
    const { top, bottom } = screen.getBoundingClientRect();
    const otherRowY = clientY < (top + bottom) / 2 ? bottom : top;
    // Only a move to another row and back drops the remembered links. No bubbling: the CLI and the selection never see it.
    for (const y of [otherRowY, clientY]) {
      screen.dispatchEvent(new MouseEvent('mousemove', { clientX, clientY: y, altKey, bubbles: false }));
    }
  };
  for (const type of ['mousemove', 'mousedown', 'mouseup']) {
    screen.addEventListener(type, readLinksAgain, { capture: true, signal });
  }
}
