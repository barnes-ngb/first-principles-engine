import { act, cleanup, renderHook, waitFor } from '@testing-library/react'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import {
  ASK_STATE_LINES,
  type AskResponse,
  type AskView,
} from '../../../functions/src/shared/blockMuncherAskText'
import {
  readEnrollment,
  readPending,
  redeemEnrollment,
  setAskTransportForTests,
} from './blockMuncherAskClient'
import {
  ASK_LOCAL_STORAGE_MESSAGE,
  resetBlockMuncherAskStoreForTests,
  sendAsk,
  useBlockMuncherAsk,
} from './useBlockMuncherAsk'

const FAMILY = 'fam1'
const A = { familyId: FAMILY, childId: 'c1' }
const B = { familyId: FAMILY, childId: 'c2' }
const GRANT = 'a'.repeat(64)
const DEVICE = 'b'.repeat(64)
const enrolKey = (c: string) => `fpe.bmAsk.enroll.v1:${FAMILY}:${c}`
const redeemKey = (c: string) => `fpe.bmAsk.redeem.v1:${FAMILY}:${c}`
const WORDS = { want: 'a', how: 'b', publicWant: 'a', publicHow: 'b' }

const view = (over: Partial<AskView> = {}): AskView => ({
  requestId: '1'.repeat(32),
  childId: 'c1',
  state: 'saved',
  line: ASK_STATE_LINES.saved,
  canSend: false,
  originals: null,
  publicLines: null,
  issueUrl: null,
  previewUrl: null,
  ...over,
})

function deferred<T>() {
  let resolve!: (v: T) => void
  const promise = new Promise<T>((r) => {
    resolve = r
  })
  return { promise, resolve }
}

beforeAll(async () => {
  if (!globalThis.crypto?.getRandomValues) {
    const { webcrypto } = await import('node:crypto')
    vi.stubGlobal('crypto', webcrypto)
  }
})

beforeEach(() => {
  localStorage.clear()
  resetBlockMuncherAskStoreForTests()
  vi.stubEnv('VITE_BLOCK_MUNCHER_ASK', 'true')
})

afterEach(() => {
  cleanup()
  setAskTransportForTests(null)
  vi.unstubAllEnvs()
  vi.restoreAllMocks()
})

const enrol = (c: string) =>
  localStorage.setItem(enrolKey(c), JSON.stringify({ grantId: GRANT, deviceCredential: DEVICE }))

describe('A → B → A remount', () => {
  it('a late reply from the first A view cannot touch the new A view or storage', async () => {
    enrol('c1')
    enrol('c2')
    const first = deferred<AskResponse>()
    const second = deferred<AskResponse>()
    let n = 0
    setAskTransportForTests(async () => {
      n += 1
      if (n === 1) return first.promise
      if (n === 2) return { ok: true, view: null } as AskResponse
      return second.promise
    })

    const { result, rerender } = renderHook(({ o }) => useBlockMuncherAsk(o), { initialProps: { o: A } })
    await waitFor(() => expect(n).toBe(1))
    rerender({ o: B })
    await waitFor(() => expect(n).toBe(2))
    rerender({ o: A })
    await waitFor(() => expect(n).toBe(3))

    // The old A reply (a denial plus an adoptable idea) lands while the new call is open.
    await act(async () => {
      first.resolve({ ok: false, code: 'denied', message: 'x' } as AskResponse)
      await Promise.resolve()
    })
    expect(localStorage.getItem(enrolKey('c1'))).not.toBeNull()
    expect(result.current.entry.enrolled).toBe(true)
    expect(result.current.entry.message).toBeNull()

    await act(async () => {
      second.resolve({ ok: true, view: view({ requestId: '2'.repeat(32) }) })
      await Promise.resolve()
    })
    await waitFor(() => expect(result.current.entry.view?.requestId).toBe('2'.repeat(32)))
  })

  it('an old reply resolving last does not write a pending idea', async () => {
    enrol('c1')
    enrol('c2')
    const first = deferred<AskResponse>()
    let n = 0
    setAskTransportForTests(async () => {
      n += 1
      return n === 1 ? first.promise : ({ ok: true, view: null } as AskResponse)
    })
    const { rerender } = renderHook(({ o }) => useBlockMuncherAsk(o), { initialProps: { o: A } })
    await waitFor(() => expect(n).toBe(1))
    rerender({ o: B })
    rerender({ o: A })
    await waitFor(() => expect(n).toBe(3))
    await act(async () => {
      first.resolve({ ok: true, view: view() })
      await Promise.resolve()
    })
    expect(readPending(A)).toBeNull()
  })
})

