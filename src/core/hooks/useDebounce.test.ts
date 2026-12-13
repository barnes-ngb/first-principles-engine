import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { renderHook, act } from '@testing-library/react'

import { useDebounce } from './useDebounce'

describe('useDebounce (UX-353)', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it('delays invocation by the given delay', () => {
    const fn = vi.fn()
    const { result } = renderHook(() => useDebounce(fn, 300))

    act(() => {
      result.current('hello')
    })

    expect(fn).not.toHaveBeenCalled()

    act(() => {
      vi.advanceTimersByTime(300)
    })

    expect(fn).toHaveBeenCalledOnce()
    expect(fn).toHaveBeenCalledWith('hello')
  })

  it('resets the timer on each call — only the last one fires', () => {
    const fn = vi.fn()
    const { result } = renderHook(() => useDebounce(fn, 200))

    act(() => {
      result.current('a')
    })
    act(() => {
      vi.advanceTimersByTime(100)
    })
    act(() => {
      result.current('b')
    })
    act(() => {
      vi.advanceTimersByTime(100)
    })

    // 200ms since the FIRST call, but only 100ms since the SECOND — not yet.
    expect(fn).not.toHaveBeenCalled()

    act(() => {
      vi.advanceTimersByTime(100)
    })

    expect(fn).toHaveBeenCalledOnce()
    expect(fn).toHaveBeenCalledWith('b')
  })

  it('flushes a pending call on unmount instead of dropping it', () => {
    const fn = vi.fn()
    const { result, unmount } = renderHook(() => useDebounce(fn, 500))

    act(() => {
      result.current('save-me')
    })

    expect(fn).not.toHaveBeenCalled()

    unmount()

    expect(fn).toHaveBeenCalledOnce()
    expect(fn).toHaveBeenCalledWith('save-me')
  })

  it('flushes a pending call when the page becomes hidden', () => {
    const fn = vi.fn()
    const { result } = renderHook(() => useDebounce(fn, 500))

    act(() => {
      result.current('background-save')
    })

    expect(fn).not.toHaveBeenCalled()

    // Simulate the page going to background
    act(() => {
      Object.defineProperty(document, 'visibilityState', {
        value: 'hidden',
        writable: true,
        configurable: true,
      })
      document.dispatchEvent(new Event('visibilitychange'))
    })

    expect(fn).toHaveBeenCalledOnce()
    expect(fn).toHaveBeenCalledWith('background-save')

    // Restore for other tests
    Object.defineProperty(document, 'visibilityState', {
      value: 'visible',
      writable: true,
      configurable: true,
    })
  })

  it('does not fire when the page becomes visible (only hidden)', () => {
    const fn = vi.fn()
    const { result } = renderHook(() => useDebounce(fn, 500))

    act(() => {
      result.current('x')
    })

    act(() => {
      Object.defineProperty(document, 'visibilityState', {
        value: 'visible',
        writable: true,
        configurable: true,
      })
      document.dispatchEvent(new Event('visibilitychange'))
    })

    expect(fn).not.toHaveBeenCalled()
  })

  it('keeps the function it was MADE with, not the latest render', () => {
    const writerA = vi.fn()
    const writerB = vi.fn()

    const { result, rerender } = renderHook(
      ({ fn }) => useDebounce(fn, 300),
      { initialProps: { fn: writerA } },
    )

    // Schedule a call with writerA
    act(() => {
      result.current('payload')
    })

    // The component re-renders with a new fn (e.g. different bookId closure)
    rerender({ fn: writerB })

    // Fire the timer — the pending call should use writerA, not writerB
    act(() => {
      vi.advanceTimersByTime(300)
    })

    expect(writerA).toHaveBeenCalledOnce()
    expect(writerA).toHaveBeenCalledWith('payload')
    expect(writerB).not.toHaveBeenCalled()
  })

  it('does not fire if nothing was pending', () => {
    const fn = vi.fn()
    const { unmount } = renderHook(() => useDebounce(fn, 300))

    unmount()

    expect(fn).not.toHaveBeenCalled()
  })

  it('does not double-fire: timer then unmount', () => {
    const fn = vi.fn()
    const { result, unmount } = renderHook(() => useDebounce(fn, 200))

    act(() => {
      result.current('once')
    })

    act(() => {
      vi.advanceTimersByTime(200)
    })

    expect(fn).toHaveBeenCalledOnce()

    unmount()

    // Unmount should not fire again — there's nothing pending.
    expect(fn).toHaveBeenCalledOnce()
  })

  it('does not double-fire: visibilitychange then unmount', () => {
    const fn = vi.fn()
    const { result, unmount } = renderHook(() => useDebounce(fn, 500))

    act(() => {
      result.current('once')
    })

    act(() => {
      Object.defineProperty(document, 'visibilityState', {
        value: 'hidden',
        writable: true,
        configurable: true,
      })
      document.dispatchEvent(new Event('visibilitychange'))
    })

    expect(fn).toHaveBeenCalledOnce()

    unmount()
    expect(fn).toHaveBeenCalledOnce()

    Object.defineProperty(document, 'visibilityState', {
      value: 'visible',
      writable: true,
      configurable: true,
    })
  })

  it('a NEW call after the timer fires works independently', () => {
    const fn = vi.fn()
    const { result } = renderHook(() => useDebounce(fn, 200))

    act(() => {
      result.current('first')
    })
    act(() => {
      vi.advanceTimersByTime(200)
    })
    expect(fn).toHaveBeenCalledTimes(1)

    act(() => {
      result.current('second')
    })
    act(() => {
      vi.advanceTimersByTime(200)
    })
    expect(fn).toHaveBeenCalledTimes(2)
    expect(fn).toHaveBeenLastCalledWith('second')
  })

  it('passes multiple arguments through', () => {
    const fn = vi.fn()
    const { result } = renderHook(() => useDebounce(fn, 100))

    act(() => {
      result.current('a', 'b', 'c')
    })
    act(() => {
      vi.advanceTimersByTime(100)
    })

    expect(fn).toHaveBeenCalledWith('a', 'b', 'c')
  })
})
