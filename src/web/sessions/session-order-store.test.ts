import { describe, expect, it, vi } from 'vitest';
import type { LoadStatus, SessionState, SessionSummary } from './live-session-store';
import { SESSION_ORDER_KEY, SessionOrderStore } from './session-order-store';

const session = (id: string, state: SessionState, minute: number): SessionSummary => ({
  id,
  folder: `/projects/${id}`,
  label: id,
  state,
  lastActivity: `2026-11-06T10:${String(minute).padStart(2, '0')}:00.000Z`,
});

function memoryStorage(saved?: string) {
  const values = new Map<string, string>(saved === undefined ? [] : [[SESSION_ORDER_KEY, saved]]);
  return {
    values,
    getItem: vi.fn((key: string) => values.get(key) ?? null),
    setItem: vi.fn((key: string, value: string) => void values.set(key, value)),
  };
}

const savedOrder = (storage: ReturnType<typeof memoryStorage>) => JSON.parse(storage.values.get(SESSION_ORDER_KEY) ?? 'null') as unknown;

describe('SessionOrderStore', () => {
  // session-order-store spec: the order is saved under SESSION_ORDER_KEY
  it('uses the key "ai-client.session-order"', () => {
    expect(SESSION_ORDER_KEY).toBe('ai-client.session-order');
  });

  // session-order-store spec: no saved value, or a value that is not an order, gives an empty order
  it('starts from an empty order when the saved value is missing or not an order', () => {
    const unreadable = [
      undefined,
      'not json {',
      '[]',
      '42',
      'null',
      '"running"',
      '{"unknown-group":["a"]}',
      '{"running":"a"}',
      '{"running":["a",1]}',
    ];
    for (const saved of unreadable) {
      expect(new SessionOrderStore(memoryStorage(saved)).getSnapshot(), `saved value ${String(saved)}`).toEqual({});
    }
  });

  // session-order-store spec: a valid saved order is read under the key
  it('reads a valid saved order', () => {
    const order = { 'needs-input': ['e'], running: ['a', 'b'], external: [], ended: ['z'] };
    expect(new SessionOrderStore(memoryStorage(JSON.stringify(order))).getSnapshot()).toEqual(order);
  });

  // plan-claude_sessions_client-ui_redesign-material3_mock-studio_dark-english_ui-history_search-fixed_order/REQ-5
  it('applies the saved order to the first list after a reload, not the activity order', () => {
    const store = new SessionOrderStore(memoryStorage(JSON.stringify({ running: ['a', 'c', 'b'] })));
    store.update([session('a', 'idle', 1), session('b', 'idle', 59), session('c', 'idle', 3)], 'ready');
    expect(store.getSnapshot()).toEqual({ running: ['a', 'c', 'b'] });
  });

  // session-order-store invariant: a list received while loading or in error never changes the saved order
  it.each<LoadStatus>(['loading', 'error'])('changes and saves nothing while the status is %s', (status) => {
    const storage = memoryStorage(JSON.stringify({ running: ['a', 'b'] }));
    const store = new SessionOrderStore(storage);
    const before = store.getSnapshot();
    const listener = vi.fn();
    store.subscribe(listener);

    store.update([], status);
    store.update([session('c', 'idle', 1)], status);

    expect(store.getSnapshot()).toBe(before);
    expect(storage.setItem).not.toHaveBeenCalled();
    expect(listener).not.toHaveBeenCalled();
  });

  // plan-claude_sessions_client-ui_redesign-material3_mock-studio_dark-english_ui-history_search-fixed_order/REQ-5: a changed order is saved as JSON and the listeners are told
  it('saves a changed order under the key and calls the listeners once', () => {
    const storage = memoryStorage();
    const store = new SessionOrderStore(storage);
    const listener = vi.fn();
    store.subscribe(listener);

    store.update([session('a', 'idle', 1), session('b', 'working', 2)], 'ready');

    expect(store.getSnapshot()).toEqual({ running: ['b', 'a'] });
    expect(savedOrder(storage)).toEqual({ running: ['b', 'a'] });
    expect(storage.setItem).toHaveBeenCalledWith(SESSION_ORDER_KEY, expect.any(String));
    expect(listener).toHaveBeenCalledTimes(1);
  });

  // plan-keep_session_place/REQ-1: the store follows the order rule list after list
  it('keeps places on activity, appends new sessions and gives a session its place back after it waited', () => {
    const storage = memoryStorage();
    const store = new SessionOrderStore(storage);
    store.update([session('a', 'idle', 3), session('b', 'idle', 2), session('c', 'idle', 1)], 'ready');
    expect(store.getSnapshot()).toEqual({ running: ['a', 'b', 'c'] });

    store.update([session('a', 'idle', 3), session('b', 'idle', 2), session('c', 'working', 10)], 'ready');
    expect(store.getSnapshot()).toEqual({ running: ['a', 'b', 'c'] });

    store.update([session('a', 'idle', 3), session('b', 'idle', 2), session('c', 'working', 10), session('d', 'idle', 11)], 'ready');
    expect(store.getSnapshot()).toEqual({ running: ['a', 'b', 'c', 'd'] });

    store.update([session('a', 'idle', 3), session('b', 'needs_input', 12), session('c', 'working', 10), session('d', 'idle', 11)], 'ready');
    expect(store.getSnapshot()).toEqual({ 'needs-input': ['b'], running: ['a', 'b', 'c', 'd'] });

    store.update([session('a', 'idle', 3), session('b', 'idle', 13), session('c', 'working', 10), session('d', 'idle', 11)], 'ready');
    expect(store.getSnapshot()).toEqual({ running: ['a', 'b', 'c', 'd'] });
    expect(savedOrder(storage)).toEqual({ running: ['a', 'b', 'c', 'd'] });
  });

  // plan-keep_session_place/REQ-7
  it('keeps the place of a waiting session in a new store on the same storage, as after a reload', () => {
    const list = (state: SessionState) => [session('a', 'idle', 3), session('b', state, 2), session('c', 'idle', 1)];
    const storage = memoryStorage();
    const first = new SessionOrderStore(storage);
    first.update(list('idle'), 'ready');
    first.update(list('needs_input'), 'ready');

    const reloaded = new SessionOrderStore(storage);
    reloaded.update([], 'loading');
    reloaded.update(list('needs_input'), 'ready');
    reloaded.update(list('idle'), 'ready');

    expect(reloaded.getSnapshot()).toEqual({ running: ['a', 'b', 'c'] });
  });

  // plan-keep_session_place/REQ-11: the previous version saved a waiting session only in "Needs Input"
  it('applies an order saved by the previous version while a session waits', () => {
    const list = (state: SessionState) => [session('a', 'idle', 1), session('b', state, 9), session('c', 'idle', 3)];
    const store = new SessionOrderStore(memoryStorage(JSON.stringify({ 'needs-input': ['b'], running: ['a', 'c'] })));

    store.update(list('needs_input'), 'ready');
    expect(store.getSnapshot()).toEqual({ 'needs-input': ['b'], running: ['a', 'c'] });

    store.update(list('idle'), 'ready');
    expect(store.getSnapshot()).toEqual({ running: ['a', 'c', 'b'] });
  });

  // session-order-store spec: the same order saves nothing and calls no listener; the snapshot stays the same object
  it('saves nothing and calls no listener when the order does not change', () => {
    const storage = memoryStorage(JSON.stringify({ running: ['a', 'b'] }));
    const store = new SessionOrderStore(storage);
    const listener = vi.fn();
    store.subscribe(listener);
    const sessions = [session('a', 'idle', 1), session('b', 'working', 5)];

    store.update(sessions, 'ready');
    const first = store.getSnapshot();
    store.update([session('a', 'working', 9), session('b', 'idle', 6)], 'ready');

    expect(store.getSnapshot()).toBe(first);
    expect(first).toEqual({ running: ['a', 'b'] });
    expect(storage.setItem).not.toHaveBeenCalled();
    expect(listener).not.toHaveBeenCalled();
  });

  // session-order-store spec: getSnapshot gives the same object until the next change
  it('gives the same snapshot object until the order changes', () => {
    const store = new SessionOrderStore(memoryStorage());
    const empty = store.getSnapshot();
    expect(store.getSnapshot()).toBe(empty);
    store.update([session('a', 'idle', 1)], 'ready');
    const changed = store.getSnapshot();
    expect(changed).not.toBe(empty);
    expect(store.getSnapshot()).toBe(changed);
  });

  // session-order-store spec: a storage that refuses to save does not stop the new order
  it('still applies the new order when the storage refuses to save', () => {
    const storage = memoryStorage();
    storage.setItem.mockImplementation(() => {
      throw new DOMException('quota', 'QuotaExceededError');
    });
    const store = new SessionOrderStore(storage);
    const listener = vi.fn();
    store.subscribe(listener);

    expect(() => store.update([session('a', 'idle', 1), session('b', 'idle', 2)], 'ready')).not.toThrow();

    expect(store.getSnapshot()).toEqual({ running: ['b', 'a'] });
    expect(listener).toHaveBeenCalledTimes(1);
  });

  // session-order-store spec: unsubscribe stops the calls of the listener
  it('stops calling a listener after unsubscribe', () => {
    const store = new SessionOrderStore(memoryStorage());
    const kept = vi.fn();
    const dropped = vi.fn();
    store.subscribe(kept);
    const unsubscribe = store.subscribe(dropped);
    unsubscribe();

    store.update([session('a', 'idle', 1)], 'ready');

    expect(kept).toHaveBeenCalledTimes(1);
    expect(dropped).not.toHaveBeenCalled();
  });
});

