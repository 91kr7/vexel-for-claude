import { createHash } from 'node:crypto';

export type StartupState = { kind: 'loading' } | { kind: 'error'; outputLines: readonly string[] };

const STYLE = `
  :root { color-scheme: light; }
  html, body { height: 100%; margin: 0; }
  body {
    display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 16px;
    padding: 80px 32px 32px; box-sizing: border-box;
    background: #f3f5f8; color: #0f172a;
    font: 14px/20px 'Roboto Flex', Roboto, system-ui, sans-serif;
  }
  .title-bar {
    position: fixed; top: 0; left: 0; right: 0; height: 38px; box-sizing: border-box;
    display: flex; align-items: center; padding: 0 20px;
    background: #f6f8fb; border-bottom: 1px solid rgba(15, 23, 42, 0.08);
    -webkit-app-region: drag;
  }
  .window-buttons {
    display: flex; gap: 9px;
    -webkit-app-region: no-drag;
  }
  .window-button {
    position: relative; display: flex; align-items: center; justify-content: center; box-sizing: border-box;
    width: 14px; height: 14px; padding: 0; border: none; border-radius: 50%;
    color: var(--window-symbol); background-color: var(--window-colour);
    background-image: radial-gradient(circle at 50% 80%, var(--window-glow), var(--window-colour) 55%, var(--window-rim) 100%);
    cursor: pointer; box-shadow: inset 0 0 0 0.5px var(--window-border), 0 1px 1.5px rgb(0 0 0 / 0.1);
    transition: transform 0.4s, color 0.4s;
  }
  .window-button::before {
    content: ''; position: absolute; inset: 0; border-radius: 50%;
    background-image: radial-gradient(circle at 50% 80%, var(--window-pressed-glow), var(--window-pressed) 70%);
    box-shadow: 0 0 3px 1px var(--window-halo); opacity: 0; pointer-events: none;
    transition: opacity 0.4s;
  }
  .window-button:active:hover {
    z-index: 1; transform: scale(1.12); color: var(--window-symbol-pressed); transition-duration: 0.12s;
  }
  .window-button:active:hover::before { opacity: 1; transition-duration: 0.12s; }
  .window-button:focus-visible { outline: 2px solid #2563eb; outline-offset: 2px; }
  .window-close {
    --window-colour: #fa6e64; --window-border: #c4241b; --window-symbol: #9a0000;
    --window-glow: #fca39a; --window-rim: #e4554a; --window-pressed: #ff9c90; --window-pressed-glow: #ffc4bc;
    --window-halo: rgb(255 120 110 / 0.55); --window-symbol-pressed: #d40000;
  }
  .window-minimize {
    --window-colour: #f9bb2c; --window-border: #b0690a; --window-symbol: #b03f00;
    --window-glow: #fdd862; --window-rim: #eaa21c; --window-pressed: #fdf843; --window-pressed-glow: #fdfd78;
    --window-halo: rgb(250 230 60 / 0.6); --window-symbol-pressed: #ff5300;
  }
  .window-maximize {
    --window-colour: #62cc32; --window-border: #23800a; --window-symbol: #2a6a00;
    --window-glow: #a0e27a; --window-rim: #4cb522; --window-pressed: #8eea5c; --window-pressed-glow: #c2f79e;
    --window-halo: rgb(120 220 80 / 0.55); --window-symbol-pressed: #1f9900;
  }
  .window-button svg {
    position: relative; width: 8px; height: 8px; fill: none; stroke: currentColor; stroke-width: 1.75;
    stroke-linecap: round; visibility: hidden;
  }
  .window-button .triangles { fill: currentColor; stroke: none; }
  .window-buttons:hover svg { visibility: visible; }
  .window-buttons.inactive:not(:hover) .window-button {
    --window-colour: #d4d4d4; --window-border: #b4b4b4; background-image: none; box-shadow: inset 0 0 0 0.5px var(--window-border);
  }
  .window-maximize.maximized .maximize-symbol, .window-maximize:not(.maximized) .restore-symbol { display: none; }
  .spinner {
    width: 24px; height: 24px; border-radius: 50%;
    border: 3px solid #e9eef5; border-top-color: #2563eb;
    animation: spin 0.9s linear infinite;
  }
  @keyframes spin { to { transform: rotate(360deg); } }
  .message { margin: 0; color: #475569; }
  .error { margin: 0; color: #b81c1c; font-weight: 600; }
  .output {
    margin: 0; max-width: min(960px, 100%); max-height: 60vh; overflow: auto;
    padding: 12px 16px; border: 1px solid rgba(15, 23, 42, 0.14); border-radius: 8px; background: #f6f8fb;
    color: #5c6a7f; font: 12px/18px 'Roboto Mono', ui-monospace, monospace; white-space: pre-wrap;
  }
`;

