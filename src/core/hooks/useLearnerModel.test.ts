import { act, renderHook } from '@testing-library/react'
import { describe, expect, it, vi, beforeEach } from 'vitest'

import type { LearnerModel } from '../types/learnerModel'

type SnapHandler = (snap: {
  exists: () => boolean
  data: () => LearnerModel | undefined
}) => void

let lastOnNext: SnapHandler | null = null
let lastOnError: () => void
const mockUnsub = vi.fn()

vi.mock('firebase/firestore', () => ({
  doc: (col: unknown, id: string) => ({ col, id }),
  onSnapshot: (_ref: unknown, onNext: SnapHandler, onError: () => void) => {
    lastOnNext = onNext
    lastOnError = onError
    return mockUnsub
  },
}))

vi.mock('../firebase/firestore', () => ({
  learnerModelsCollection: (familyId: string) => ({ familyId }),
}))

import { useLearnerModel } from './useLearnerModel'

const model = (childId: string): LearnerModel => ({
  childId,
  graphVersion: 'reading@1+math@1',
  status: 'synthesized',
  conceptStates: {},
  modalityCalibration: {
    reading: { note: '' },
    writing: { note: '' },
    math: { note: '' },
  },
  whatMattersNext: [],
  changeFeed: [],
  openQuestions: [],
  seededAt: '2026-07-01',
  updatedAt: '2026-07-01',
})

describe('useLearnerModel', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    lastOnNext = null
  })

  it('starts loading, then returns the subscribed model', () => {
    const { result } = renderHook(() => useLearnerModel('fam-1', 'c1'))
    expect(result.current.loading).toBe(true)
    expect(result.current.model).toBeNull()

    act(() => {
      lastOnNext?.({ exists: () => true, data: () => model('c1') })
    })
    expect(result.current.loading).toBe(false)
    expect(result.current.model?.childId).toBe('c1')
  })

  it('returns null (not loading) when the doc is absent', () => {
    const { result } = renderHook(() => useLearnerModel('fam-1', 'c1'))
    act(() => {
      lastOnNext?.({ exists: () => false, data: () => undefined })
    })
    expect(result.current.loading).toBe(false)
    expect(result.current.model).toBeNull()
  })

  it('does not subscribe and is not loading when childId is missing', () => {
    const { result } = renderHook(() => useLearnerModel('fam-1', undefined))
    expect(result.current.loading).toBe(false)
    expect(result.current.model).toBeNull()
    expect(lastOnNext).toBeNull()
  })

  it('ignores late data and errors across child and family changes, including a return', () => {
    const { result, rerender } = renderHook(
      ([family, child]) => useLearnerModel(family, child),
      { initialProps: ['f1', 'a'] },
    )
    const first = lastOnNext
    const failFirst = lastOnError
    rerender(['f1', 'b'])
    act(() => first?.({ exists: () => true, data: () => model('a') }))
    expect(result.current.loading).toBe(true)
    rerender(['f2', 'a'])
    rerender(['f1', 'a'])
    act(() => {
      lastOnNext?.({ exists: () => true, data: () => model('a') })
      first?.({ exists: () => false, data: () => undefined })
      failFirst()
    })
    expect(result.current.model?.childId).toBe('a')
    expect(result.current.loadFailed).toBe(false)
  })

  it('distinguishes a failed subscription from an absent model and discards its last advice', () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    const { result } = renderHook(() => useLearnerModel('fam-1', 'c1'))
    act(() => lastOnNext?.({ exists: () => true, data: () => model('c1') }))
    act(() => lastOnError())
    expect(result.current).toMatchObject({ model: null, loading: false, loadFailed: true })
    log.mockRestore()
  })

  it('unsubscribes on unmount', () => {
    const { unmount } = renderHook(() => useLearnerModel('fam-1', 'c1'))
    unmount()
    expect(mockUnsub).toHaveBeenCalled()
  })
})
