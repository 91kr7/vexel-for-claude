const windowSize = () => `${window.innerWidth}x${window.innerHeight}`;

let followedSize = '';

if (typeof window !== 'undefined') {
  followedSize = windowSize();
  window.addEventListener('resize', () => {
    followedSize = windowSize();
  });
}

/**
 * The styles take a new window size before the components get its events: a layout measured in between is wrong.
 * `undefined` when the layout is finished, else a promise of the next frame, when it is.
 */
export function unfinishedLayout(): Promise<void> | undefined {
  if (windowSize() === followedSize) return undefined;
  return new Promise((resolve) => {
    requestAnimationFrame(() => {
      followedSize = windowSize();
      resolve();
    });
  });
}
