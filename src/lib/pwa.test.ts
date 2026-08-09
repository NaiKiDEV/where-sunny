// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useAppStore } from '../state/store';
import { formatRelativeTime, registerServiceWorker } from './pwa';

const NOW = new Date('2026-08-09T12:00:00.000Z');

describe('formatRelativeTime', () => {
  it('reads a just-landed timestamp as "just now"', () => {
    expect(formatRelativeTime(new Date(NOW.getTime() - 30_000).toISOString(), NOW)).toBe('just now');
    expect(formatRelativeTime(NOW.toISOString(), NOW)).toBe('just now');
  });

  it('degrades to minutes once a full minute has passed', () => {
    expect(formatRelativeTime(new Date(NOW.getTime() - 60_000).toISOString(), NOW)).toBe('1 min ago');
    expect(formatRelativeTime(new Date(NOW.getTime() - 12 * 60_000).toISOString(), NOW)).toBe(
      '12 min ago',
    );
    expect(formatRelativeTime(new Date(NOW.getTime() - 59 * 60_000).toISOString(), NOW)).toBe(
      '59 min ago',
    );
  });

  it('degrades to hours once a full hour has passed', () => {
    expect(formatRelativeTime(new Date(NOW.getTime() - 60 * 60_000).toISOString(), NOW)).toBe(
      '1 h ago',
    );
    expect(formatRelativeTime(new Date(NOW.getTime() - 23 * 60 * 60_000).toISOString(), NOW)).toBe(
      '23 h ago',
    );
  });

  it('degrades to days once a full day has passed', () => {
    expect(formatRelativeTime(new Date(NOW.getTime() - 24 * 60 * 60_000).toISOString(), NOW)).toBe(
      '1 d ago',
    );
    expect(formatRelativeTime(new Date(NOW.getTime() - 9 * 24 * 60 * 60_000).toISOString(), NOW)).toBe(
      '9 d ago',
    );
  });

  it('clamps a future timestamp (clock skew) to "just now" instead of going negative', () => {
    expect(formatRelativeTime(new Date(NOW.getTime() + 60_000).toISOString(), NOW)).toBe('just now');
  });

  it('returns null for an unparseable timestamp rather than a fabricated label', () => {
    expect(formatRelativeTime('not-a-date', NOW)).toBeNull();
    expect(formatRelativeTime('', NOW)).toBeNull();
  });
});

/** Minimal EventTarget-alike, just enough for pwa.ts's addEventListener use. */
class FakeEventTarget {
  private listeners = new Map<string, Set<() => void>>();
  addEventListener(type: string, listener: () => void): void {
    if (!this.listeners.has(type)) this.listeners.set(type, new Set());
    this.listeners.get(type)!.add(listener);
  }
  dispatch(type: string): void {
    this.listeners.get(type)?.forEach((listener) => listener());
  }
}

class FakeWorker extends FakeEventTarget {
  state = 'installing';
  setState(state: string): void {
    this.state = state;
    this.dispatch('statechange');
  }
}

class FakeRegistration extends FakeEventTarget {
  installing: FakeWorker | null = null;
  update = vi.fn().mockResolvedValue(undefined);
}

describe('registerServiceWorker', () => {
  const initial = useAppStore.getInitialState();

  beforeEach(() => {
    useAppStore.setState(initial, true);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    // @ts-expect-error - test-only cleanup of a property this suite defines
    delete navigator.serviceWorker;
  });

  it('records swUpdatedAt only once an update actually activates, not merely when found', async () => {
    const registration = new FakeRegistration();
    Object.defineProperty(navigator, 'serviceWorker', {
      value: { ready: Promise.resolve(registration) },
      configurable: true,
    });

    registerServiceWorker();
    // Flush the microtasks between `ready` resolving and the listeners
    // being attached inside its `.then()`.
    await Promise.resolve();
    await Promise.resolve();

    const worker = new FakeWorker();
    registration.installing = worker;
    registration.dispatch('updatefound');

    worker.setState('installed');
    expect(useAppStore.getState().swUpdatedAt).toBeNull();

    worker.setState('activated');
    expect(useAppStore.getState().swUpdatedAt).not.toBeNull();
  });

  it('leaves swUpdatedAt untouched when no update is ever found', async () => {
    const registration = new FakeRegistration();
    Object.defineProperty(navigator, 'serviceWorker', {
      value: { ready: Promise.resolve(registration) },
      configurable: true,
    });

    registerServiceWorker();
    await Promise.resolve();
    await Promise.resolve();

    expect(useAppStore.getState().swUpdatedAt).toBeNull();
  });
});
