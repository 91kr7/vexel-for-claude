type ArrowCode = 'A' | 'B' | 'C' | 'D';

const KEYS: { label: string; data?: string; arrow?: ArrowCode }[] = [
  { label: 'Esc', data: '\x1b' },
  { label: '←', arrow: 'D' },
  { label: '↑', arrow: 'A' },
  { label: '↓', arrow: 'B' },
  { label: '→', arrow: 'C' },
  { label: 'Ctrl+C', data: '\x03' },
];

interface TerminalKeyBarProps {
  /** Whether the terminal is in application cursor mode; read at each tap. */
  applicationCursorKeys: () => boolean;
  onKey: (data: string) => void;
}

export function TerminalKeyBar({ applicationCursorKeys, onKey }: TerminalKeyBarProps) {
  return (
    <div className="terminal-key-bar" role="group" aria-label="Terminal Keys">
      {KEYS.map(({ label, data, arrow }) => (
        <button
          key={label}
          type="button"
          className="button-neutral terminal-key"
          // The focus, and so the on-screen keyboard, stays where it is.
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => onKey(data ?? `\x1b${applicationCursorKeys() ? 'O' : '['}${arrow}`)}
        >
          {label}
        </button>
      ))}
    </div>
  );
}
