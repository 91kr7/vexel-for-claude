import { useEffect, useSyncExternalStore } from 'react';
import { wake } from './wake-signal';

const CHECK_LIMIT_MS = 5000;
const CHECK_INTERVAL_MS = 10_000;
// One failure is common when the phone wakes up.
const FAILURES_IN_A_ROW = 2;

interface Check {
  answer: Promise<boolean | undefined>;
  stop(): void;
}

const listeners = new Set<() => void>();
let unreachable = false;
let failures = 0;
let running: Check | undefined;

function setUnreachable(value: boolean): void {
  if (value === unreachable) return;
  unreachable = value;
  for (const listener of [...listeners]) listener();
}

function record(answered: boolean): void {
  if (!answered) {
    failures += 1;
    if (failures >= FAILURES_IN_A_ROW) setUnreachable(true);
    return;
  }
  failures = 0;
  if (!unreachable) return;
  setUnreachable(false);
  // The live connections can stay open for minutes after the PC went off.
  wake();
}

async function ask(signal: AbortSignal): Promise<boolean> {
  try {
    await fetch('/api/access-kind', { signal });
    return true;
  } catch {
    return false;
  }
}

function startCheck(): Check {
  const controller = new AbortController();
  const limit = setTimeout(() => controller.abort(), CHECK_LIMIT_MS);
  const check: Check = {
    answer: ask(controller.signal).then((answered) => {
      clearTimeout(limit);
      if (running !== check) return undefined;
      running = undefined;
      record(answered);
      return answered;
    }),
    stop: () => {
      running = undefined;
      controller.abort();
    },
  };
  return check;
}

/** Whether the PC answers. Joins the running check; `undefined` when that check was stopped. */
export function checkReach(): Promise<boolean | undefined> {
  running ??= startCheck();
  return running.answer;
}

export function showUnreachable(): void {
  setUnreachable(true);
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Checks the PC while active and visible. `true` while the PC cannot be reached. */
export function useReachCheck(active: boolean): boolean {
  useEffect(() => {
    if (!active) return;
    let timer: ReturnType<typeof setInterval> | undefined;
    const follow = () => {
      clearInterval(timer);
      running?.stop();
      failures = 0;
      if (document.visibilityState === 'hidden') return;
      void checkReach();
      timer = setInterval(() => void checkReach(), CHECK_INTERVAL_MS);
    };
    follow();
    document.addEventListener('visibilitychange', follow);
    return () => {
      document.removeEventListener('visibilitychange', follow);
      clearInterval(timer);
      running?.stop();
      failures = 0;
      setUnreachable(false);
    };
  }, [active]);
  return useSyncExternalStore(subscribe, () => unreachable, () => false);
}
