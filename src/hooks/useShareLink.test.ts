// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useShareLink } from './useShareLink';

const writeText = vi.fn();
const nativeShare = vi.fn();

function setNavigator(options: { share: boolean }) {
  Object.defineProperty(navigator, 'share', {
    value: options.share ? nativeShare : undefined,
    configurable: true,
  });
  Object.defineProperty(navigator, 'clipboard', {
    value: { writeText },
    configurable: true,
  });
}

beforeEach(() => {
  vi.useFakeTimers();
  writeText.mockReset().mockResolvedValue(undefined);
  nativeShare.mockReset().mockResolvedValue(undefined);
  setNavigator({ share: false });
});

afterEach(() => {
  vi.useRealTimers();
});

describe('useShareLink', () => {
  it('uses navigator.share when available and leaves copied false', async () => {
    setNavigator({ share: true });
    const { result } = renderHook(() => useShareLink());

    await act(() => result.current.share('Lisbon', 'https://x.test/p'));

    expect(nativeShare).toHaveBeenCalledWith({ title: 'Lisbon', url: 'https://x.test/p' });
    expect(writeText).not.toHaveBeenCalled();
    expect(result.current.copied).toBe(false);
  });

  it('falls back to the clipboard and sets copied', async () => {
    const { result } = renderHook(() => useShareLink());

    await act(() => result.current.share('Lisbon', 'https://x.test/p'));

    expect(writeText).toHaveBeenCalledWith('https://x.test/p');
    expect(result.current.copied).toBe(true);
  });

  it('does not copy when the user dismisses the share sheet', async () => {
    setNavigator({ share: true });
    nativeShare.mockRejectedValue(new DOMException('Share canceled', 'AbortError'));
    const { result } = renderHook(() => useShareLink());

    await act(() => result.current.share('Lisbon', 'https://x.test/p'));

    expect(writeText).not.toHaveBeenCalled();
    expect(result.current.copied).toBe(false);
  });

  it('falls back to the clipboard when navigator.share fails for another reason', async () => {
    setNavigator({ share: true });
    nativeShare.mockRejectedValue(new DOMException('Not allowed', 'NotAllowedError'));
    const { result } = renderHook(() => useShareLink());

    await act(() => result.current.share('Lisbon', 'https://x.test/p'));

    expect(writeText).toHaveBeenCalledWith('https://x.test/p');
    expect(result.current.copied).toBe(true);
  });

  it('leaves copied false when the clipboard write fails', async () => {
    writeText.mockRejectedValue(new Error('denied'));
    const { result } = renderHook(() => useShareLink());

    await act(() => result.current.share('Lisbon', 'https://x.test/p'));

    expect(result.current.copied).toBe(false);
  });

  it('resets copied after 1800ms', async () => {
    const { result } = renderHook(() => useShareLink());
    await act(() => result.current.share('Lisbon', 'https://x.test/p'));

    act(() => {
      vi.advanceTimersByTime(1799);
    });
    expect(result.current.copied).toBe(true);

    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(result.current.copied).toBe(false);
  });

  it('restarts the timer on a repeat share instead of cutting the copied state short', async () => {
    const { result } = renderHook(() => useShareLink());
    await act(() => result.current.share('Lisbon', 'https://x.test/p'));

    act(() => {
      vi.advanceTimersByTime(1000);
    });
    await act(() => result.current.share('Lisbon', 'https://x.test/p'));

    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(result.current.copied).toBe(true);

    act(() => {
      vi.advanceTimersByTime(800);
    });
    expect(result.current.copied).toBe(false);
  });

  it('clears the pending reset on unmount', async () => {
    const { result, unmount } = renderHook(() => useShareLink());
    await act(() => result.current.share('Lisbon', 'https://x.test/p'));
    expect(vi.getTimerCount()).toBe(1);

    unmount();

    expect(vi.getTimerCount()).toBe(0);
  });

  it('does not set state or arm a timer when the clipboard write resolves after unmount', async () => {
    let resolveWrite: () => void = () => {};
    writeText.mockReturnValue(new Promise<void>((resolve) => (resolveWrite = resolve)));
    const { result, unmount } = renderHook(() => useShareLink());
    const pending = result.current.share('Lisbon', 'https://x.test/p');

    unmount();
    resolveWrite();
    await pending;

    expect(vi.getTimerCount()).toBe(0);
  });
});
