import { afterEach, describe, expect, it, vi } from 'vitest';
import { createDedupedStorage } from './dedupedStorage';

function fakeStorage() {
  const items = new Map<string, string>();
  return {
    items,
    getItem: vi.fn((name: string) => items.get(name) ?? null),
    setItem: vi.fn((name: string, value: string) => {
      items.set(name, value);
    }),
    removeItem: vi.fn((name: string) => {
      items.delete(name);
    }),
  };
}

describe('createDedupedStorage', () => {
  it('writes the first value and skips an identical repeat', () => {
    const base = fakeStorage();
    const storage = createDedupedStorage(base);

    storage.setItem('k', 'a');
    storage.setItem('k', 'a');

    expect(base.setItem).toHaveBeenCalledTimes(1);
    expect(base.items.get('k')).toBe('a');
  });

  it('writes again when the value changes, including back to an earlier value', () => {
    const base = fakeStorage();
    const storage = createDedupedStorage(base);

    storage.setItem('k', 'a');
    storage.setItem('k', 'b');
    storage.setItem('k', 'a');

    expect(base.setItem.mock.calls).toEqual([
      ['k', 'a'],
      ['k', 'b'],
      ['k', 'a'],
    ]);
  });

  it('tracks each key independently', () => {
    const base = fakeStorage();
    const storage = createDedupedStorage(base);

    storage.setItem('one', 'x');
    storage.setItem('two', 'x');

    expect(base.setItem).toHaveBeenCalledTimes(2);
  });

  it('passes getItem through', () => {
    const base = fakeStorage();
    base.items.set('k', 'stored');
    const storage = createDedupedStorage(base);

    expect(storage.getItem('k')).toBe('stored');
    expect(storage.getItem('missing')).toBeNull();
  });

  it('removeItem passes through and forgets the remembered value', () => {
    const base = fakeStorage();
    const storage = createDedupedStorage(base);

    storage.setItem('k', 'a');
    storage.removeItem('k');
    storage.setItem('k', 'a');

    expect(base.removeItem).toHaveBeenCalledWith('k');
    expect(base.setItem).toHaveBeenCalledTimes(2);
    expect(base.items.get('k')).toBe('a');
  });

  it('does not remember a value whose write threw', () => {
    const base = fakeStorage();
    base.setItem.mockImplementationOnce(() => {
      throw new Error('quota');
    });
    const storage = createDedupedStorage(base);

    expect(() => storage.setItem('k', 'a')).toThrow('quota');
    storage.setItem('k', 'a');

    expect(base.items.get('k')).toBe('a');
  });
});

describe('createDedupedStorage across tabs', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  function stubWindow(localStorage?: object) {
    const target = Object.assign(new EventTarget(), { localStorage });
    vi.stubGlobal('window', target);
    return (key: string | null, storageArea?: object) =>
      target.dispatchEvent(Object.assign(new Event('storage'), { key, storageArea }));
  }

  it('works without a window', () => {
    const base = fakeStorage();

    expect(() => createDedupedStorage(base).setItem('k', 'a')).not.toThrow();
    expect(base.setItem).toHaveBeenCalledTimes(1);
  });

  it('rewrites our previous value after another tab changed the key', () => {
    const otherTabWrites = stubWindow();
    const base = fakeStorage();
    const storage = createDedupedStorage(base);

    storage.setItem('k', 'a');
    base.items.set('k', 'b');
    otherTabWrites('k');
    storage.setItem('k', 'a');

    expect(base.setItem.mock.calls).toEqual([
      ['k', 'a'],
      ['k', 'a'],
    ]);
    expect(base.items.get('k')).toBe('a');
  });

  it('keeps deduping keys the other tab did not touch', () => {
    const otherTabWrites = stubWindow();
    const base = fakeStorage();
    const storage = createDedupedStorage(base);

    storage.setItem('one', 'x');
    storage.setItem('two', 'y');
    otherTabWrites('two');
    storage.setItem('one', 'x');

    expect(base.setItem).toHaveBeenCalledTimes(2);
  });

  it('forgets every key when another tab clears storage', () => {
    const otherTabWrites = stubWindow();
    const base = fakeStorage();
    const storage = createDedupedStorage(base);

    storage.setItem('one', 'x');
    storage.setItem('two', 'y');
    otherTabWrites(null);
    storage.setItem('one', 'x');
    storage.setItem('two', 'y');

    expect(base.setItem).toHaveBeenCalledTimes(4);
  });

  it('adds a single storage listener no matter how many storages are created', () => {
    stubWindow();
    const addEventListener = vi.spyOn(window, 'addEventListener');

    createDedupedStorage(fakeStorage());
    createDedupedStorage(fakeStorage());
    createDedupedStorage(fakeStorage());

    expect(addEventListener.mock.calls.filter(([type]) => type === 'storage')).toHaveLength(1);
  });

  it('forgets the key in every storage from one event', () => {
    const otherTabWrites = stubWindow();
    const firstBase = fakeStorage();
    const secondBase = fakeStorage();
    const first = createDedupedStorage(firstBase);
    const second = createDedupedStorage(secondBase);

    first.setItem('k', 'a');
    second.setItem('k', 'a');
    otherTabWrites('k');
    first.setItem('k', 'a');
    second.setItem('k', 'a');

    expect(firstBase.setItem).toHaveBeenCalledTimes(2);
    expect(secondBase.setItem).toHaveBeenCalledTimes(2);
  });

  it('forgets the key when the event comes from localStorage', () => {
    const localStorage = {};
    const otherTabWrites = stubWindow(localStorage);
    const base = fakeStorage();
    const storage = createDedupedStorage(base);

    storage.setItem('k', 'a');
    otherTabWrites('k', localStorage);
    storage.setItem('k', 'a');

    expect(base.setItem).toHaveBeenCalledTimes(2);
  });

  it('ignores events from a storage area other than localStorage', () => {
    const otherTabWrites = stubWindow({});
    const base = fakeStorage();
    const storage = createDedupedStorage(base);

    storage.setItem('k', 'a');
    otherTabWrites('k', {});
    otherTabWrites(null, {});
    storage.setItem('k', 'a');

    expect(base.setItem).toHaveBeenCalledTimes(1);
  });
});
