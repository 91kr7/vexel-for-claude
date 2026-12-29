import { useLayoutEffect, useRef } from 'react';
import { motionDurationMs } from '../motion/ExitPresence';
import type { SessionSummary } from './live-session-store';
import type { ArrivedRequest } from './request-follower';

const PULSES = 3;

// Not a CSS animation: that one starts again each time its element comes back on the page.
function playPulses(card: Element | null | undefined): Animation | undefined {
  const duration = motionDurationMs('--motion-pulse-cycle');
  const onScreen = card && card.getClientRects().length > 0;
  if (!onScreen || duration === 0) return undefined;
  return card.animate(
    { boxShadow: ['0 0 0 0 var(--request-pulse)', '0 0 0 9px transparent'] },
    { id: 'request-pulse', duration, iterations: PULSES, easing: 'ease-out' },
  );
}

const latestArrival = (requests: readonly ArrivedRequest[]) => requests[requests.length - 1]?.arrival ?? 0;

/** Plays the pulses once on the card of each request that arrives while the card is on screen and its session is not open. */
export function useRequestPulses(
  cardOf: (sessionId: string) => Element | null | undefined,
  requests: readonly ArrivedRequest[],
  sessions: readonly SessionSummary[],
  openSessionId: string | null,
): void {
  const handled = useRef(latestArrival(requests));
  const playing = useRef(new Map<string, Animation>());
  useLayoutEffect(() => {
    const waiting = new Set(sessions.filter((session) => session.state === 'needs_input' && session.id !== openSessionId).map((session) => session.id));
    for (const { sessionId, arrival } of requests) {
      if (arrival <= handled.current || !waiting.has(sessionId)) continue;
      playing.current.get(sessionId)?.cancel();
      const pulses = playPulses(cardOf(sessionId));
      if (pulses) playing.current.set(sessionId, pulses);
    }
    handled.current = Math.max(handled.current, latestArrival(requests));
    for (const [sessionId, pulses] of playing.current) {
      if (waiting.has(sessionId)) continue;
      pulses.cancel();
      playing.current.delete(sessionId);
    }
  }, [requests, sessions, openSessionId]);
}