const SVG_OPEN = '<svg viewBox="0 0 8 8" aria-hidden="true" focusable="false"';

// Symbols copied from the dot glyphs of IconSet.
const WINDOW_BUTTONS = `<div class="window-buttons">\
<button type="button" class="window-button window-close" id="window-close" aria-label="Close">${SVG_OPEN}><path d="M1 1l6 6M7 1L1 7"/></svg></button>\
<button type="button" class="window-button window-minimize" id="window-minimize" aria-label="Minimize">${SVG_OPEN}><path d="M0.875 4h6.25"/></svg></button>\
<button type="button" class="window-button window-maximize" id="window-maximize" aria-label="Maximize">\
${SVG_OPEN} class="maximize-symbol"><path class="triangles" d="M0.5 0.5H6L0.5 6zM7.5 7.5H2L7.5 2z"/></svg>\
${SVG_OPEN} class="restore-symbol"><path class="triangles" d="M3.5 3.5V0L0 3.5zM4.5 4.5V8L8 4.5z"/></svg>\
</button></div>`;

const SCRIPT = `
const bridge = window.desktopBridge;
const maximize = document.getElementById('window-maximize');
const group = document.querySelector('.window-buttons');
window.addEventListener('blur', () => group.classList.add('inactive'));
window.addEventListener('focus', () => group.classList.remove('inactive'));
group.classList.toggle('inactive', !document.hasFocus());
const showMaximized = (maximized) => {
  maximize.classList.toggle('maximized', maximized);
  maximize.setAttribute('aria-label', maximized ? 'Restore' : 'Maximize');
};
if (bridge) {
  document.getElementById('window-close').addEventListener('click', () => bridge.closeWindow());
  document.getElementById('window-minimize').addEventListener('click', () => bridge.minimizeWindow());
  maximize.addEventListener('click', () => bridge.toggleMaximizeWindow());
  bridge.onWindowMaximizedChange(showMaximized);
  bridge.isWindowMaximized().then(showMaximized);
}
`;
const SCRIPT_HASH = createHash('sha256').update(SCRIPT).digest('base64');

function escapeHtml(text: string): string {
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function body(state: StartupState): string {
  if (state.kind === 'loading') {
    return '<div class="spinner" aria-hidden="true"></div><p class="message" role="status">Starting the backend…</p>';
  }
  const output = state.outputLines.map(escapeHtml).join('\n');
  return `<p class="error" role="alert">The backend could not start.</p><pre class="output">${output}</pre>`;
}

export function startupPageHtml(state: StartupState): string {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'sha256-${SCRIPT_HASH}'">
<title>Vexel for Claude</title>
<style>${STYLE}</style>
</head>
<body><div class="title-bar">${WINDOW_BUTTONS}</div>${body(state)}<script>${SCRIPT}</script></body>
</html>
`;
}

export function startupPageUrl(state: StartupState): string {
  return `data:text/html;charset=utf-8,${encodeURIComponent(startupPageHtml(state))}`;
}