describe('a shown Ready during a transient outage', () => {
  it('drops the link, keeps checking, and the poll recovers the exact link without a remount', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    try {
      enrol('c1')
      const id = '5'.repeat(32)
      localStorage.setItem(
        `fpe.bmAsk.pending.v1:${FAMILY}:c1`,
        JSON.stringify({ requestId: id, want: 'a', how: 'b', publicWant: 'a', publicHow: 'b' }),
      )
      const url = `https://barnes-ngb.github.io/block-muncher/preview/?commit=${'c'.repeat(40)}&sha256=${'d'.repeat(64)}`
      const actions: unknown[] = []
      let offline = false
      setAskTransportForTests(async (d) => {
        actions.push(d.action)
        return offline
          ? ({ ok: false, code: 'unavailable', message: 'offline' } as AskResponse)
          : ({ ok: true, view: view({ requestId: id, state: 'ready', previewUrl: url }) } as AskResponse)
      })
      const { result } = renderHook(() => useBlockMuncherAsk(A))
      await waitFor(() => expect(result.current.entry.view?.previewUrl).toBe(url))

      offline = true
      await act(async () => {
        await result.current.actions.refresh()
      })
      expect(result.current.entry.checking).toBe(true)
      expect(result.current.entry.view?.requestId).toBe(id)
      expect(result.current.entry.view?.previewUrl).toBeNull()
      expect(readPending(A)?.requestId).toBe(id)

      offline = false
      await act(async () => {
        await vi.advanceTimersByTimeAsync(15_000)
      })
      await waitFor(() => expect(result.current.entry.view?.previewUrl).toBe(url))
      expect(result.current.entry.checking).toBe(false)
      expect(actions.every((a) => a === 'status')).toBe(true)
    } finally {
      vi.useRealTimers()
    }
  })
})

describe('an accepted refresh that cannot confirm Ready', () => {
  it('clears the ready view but keeps enrolment and the pending idea', async () => {
    enrol('c1')
    const id = '4'.repeat(32)
    localStorage.setItem(
      `fpe.bmAsk.pending.v1:${FAMILY}:c1`,
      JSON.stringify({ requestId: id, want: 'a', how: 'b', publicWant: 'a', publicHow: 'b' }),
    )
    let offline = false
    setAskTransportForTests(async () =>
      offline
        ? ({ ok: false, code: 'not-found', message: 'gone' } as AskResponse)
        : ({ ok: true, view: view({ requestId: id, state: 'ready' }) } as AskResponse),
    )
    const { result } = renderHook(() => useBlockMuncherAsk(A))
    await waitFor(() => expect(result.current.entry.view?.state).toBe('ready'))

    offline = true
    await act(async () => {
      await result.current.actions.refresh()
    })
    expect(result.current.entry.view).toBeNull()
    expect(result.current.entry.enrolled).toBe(true)
    expect(readEnrollment(A)).not.toBeNull()
    expect(readPending(A)?.requestId).toBe(id)
  })
})

describe('enrolment storage', () => {
  it('makes no redeem call if the credential cannot be saved', async () => {
    const calls: unknown[] = []
    setAskTransportForTests(async (d) => {
      calls.push(d)
      return { ok: true, view: null } as AskResponse
    })
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('full')
    })
    const res = await redeemEnrollment(A, 'CODE')
    expect(res.ok).toBe(false)
    expect(calls).toHaveLength(0)
  })

  it('keeps the credential when the grant cannot be saved, and the same one is retried', async () => {
    const sent: Array<Record<string, unknown>> = []
    setAskTransportForTests(async (d) => {
      sent.push(d)
      return { ok: true, view: null, enrollment: { childId: 'c1', grantId: GRANT } } as unknown as AskResponse
    })
    const real = Storage.prototype.setItem
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function (this: Storage, k: string, v: string) {
      if (k === enrolKey('c1')) throw new Error('full')
      return real.call(this, k, v)
    })
    const first = await redeemEnrollment(A, 'CODE')
    expect(first.ok).toBe(false)
    expect(readEnrollment(A)).toBeNull()
    const kept = localStorage.getItem(redeemKey('c1'))
    expect(kept).toMatch(/^[0-9a-f]{64}$/)

    vi.restoreAllMocks()
    const second = await redeemEnrollment(A, 'CODE')
    expect(second.ok).toBe(true)
    expect(sent[1].deviceCredential).toBe(sent[0].deviceCredential)
    expect(sent[0].deviceCredential).toBe(kept)
    expect(readEnrollment(A)?.deviceCredential).toBe(kept)
    expect(localStorage.getItem(redeemKey('c1'))).toBeNull()
  })
})

describe('send with failing draft storage', () => {
  it('sends nothing and says so when no request id can be kept', async () => {
    enrol('c1')
    const calls: unknown[] = []
    setAskTransportForTests(async (d) => {
      calls.push(d)
      return { ok: true, view: null } as AskResponse
    })
    const { result } = renderHook(() => useBlockMuncherAsk(A))
    await waitFor(() => expect(result.current.entry.loaded).toBe(true))
    calls.length = 0
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('full')
    })
    await act(async () => {
      await sendAsk(A, WORDS)
    })
    expect(calls).toHaveLength(0)
    expect(result.current.entry.message).toBe(ASK_LOCAL_STORAGE_MESSAGE)
    expect(result.current.entry.busy).toBe(false)
  })

  it('still sends with the already-stored id when only the new words fail to save', async () => {
    enrol('c1')
    const id = '3'.repeat(32)
    localStorage.setItem(
      `fpe.bmAsk.pending.v1:${FAMILY}:c1`,
      JSON.stringify({ requestId: id, want: '', how: '', publicWant: '', publicHow: '' }),
    )
    const calls: Array<Record<string, unknown>> = []
    setAskTransportForTests(async (d) => {
      calls.push(d)
      return { ok: true, view: view({ requestId: id, state: 'sending' }) } as AskResponse
    })
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('full')
    })
    await sendAsk(A, WORDS)
    const submit = calls.find((c) => c.action === 'submit')
    expect(submit?.requestId).toBe(id)
  })
})
