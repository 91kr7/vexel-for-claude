// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { LIST_HIDDEN_KEY, useListHidden } from './list-hidden-state';
import { mount, run, unmountAll } from './settings/settings-test-support';

let setHidden: (hidden: boolean) => void;
function Shown() {
  const [hidden, set] = useListHidden();
  setHidden = set;
  return <p>{hidden ? 'hidden' : 'visible'}</p>;
}

function stubStorage(saved: string | null, setItem: (key: string, value: string) => void = () => {}) {
  vi.stubGlobal('localStorage', { getItem: (key: string) => (key === LIST_HIDDEN_KEY ? saved : null), setItem });
}

const throwing = () => {
  throw new Error('storage blocked');
};

afterEach(() => {
  unmountAll();
  vi.unstubAllGlobals();
});

describe('ListHiddenState', () => {
  // plan-joined_list/REQ-13: visible with no saved choice
  it.each([
    ['true', 'hidden'],
    ['false', 'visible'],
    [null, 'visible'],
    ['yes', 'visible'],
  ])('with the saved text %j the first render is %s', (saved, expected) => {
    stubStorage(saved);
    expect(mount(<Shown />).textContent).toBe(expected);
  });

  // plan-joined_list/REQ-13: only its own key changes, so the saved width stays
  it('saves each choice under its own key', () => {
    const setItem = vi.fn();
    stubStorage(null, setItem);
    const host = mount(<Shown />);
    run(() => setHidden(true));
    expect(host.textContent).toBe('hidden');
    run(() => setHidden(false));
    expect(host.textContent).toBe('visible');
    expect(setItem.mock.calls).toEqual([
      ['ai-client.list-hidden', 'true'],
      ['ai-client.list-hidden', 'false'],
    ]);
  });

  // ListHiddenState "Contract": a storage that cannot be read or written
  it('starts visible and still hides the list in this page when the storage throws', () => {
    vi.stubGlobal('localStorage', { getItem: throwing, setItem: throwing });
    const host = mount(<Shown />);
    expect(host.textContent).toBe('visible');
    run(() => setHidden(true));
    expect(host.textContent).toBe('hidden');
  });
});
