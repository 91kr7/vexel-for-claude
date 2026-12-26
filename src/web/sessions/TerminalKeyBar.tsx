import { type MouseEvent, useLayoutEffect, useRef } from 'react';
import type { OpenRequest } from './live-session-store';

type ArrowCode = 'A' | 'B' | 'C' | 'D';

const DEFAULT_ANSWERS = ['', '', ''];
const ANSWER_NAME_LENGTH = 60;
// The answer keys push the other keys away: a tap already on its way must not answer.
const ANSWER_TAP_DELAY_MS = 500;
const KEYS: { label: string; data?: string; arrow?: ArrowCode }[] = [
  { label: 'Esc', data: '\x1b' },
  { label: 'Tab', data: '\t' },
  { label: 'Enter', data: '\r' },
  // Ctrl+X, then Ctrl+S.
  { label: 'Send now', data: '\x18\x13' },
  { label: '↑', arrow: 'A' },
  { label: '↓', arrow: 'B' },
  { label: '←', arrow: 'D' },
  { label: '→', arrow: 'C' },
  { label: 'Ctrl+C', data: '\x03' },
];

function answerName(number: number, text: string): string {
  if (text === '') return String(number);
  return `${number}, ${text.length > ANSWER_NAME_LENGTH ? `${text.slice(0, ANSWER_NAME_LENGTH - 1).trimEnd()}…` : text}`;
}

interface TerminalKeyBarProps {
  /** Whether the terminal is in application cursor mode; read at each tap. */
  applicationCursorKeys: () => boolean;
  /** The open permission: one key for each of its options comes first. */
  answers?: Pick<OpenRequest, 'list' | 'options'> | undefined;
  onAnswer?: (list: number, option: number) => void;
  onKey: (data: string) => void;
}

export function TerminalKeyBar({ applicationCursorKeys, answers, onAnswer, onKey }: TerminalKeyBarProps) {
  const rowRef = useRef<HTMLDivElement>(null);
  const answersSince = useRef(0);
  useLayoutEffect(() => {
    if (answers?.list === undefined) return;
    answersSince.current = performance.now();
    if (rowRef.current) rowRef.current.scrollLeft = 0;
  }, [answers?.list]);
  // A click made with the keyboard has no `detail`.
  const isEarlyTap = (event: MouseEvent) => event.detail > 0 && performance.now() - answersSince.current < ANSWER_TAP_DELAY_MS;

  const answer = (event: MouseEvent, list: number, option: number) => {
    if (isEarlyTap(event)) return;
    answersSince.current = performance.now();
    onAnswer?.(list, option);
  };

  const key = (label: string, className: string, onClick: (event: MouseEvent) => void, name?: string) => (
    <button
      key={label}
      type="button"
      className={className}
      aria-label={name}
      // The focus, and so the on-screen keyboard, stays where it is.
      onMouseDown={(event) => event.preventDefault()}
      onClick={onClick}
    >
      {label}
    </button>
  );

  return (
    <div className="terminal-key-bar" role="group" aria-label="Terminal Keys" ref={rowRef}>
      {answers &&
        (answers.options.length > 0 ? answers.options : DEFAULT_ANSWERS).map((text, index) =>
          key(
            String(index + 1),
            'button-attn terminal-key terminal-answer-key',
            (event) => answer(event, answers.list, index + 1),
            answerName(index + 1, text),
          ),
        )}
      {KEYS.map(({ label, data, arrow }) =>
        key(label, 'button-neutral terminal-key', () => onKey(data ?? `\x1b${applicationCursorKeys() ? 'O' : '['}${arrow}`)),
      )}
    </div>
  );
}
