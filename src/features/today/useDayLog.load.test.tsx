import { act, renderHook, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import type { Child, DayLog } from '../../core/types'
import { DayBlockType } from '../../core/types/enums'

/**
 * useDayLog — the LOAD side: an existing day, the two legacy id shapes, and the
 * default create. The write side is covered by `useDayLog.failedWrite.test.tsx`
 * and `useDayLog.wrongTarget.test.tsx`.
 */

const setDayLogGuarded = vi.fn<(...args: unknown[]) => Promise<void>>(async () => {})
const getDocMock = vi.fn<(ref: { id: string }) => Promise<unknown>>()
let daySnapshotNext: ((snap: unknown) => Promise<void> | void) | null = null
let daySnapshotError: ((err: unknown) => void) | null = null
let weekSnapshotNext: ((snap: unknown) => void) | null = null
const unsubscribeDay = vi.fn()

vi.mock('firebase/firestore', () => ({
  doc: (col: { kind?: string }, id: string) => ({ id, kind: col?.kind }),
  getDoc: (ref: { id: string }) => getDocMock(ref),
  onSnapshot: (
    ref: { kind?: string },
    next: (snap: unknown) => void,
    error: (err: unknown) => void,
  ) => {
    if (ref?.kind === 'days') {
      daySnapshotNext = next
      daySnapshotError = error
      return unsubscribeDay
    }
    weekSnapshotNext = next
    return () => {}
  },
}))

vi.mock('../../core/firebase/firestore', () => ({
  daysCollection: () => ({ kind: 'days' }),
  weeksCollection: () => ({ kind: 'weeks' }),
}))

vi.mock('./dayWriteGuard', () => ({
  setDayLogGuarded: (...args: unknown[]) => setDayLogGuarded(...args),
}))

const missing = { exists: () => false }
const present = (data: unknown, id = 'x') => ({ id, exists: () => true, data: () => data })

beforeEach(() => {
  vi.clearAllMocks()
  daySnapshotNext = null
  daySnapshotError = null
  weekSnapshotNext = null
  getDocMock.mockResolvedValue(missing)
  vi.spyOn(console, 'error').mockImplementation(() => {})
})

async function mount(overrides: Partial<{ selectedChild: Child; childId: string }> = {}) {
  const { useDayLog } = await import('./useDayLog')
  return renderHook(() =>
    useDayLog({
      familyId: 'fam-1',
      selectedChildId: overrides.childId ?? 'lincoln',
      today: '2026-11-30',
      selectedChild: overrides.selectedChild,
      activeTemplate: undefined,
      activeRoutineItems: undefined,
    }),
  )
}

function writtenCalls() {
  return setDayLogGuarded.mock.calls.map(
    ([ref, log, lane]) => ({ ref: ref as { id: string }, log: log as DayLog, lane }),
  )
}

describe('useDayLog — loading an existing day', () => {
  it('returns the stored document and its updatedAt, and writes nothing', async () => {
    const stored = {
      childId: 'lincoln',
      date: '2026-11-30',
      checklist: [],
      updatedAt: '2026-11-30T15:00:00.000Z',
    } as unknown as DayLog
    const { result } = await mount()

    await act(async () => {
      await daySnapshotNext?.(present(stored))
    })

    expect(result.current.dayLog).toEqual(stored)
    expect(result.current.lastSavedAt).toBe('2026-11-30T15:00:00.000Z')
    expect(getDocMock).not.toHaveBeenCalled()
    expect(setDayLogGuarded).not.toHaveBeenCalled()
  })

  it('subscribes to the {date}_{childId} document', async () => {
    const { result } = await mount()
    expect(daySnapshotNext).not.toBeNull()
    // Nothing delivered yet → nothing rendered.
    expect(result.current.dayLog).toBeNull()
  })

  it('does not subscribe at all without a selected child', async () => {
    await mount({ childId: '' })
    expect(daySnapshotNext).toBeNull()
  })

  it('unsubscribes on unmount', async () => {
    const { unmount } = await mount()
    unmount()
    expect(unsubscribeDay).toHaveBeenCalled()
  })
})

describe('useDayLog — legacy {childId}_{date} migration', () => {
  it('copies the legacy document onto the current id', async () => {
    const legacy = { childId: 'lincoln', date: '2026-11-30', checklist: [], retro: 'old' }
    getDocMock.mockImplementation(async (ref) =>
      ref.id === 'lincoln_2026-11-30' ? present(legacy, ref.id) : missing,
    )
    await mount()

    await act(async () => {
      await daySnapshotNext?.(missing)
    })

    const calls = writtenCalls()
    expect(calls).toHaveLength(1)
    expect(calls[0].lane).toBe('legacy-migration')
    expect(calls[0].ref.id).toBe('2026-11-30_lincoln')
    expect(calls[0].log).toMatchObject({ ...legacy })
    expect(typeof calls[0].log.updatedAt).toBe('string')
    // The legacy hit short-circuits: the bare-date doc is never consulted.
    expect(getDocMock.mock.calls.map(([r]) => r.id)).toEqual(['lincoln_2026-11-30'])
  })
})

describe('useDayLog — bare {date} migration (oldest legacy)', () => {
  it('migrates a bare-date doc with no childId and stamps the selected child', async () => {
    const bare = { date: '2026-11-30', checklist: [], retro: 'oldest' }
    getDocMock.mockImplementation(async (ref) =>
      ref.id === '2026-11-30' ? present(bare, ref.id) : missing,
    )
    await mount()

    await act(async () => {
      await daySnapshotNext?.(missing)
    })

    const calls = writtenCalls()
    expect(calls).toHaveLength(1)
    expect(calls[0].lane).toBe('baredate-migration')
    expect(calls[0].ref.id).toBe('2026-11-30_lincoln')
    expect(calls[0].log.childId).toBe('lincoln')
    expect(calls[0].log.retro).toBe('oldest')
  })

  it('migrates a bare-date doc already stamped with the same child', async () => {
    getDocMock.mockImplementation(async (ref) =>
      ref.id === '2026-11-30'
        ? present({ childId: 'lincoln', date: '2026-11-30', checklist: [] }, ref.id)
        : missing,
    )
    await mount()
    await act(async () => {
      await daySnapshotNext?.(missing)
    })
    expect(writtenCalls()[0].lane).toBe('baredate-migration')
  })

  it("never migrates a bare-date doc belonging to the OTHER child — creates a default instead", async () => {
    getDocMock.mockImplementation(async (ref) =>
      ref.id === '2026-11-30'
        ? present({ childId: 'london', date: '2026-11-30', checklist: [], retro: 'his' }, ref.id)
        : missing,
    )
    await mount()
    await act(async () => {
      await daySnapshotNext?.(missing)
    })

    const calls = writtenCalls()
    expect(calls).toHaveLength(1)
    expect(calls[0].lane).toBe('default-create')
    expect(calls[0].log.childId).toBe('lincoln')
    expect(calls[0].log.retro).toBeUndefined()
  })
})

describe('useDayLog — default create', () => {
  it('creates a default day for the child and date when nothing exists', async () => {
    await mount()
    await act(async () => {
      await daySnapshotNext?.(missing)
    })

    const calls = writtenCalls()
    expect(calls).toHaveLength(1)
    expect(calls[0].lane).toBe('default-create')
    expect(calls[0].ref.id).toBe('2026-11-30_lincoln')
    expect(calls[0].log.childId).toBe('lincoln')
    expect(calls[0].log.date).toBe('2026-11-30')
    // Both legacy shapes were checked first, in order.
    expect(getDocMock.mock.calls.map(([r]) => r.id)).toEqual([
      'lincoln_2026-11-30',
      '2026-11-30',
    ])
  })

  it("uses the child's own dayBlocks when set", async () => {
    const selectedChild = {
      id: 'lincoln',
      name: 'Lincoln',
      dayBlocks: [DayBlockType.Math],
    } as unknown as Child
    await mount({ selectedChild })
    await act(async () => {
      await daySnapshotNext?.(missing)
    })

    const log = writtenCalls()[0].log
    expect(log.blocks?.map((b) => b.type)).toEqual([DayBlockType.Math])
  })

  it('migrates or creates at most once per subscription, however many empty snapshots arrive', async () => {
    await mount()
    await act(async () => {
      await daySnapshotNext?.(missing)
      await daySnapshotNext?.(missing)
    })
    expect(setDayLogGuarded).toHaveBeenCalledTimes(1)
  })
})

describe('useDayLog — load failures', () => {
  it('reports a failed migration read and allows a later retry', async () => {
    getDocMock.mockRejectedValueOnce(new Error('offline'))
    const { result } = await mount()

    await act(async () => {
      await daySnapshotNext?.(missing)
    })
    expect(result.current.snackMessage).toEqual({
      text: 'Could not load today’s log.',
      severity: 'error',
    })
    expect(setDayLogGuarded).not.toHaveBeenCalled()

    // The once-flag is released on failure, so the next empty snapshot retries.
    await act(async () => {
      await daySnapshotNext?.(missing)
    })
    expect(writtenCalls()[0]?.lane).toBe('default-create')
  })

  it('reports a listener error', async () => {
    const { result } = await mount()
    act(() => {
      daySnapshotError?.(new Error('permission-denied'))
    })
    await waitFor(() =>
      expect(result.current.snackMessage?.text).toBe('Could not load today’s log.'),
    )
  })
})

describe('useDayLog — week plan', () => {
  it('exposes the week plan id, focus and read-aloud book when the week exists', async () => {
    const { result } = await mount()
    act(() => {
      weekSnapshotNext?.(
        present(
          { theme: 'Courage', virtue: '', readAloudBookId: 'book-1' },
          '2026-11-29',
        ),
      )
    })
    expect(result.current.weekPlanId).toBe('2026-11-29')
    expect(result.current.weekFocus?.theme).toBe('Courage')
    // Empty strings normalise to undefined.
    expect(result.current.weekFocus?.virtue).toBeUndefined()
    expect(result.current.readAloudBookId).toBe('book-1')
  })

  it('clears all three when the week document is absent', async () => {
    const { result } = await mount()
    act(() => {
      weekSnapshotNext?.(present({ theme: 'X', readAloudBookId: 'b' }, 'w'))
    })
    act(() => {
      weekSnapshotNext?.(missing)
    })
    expect(result.current.weekPlanId).toBeUndefined()
    expect(result.current.weekFocus).toBeNull()
    expect(result.current.readAloudBookId).toBeUndefined()
  })
})