describe('SessionOrderStore move', () => {
  const runningABC = () => [session('a', 'idle', 3), session('b', 'idle', 2), session('c', 'idle', 1)];

  function storeWith(order: Record<string, string[]>) {
    const storage = memoryStorage(JSON.stringify(order));
    const store = new SessionOrderStore(storage);
    const listener = vi.fn();
    store.subscribe(listener);
    return { storage, store, listener };
  }

  // plan-claude_sessions_client-ui_redesign-material3_mock-studio_dark-english_ui-history_search-fixed_order/REQ-6
  it.each([
    ['c', 0, ['c', 'a', 'b']],
    ['a', 1, ['b', 'a', 'c']],
    ['a', 2, ['b', 'c', 'a']],
    ['b', 0, ['b', 'a', 'c']],
  ])('moves %s to place %i and keeps the relative order of the others', (id, index, expected) => {
    const { storage, store, listener } = storeWith({ running: ['a', 'b', 'c'] });

    store.move(id, 'running', index);

    expect(store.getSnapshot()).toEqual({ running: expected });
    expect(savedOrder(storage)).toEqual({ running: expected });
    expect(listener).toHaveBeenCalledTimes(1);
  });

  // session-order-store spec: an index below 0 means the first place, past the end the last place
  it.each([
    [-1, ['c', 'a', 'b']],
    [-50, ['c', 'a', 'b']],
    [3, ['a', 'b', 'c']],
    [99, ['a', 'b', 'c']],
  ])('clamps index %i to the group', (index, expected) => {
    const { store } = storeWith({ running: ['c', 'a', 'b'] });
    store.move('c', 'running', index);
    expect(store.getSnapshot()).toEqual({ running: expected });
  });

  // session-order-store spec: the other groups do not change
  it('changes only the group of the move', () => {
    const { store } = storeWith({ 'needs-input': ['e', 'f'], running: ['a', 'b', 'c'], ended: ['z', 'y'] });
    const before = store.getSnapshot();

    store.move('c', 'running', 0);

    const after = store.getSnapshot();
    expect(after).toEqual({ 'needs-input': ['e', 'f'], running: ['c', 'a', 'b'], ended: ['z', 'y'] });
    expect(after['needs-input']).toEqual(before['needs-input']);
    expect(after.ended).toEqual(before.ended);
  });

  // plan-claude_sessions_client-ui_redesign-material3_mock-studio_dark-english_ui-history_search-fixed_order/REQ-7, REQ-8: a session that is not in the group now is not moved
  it.each<[string, 'needs-input' | 'running' | 'external' | 'ended']>([
    ['e', 'running'],
    ['a', 'needs-input'],
    ['a', 'ended'],
    ['unknown', 'running'],
    ['a', 'external'],
  ])('changes and saves nothing when %s is not in group %s', (id, group) => {
    const { storage, store, listener } = storeWith({ 'needs-input': ['e'], running: ['a', 'b', 'c'] });
    const before = store.getSnapshot();

    store.move(id, group, 0);

    expect(store.getSnapshot()).toBe(before);
    expect(storage.setItem).not.toHaveBeenCalled();
    expect(listener).not.toHaveBeenCalled();
  });

  // plan-claude_sessions_client-ui_redesign-material3_mock-studio_dark-english_ui-history_search-fixed_order/REQ-8
  it('does not move a session that left the group before the drop', () => {
    const storage = memoryStorage();
    const store = new SessionOrderStore(storage);
    store.update(runningABC(), 'ready');
    store.update([session('a', 'idle', 3), session('b', 'needs_input', 9), session('c', 'idle', 1)], 'ready');
    const before = store.getSnapshot();
    const saved = storage.values.get(SESSION_ORDER_KEY);

    store.move('b', 'running', 0);

    expect(store.getSnapshot()).toBe(before);
    expect(before).toEqual({ 'needs-input': ['b'], running: ['a', 'b', 'c'] });
    expect(storage.values.get(SESSION_ORDER_KEY)).toBe(saved);
  });

  // plan-keep_session_place/REQ-4, REQ-5, REQ-8: batch kept-place, table "Place of a move"
  it.each<[string, string, number, string[], string[], string[]]>([
    ['last', 'a', 2, ['b'], ['a', 'b', 'c', 'd'], ['b', 'c', 'd', 'a']],
    ['last, below a waiting last one', 'a', 2, ['d'], ['a', 'b', 'c', 'd'], ['b', 'c', 'd', 'a']],
    ['first, above a waiting first one', 'd', 0, ['a'], ['a', 'b', 'c', 'd'], ['d', 'a', 'b', 'c']],
    ['right before the next shown one, below a waiting one in the gap', 'd', 1, ['b'], ['a', 'b', 'c', 'd'], ['a', 'b', 'd', 'c']],
  ])('puts a dragged session %s', (_place, id, index, waiting, full, expected) => {
    for (const home of ['running', 'external'] as const) {
      const { storage, store } = storeWith({ 'needs-input': waiting, [home]: full });
      store.move(id, home, index);
      expect(store.getSnapshot(), home).toEqual({ 'needs-input': waiting, [home]: expected });
      expect(savedOrder(storage), `${home}, saved`).toEqual({ 'needs-input': waiting, [home]: expected });
    }
  });

  // session-order-store spec: a drop on the current place among the shown sessions changes no kept place
  it.each([
    ['a', 0],
    ['b', 1],
    ['b', 99],
  ])('saves nothing when %s is dropped on its place %i among the shown sessions', (id, index) => {
    const { storage, store, listener } = storeWith({ 'needs-input': ['w', 'x', 'y'], running: ['w', 'a', 'x', 'b', 'y'] });
    const before = store.getSnapshot();

    store.move(id, 'running', index);

    expect(store.getSnapshot()).toBe(before);
    expect(storage.setItem).not.toHaveBeenCalled();
    expect(listener).not.toHaveBeenCalled();
  });

  // plan-keep_session_place/REQ-5
  it('keeps a session dragged to the end last after the others waited, and only a new one goes after it', () => {
    const list = (b: SessionState, c: SessionState) => [session('a', 'idle', 3), session('b', b, 2), session('c', c, 1)];
    const store = new SessionOrderStore(memoryStorage());
    store.update(list('idle', 'idle'), 'ready');
    store.update(list('idle', 'needs_input'), 'ready');
    store.move('a', 'running', 1);

    store.update(list('idle', 'idle'), 'ready');
    store.update(list('needs_input', 'idle'), 'ready');
    store.update(list('idle', 'idle'), 'ready');
    expect(store.getSnapshot()).toEqual({ running: ['b', 'c', 'a'] });

    store.update([...list('idle', 'idle'), session('new', 'idle', 9)], 'ready');
    expect(store.getSnapshot()).toEqual({ running: ['b', 'c', 'a', 'new'] });
  });

  // plan-keep_session_place/REQ-6
  it('changes no place in the home groups when a session moves inside "Needs Input"', () => {
    const { store } = storeWith({ 'needs-input': ['a', 'b', 'x'], running: ['a', 'b', 'c'], external: ['x', 'y'] });

    store.move('x', 'needs-input', 0);
    store.move('b', 'needs-input', 1);

    expect(store.getSnapshot()).toEqual({ 'needs-input': ['x', 'b', 'a'], running: ['a', 'b', 'c'], external: ['x', 'y'] });
  });

  // session-order-store spec: a move to the current place saves nothing and calls no listener
  it('saves nothing and calls no listener when the session is already at that place', () => {
    const { storage, store, listener } = storeWith({ running: ['a', 'b', 'c'] });
    const before = store.getSnapshot();

    store.move('b', 'running', 1);
    store.move('c', 'running', 99);
    store.move('a', 'running', -1);

    expect(store.getSnapshot()).toBe(before);
    expect(storage.setItem).not.toHaveBeenCalled();
    expect(listener).not.toHaveBeenCalled();
  });

  // session-order-store spec: a storage that refuses to save does not stop the move
  it('still applies the move when the storage refuses to save', () => {
    const { storage, store, listener } = storeWith({ running: ['a', 'b', 'c'] });
    storage.setItem.mockImplementation(() => {
      throw new DOMException('quota', 'QuotaExceededError');
    });

    expect(() => store.move('c', 'running', 0)).not.toThrow();

    expect(store.getSnapshot()).toEqual({ running: ['c', 'a', 'b'] });
    expect(listener).toHaveBeenCalledTimes(1);
  });

  // session-order-store invariant: a moved session keeps its new place through later updates while it stays in its group
  it('keeps the moved place through later updates with new activity', () => {
    const store = new SessionOrderStore(memoryStorage());
    store.update(runningABC(), 'ready');
    store.move('c', 'running', 0);

    store.update([session('a', 'working', 20), session('b', 'idle', 21), session('c', 'idle', 1)], 'ready');
    store.update([session('a', 'idle', 22), session('b', 'idle', 21), session('c', 'idle', 1), session('d', 'idle', 23)], 'ready');

    expect(store.getSnapshot()).toEqual({ running: ['c', 'a', 'b', 'd'] });
  });

  // plan-claude_sessions_client-ui_redesign-material3_mock-studio_dark-english_ui-history_search-fixed_order/REQ-9
  it('gives the moved order to a new store on the same storage, as after a reload', () => {
    const storage = memoryStorage();
    const first = new SessionOrderStore(storage);
    first.update(runningABC(), 'ready');
    first.move('c', 'running', 0);

    const reloaded = new SessionOrderStore(storage);
    reloaded.update([], 'loading');
    reloaded.update([session('a', 'idle', 30), session('b', 'idle', 31), session('c', 'idle', 1)], 'ready');

    expect(reloaded.getSnapshot()).toEqual({ running: ['c', 'a', 'b'] });
  });
});
