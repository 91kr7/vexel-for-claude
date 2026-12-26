export type SendHold = 'request' | 'panel';

export interface HoldSources {
  openRequest: unknown;
  showsAnswerList: () => boolean;
}

/** Why a message cannot go out now. `undefined` when it can. */
export function sendHoldOf({ openRequest, showsAnswerList }: HoldSources): SendHold | undefined {
  if (openRequest !== undefined) return 'request';
  return showsAnswerList() ? 'panel' : undefined;
}
