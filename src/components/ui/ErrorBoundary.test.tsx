// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { lazy, Suspense } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ErrorBoundary, isChunkLoadError, reloadOnceForStaleChunk } from './ErrorBoundary';

const reload = vi.fn();
const originalLocation = window.location;

beforeEach(() => {
  reload.mockReset();
  window.sessionStorage.clear();
  Object.defineProperty(window, 'location', {
    configurable: true,
    value: { ...originalLocation, reload },
  });
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  Object.defineProperty(window, 'location', { configurable: true, value: originalLocation });
});

function Boom({ message }: { message: string }): never {
  throw new Error(message);
}

describe('isChunkLoadError', () => {
  it('recognises the browser messages for a missing hashed chunk', () => {
    expect(isChunkLoadError(new TypeError('Failed to fetch dynamically imported module: /a.js'))).toBe(true);
    expect(isChunkLoadError(new TypeError('error loading dynamically imported module'))).toBe(true);
    expect(isChunkLoadError(new TypeError('Importing a module script failed.'))).toBe(true);
    expect(isChunkLoadError(new Error('Unable to preload CSS for /a.css'))).toBe(true);
  });

  it('ignores ordinary errors and non-errors', () => {
    expect(isChunkLoadError(new Error('x is undefined'))).toBe(false);
    expect(isChunkLoadError('Failed to fetch dynamically imported module')).toBe(false);
  });
});

describe('reloadOnceForStaleChunk', () => {
  it('reloads the first time and refuses a second reload inside the cooldown', () => {
    expect(reloadOnceForStaleChunk(1_000_000)).toBe(true);
    expect(reloadOnceForStaleChunk(1_000_000 + 5_000)).toBe(false);
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('allows another reload once the cooldown has passed', () => {
    reloadOnceForStaleChunk(1_000_000);
    expect(reloadOnceForStaleChunk(1_000_000 + 61_000)).toBe(true);
    expect(reload).toHaveBeenCalledTimes(2);
  });

  it('does not reload when session storage is unavailable', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('denied');
    });
    expect(reloadOnceForStaleChunk()).toBe(false);
    expect(reload).not.toHaveBeenCalled();
  });
});

describe('ErrorBoundary', () => {
  it('renders children when nothing throws', () => {
    render(
      <ErrorBoundary>
        <p>fine</p>
      </ErrorBoundary>,
    );
    expect(screen.getByText('fine')).toBeTruthy();
  });

  it('shows a reload fallback instead of blanking, without reloading for an ordinary error', () => {
    render(
      <ErrorBoundary>
        <Boom message="render bug" />
      </ErrorBoundary>,
    );
    expect(screen.getByRole('alert')).toBeTruthy();
    expect(reload).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Reload' }));
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('tries one reload when a lazy chunk fails, then falls back on a repeat failure', async () => {
    const Broken = lazy(() => Promise.reject(new TypeError('Failed to fetch dynamically imported module')));
    const tree = (
      <ErrorBoundary>
        <Suspense fallback={null}>
          <Broken />
        </Suspense>
      </ErrorBoundary>
    );

    const first = render(tree);
    expect(await screen.findByRole('alert')).toBeTruthy();
    expect(reload).toHaveBeenCalledTimes(1);
    first.unmount();

    render(tree);
    expect(await screen.findByRole('alert')).toBeTruthy();
    expect(reload).toHaveBeenCalledTimes(1);
  });
});
