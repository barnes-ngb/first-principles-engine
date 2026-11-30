/**
 * The one tablet-side source for "Ask for a change" (LOCAL-VISION-007 slice 5).
 *
 * The Block Muncher card and the child's Today page both read THIS store, so they
 * can never disagree about whether a change is ready. It is keyed by owner —
 * family AND child — and that key is the whole of the stale-result guard:
 *
 *   • a response is written to the entry of the owner that ASKED, never to
 *     whichever owner is on screen when it lands;
 *   • a response about another child, or about another idea than the one this
 *     tablet is working on, is dropped;
 *   • a response that was started before a newer one has been applied is dropped,
 *     so a slow poll cannot put an old state back over a newer one;
 *   • when the family or child on screen changes, every other owner's rendered
 *     state is thrown away (the words themselves stay in their owner-keyed slot).
 *
 * It holds only what the server last said, a fixed message, and a busy flag. The
 * words a child is typing live with the card; the idea's id and words survive a
 * reload in `blockMuncherAskClient`'s owner-keyed pending slot.
 *
 * Nothing here records hours, mastery, time or usage of any kind.
 */

import { useEffect, useMemo, useSyncExternalStore } from 'react'

import {
  ASK_MESSAGES,
  type AskView,
  type PublicTextProblem,
} from '../../../functions/src/shared/blockMuncherAskText'
import {
  askOwnerKey,
  askServer,
  blockMuncherAskEnabled,
  clearEnrollment,
  newRequestId,
  readEnrollment,
  readPending,
  redeemEnrollment,
  writePending,
  clearPending,
  type AskOwner,
  type AskPending,
} from './blockMuncherAskClient'

export interface AskEntry {
  /** Does this browser hold an enrolment for this owner? */
  enrolled: boolean
  /** Has the first answer about this owner come back? */
  loaded: boolean
  view: AskView | null
  /** A tap's call is in flight. */
  busy: boolean
  /** A fixed sentence, or null. Never server text. */
  message: string | null
  problems: { want?: PublicTextProblem; how?: PublicTextProblem } | null
  /**
   * A shown Ready could not be re-confirmed (transient outage). The same request's
   * view stays, without its play link, until a status answer settles it.
   */
  checking: boolean
  /**
   * The first owner lookup (no local draft) got no authoritative answer. The card
   * offers "Check again" instead of an empty form while the owner's request is unknown.
   */
  lookupFailed: boolean
}

const EMPTY: AskEntry = {
  lookupFailed: false,
  checking: false,
  enrolled: false,
  loaded: false,
  view: null,
  busy: false,
  message: null,
  problems: null,
}

const entries = new Map<string, AskEntry>()
const listeners = new Set<() => void>()
/** One process-wide counter: ids and epochs are never reused, even across remounts. */
let sequence = 0
const calls = new Map<string, { epoch: number; applied: number }>()
interface CallToken {
  epoch: number
  id: number
}

/** A fixed local sentence for a failure that cannot safely start an action. */
export const ASK_LOCAL_STORAGE_MESSAGE =
  'This tablet cannot keep your words safely right now, so nothing was sent. Please try again.'
const emit = (): void => listeners.forEach((l) => l())

function put(key: string, patch: Partial<AskEntry>): void {
  entries.set(key, { ...(entries.get(key) ?? EMPTY), ...patch })
  emit()
}

function ensure(owner: AskOwner): AskEntry {
  const key = askOwnerKey(owner)
  let entry = entries.get(key)
  if (!entry) {
    entry = { ...EMPTY, enrolled: readEnrollment(owner) !== null }
    entries.set(key, entry) // no emit: a first read must not trigger a render
  }
  return entry
}

/** Throw away every OTHER owner's rendered state. */
function activate(owner: AskOwner): void {
  const key = askOwnerKey(owner)
  let changed = false
  for (const k of [...entries.keys()]) {
    if (k !== key) {
      entries.delete(k)
      calls.delete(k)
      changed = true
    }
  }
  ensure(owner)
  if (changed) emit()
}

const nextCall = (key: string): CallToken => {
  let c = calls.get(key)
  if (!c) {
    sequence += 1
    c = { epoch: sequence, applied: 0 }
    calls.set(key, c)
  }
  sequence += 1
  return { epoch: c.epoch, id: sequence }
}

/** Is this answer from the current view of the owner, and not older than one applied? */
function isCurrent(key: string, token: CallToken): boolean {
  const c = calls.get(key)
  return !!c && c.epoch === token.epoch && token.id >= c.applied && entries.has(key)
}

/** Apply one answer, if it is still about what this owner is doing. */
function apply(
  owner: AskOwner,
  token: CallToken,
  res: Awaited<ReturnType<typeof askServer>>,
  expectedId: string | null,
): void {
  const key = askOwnerKey(owner)
  if (!isCurrent(key, token)) return // a remount or a newer answer got there first
  const c = calls.get(key)!
  c.applied = token.id

  const aboutThisOwner = (v: AskView | null): AskView | null => {
    if (!v || v.childId !== owner.childId) return null
    if (expectedId !== null && v.requestId !== expectedId) return null
    return v
  }

  if (!res.ok) {
    if (res.code === 'denied') {
      // Revoked, expired, or never valid for this browser: say so, and stop asking.
      clearEnrollment(owner)
      put(key, {
        enrolled: false,
        loaded: true,
        view: null,
        checking: false,
        busy: false,
        message: ASK_MESSAGES.denied,
        problems: null,
      })
      return
    }
    const keepView = aboutThisOwner(res.view ?? null)
    const shown = entries.get(key)?.view ?? null
    if (!keepView && shown?.state === 'ready' && res.code === 'unavailable') {
      // Transient: keep the SAME request's view as a non-playable "checking" view,
      // so polling continues and the exact Ready can come back. No link meanwhile.
      put(key, {
        loaded: true,
        busy: false,
        message: null,
        problems: null,
        checking: true,
        view: { ...shown, previewUrl: null, canSend: false },
      })
      return
    }
    put(key, {
      loaded: true,
      busy: false,
      checking: false,
      // A "not found" for an idea that exists only on this tablet is no error.
      message: res.code === 'not-found' ? null : res.message,
      problems: res.problems ?? null,
      ...(keepView
        ? { view: keepView }
        : // An answer that cannot confirm Ready must not leave it advertised.
          shown?.state === 'ready'
          ? { view: null }
          : {}),
    })
    return
  }
  const view = aboutThisOwner(res.view)
  // `load` with nothing current answers `view: null`; a wrong-owner or wrong-idea
  // answer is dropped without clearing what is already on screen.
  const dropped = res.view !== null && view === null
  put(key, {
    loaded: true,
    busy: false,
    message: null,
    problems: null,
    ...(dropped ? {} : { view, checking: false }),
  })
}

// ── Actions ─────────────────────────────────────────────────────────────────

/** The server's current word on this owner's idea. */
export async function refreshAsk(owner: AskOwner): Promise<void> {
  const enr = readEnrollment(owner)
  const key = askOwnerKey(owner)
  if (!enr) {
    put(key, { enrolled: false, loaded: true, view: null })
    return
  }
  ensure(owner)
  const pending = readPending(owner)
  // A "check again" after a failed first lookup is an ordinary lookup, shown as pending.
  if (!pending && entries.get(key)?.lookupFailed) put(key, { loaded: false, lookupFailed: false })
  const id = nextCall(key)
  const res = await askServer({
    ...(pending ? { action: 'status', requestId: pending.requestId } : { action: 'load' }),
    ...enr,
  })
  // Adopt the server's own idea when this tablet has none (a cleared browser, a
  // second visit): the private save is what makes "load" mean something.
  // …but only if nothing was typed while the answer was on its way: the server's
  // copy must never overwrite words this tablet kept in the meantime.
  // A reply from an earlier view of this owner, or older than one already applied,
  // touches neither the store nor local storage.
  if (!isCurrent(key, id)) return
  if (!pending && !readPending(owner) && res.ok && res.view && res.view.childId === owner.childId) {
    writePending(owner, {
      requestId: res.view.requestId,
      want: res.view.originals?.want ?? '',
      how: res.view.originals?.how ?? '',
      publicWant: res.view.publicLines?.want ?? '',
      publicHow: res.view.publicLines?.how ?? '',
    })
  }
  // A formerly empty load is bound to the CURRENT owner-scoped draft id, so a local
  // edit made while it was in flight can never make the other id's view its status.
  const expectedId = pending ? pending.requestId : (readPending(owner)?.requestId ?? null)
  apply(owner, id, res, expectedId)
  if (!pending && isCurrent(key, id)) {
    // An ok answer carrying another child's view is not an authoritative "no current
    // request": it was dropped above, so the lookup is unanswered and must be retried.
    const wrongOwner = res.ok && res.view !== null && res.view.childId !== owner.childId
    const noAnswer = wrongOwner || (!res.ok && res.code !== 'denied' && res.code !== 'not-found')
    put(key, { lookupFailed: noAnswer })
  }
}

/** The pending idea, creating its id the first time words are kept. */
export function keepWords(owner: AskOwner, words: Omit<AskPending, 'requestId'>): AskPending {
  return keepWordsChecked(owner, words).pending
}

/**
 * Like `keepWords`, but also says whether the request id is durably bound on this
 * tablet: true if an id was already stored (the new words may still fail to save
 * without losing the id) or the fresh one was written and read back.
 */
function keepWordsChecked(
  owner: AskOwner,
  words: Omit<AskPending, 'requestId'>,
): { pending: AskPending; idDurable: boolean } {
  const existing = readPending(owner)
  const next: AskPending = { requestId: existing?.requestId ?? newRequestId(), ...words }
  const written = writePending(owner, next)
  return { pending: next, idDurable: written || existing !== null }
}

/** Save the child's own words privately on the server (originals only). */
export async function saveAsk(owner: AskOwner, words: Omit<AskPending, 'requestId'>): Promise<void> {
  const enr = readEnrollment(owner)
  if (!enr) return
  const key = askOwnerKey(owner)
  ensure(owner)
  if (entries.get(key)?.busy) return
  const { pending, idDurable } = keepWordsChecked(owner, words)
  if (!idDurable) {
    put(key, { message: ASK_LOCAL_STORAGE_MESSAGE })
    return
  }
  put(key, { busy: true })
  const id = nextCall(key)
  const res = await askServer({
    action: 'save',
    requestId: pending.requestId,
    want: pending.want,
    how: pending.how,
    ...enr,
  })
  apply(owner, id, res, pending.requestId)
}

/** Send the confirmed public lines. One tap, one call; the server decides. */
export async function sendAsk(owner: AskOwner, words: Omit<AskPending, 'requestId'>): Promise<void> {
  const enr = readEnrollment(owner)
  if (!enr) return
  const key = askOwnerKey(owner)
  ensure(owner)
  // A second tap while the first is in flight is the same send, not another.
  if (entries.get(key)?.busy) return
  const { pending, idDurable } = keepWordsChecked(owner, words)
  if (!idDurable) {
    // No durable request id means a lost answer could not be recovered: send nothing.
    put(key, { message: ASK_LOCAL_STORAGE_MESSAGE, problems: null })
    return
  }
  put(key, { busy: true, message: null, problems: null })
  const id = nextCall(key)
  const res = await askServer({
    action: 'submit',
    requestId: pending.requestId,
    want: pending.want,
    how: pending.how,
    publicWant: pending.publicWant,
    publicHow: pending.publicHow,
    ...enr,
  })
  apply(owner, id, res, pending.requestId)
}

/** Send again / try again / check again for the idea already in hand. */
export async function retryAsk(owner: AskOwner): Promise<void> {
  const enr = readEnrollment(owner)
  const pending = readPending(owner)
  if (!enr || !pending) return
  const key = askOwnerKey(owner)
  ensure(owner)
  if (entries.get(key)?.busy) return
  put(key, { busy: true, message: null, problems: null })
  const id = nextCall(key)
  const res = await askServer({ action: 'retry', requestId: pending.requestId, ...enr })
  apply(owner, id, res, pending.requestId)
}

/** Walk away from a finished idea and start another. Clears the words, not the record. */
export function startNewAsk(owner: AskOwner): void {
  clearPending(owner)
  const key = askOwnerKey(owner)
  ensure(owner)
  calls.delete(key)
  put(key, { view: null, checking: false, message: null, problems: null, busy: false })
}

/** Enrol this browser with a staff code. */
export async function enrollAsk(owner: AskOwner, code: string): Promise<void> {
  const key = askOwnerKey(owner)
  ensure(owner)
  if (entries.get(key)?.busy) return
  put(key, { busy: true, message: null })
  const res = await redeemEnrollment(owner, code)
  if (res.ok && readEnrollment(owner)) {
    // Lookup pending BEFORE the enrolled view is exposed.
    put(key, { enrolled: true, loaded: false, lookupFailed: false, view: null, busy: false, message: null })
    await refreshAsk(owner)
    return
  }
  put(key, { busy: false, message: res.ok ? ASK_MESSAGES.unavailable : res.message })
}

/** Test seam: forget everything held in memory. */
export function resetBlockMuncherAskStoreForTests(): void {
  entries.clear()
  calls.clear()
  emit()
}

// ── The hook ────────────────────────────────────────────────────────────────

/** States that are still moving, so the tablet asks again now and then. */
const POLLING = new Set(['sending', 'building'])
const POLL_MS = 15_000
/** How often a shown Ready link is re-confirmed. */
const READY_POLL_MS = 60_000

export interface AskActions {
  refresh: () => Promise<void>
  save: (words: Omit<AskPending, 'requestId'>) => Promise<void>
  send: (words: Omit<AskPending, 'requestId'>) => Promise<void>
  retry: () => Promise<void>
  startNew: () => void
  enroll: (code: string) => Promise<void>
}

const subscribe = (l: () => void): (() => void) => {
  listeners.add(l)
  return () => {
    listeners.delete(l)
  }
}

/**
 * `owner` is the family and child this tablet is acting FOR. Off (`enabled` false
 * or no owner) the hook is inert: no storage read, no call, no timer.
 */
export function useBlockMuncherAsk(owner: AskOwner | null): { entry: AskEntry; actions: AskActions } {
  const enabled = blockMuncherAskEnabled()
  const familyId = enabled ? owner?.familyId : undefined
  const childId = enabled ? owner?.childId : undefined
  const scoped = useMemo<AskOwner | null>(
    () => (familyId && childId ? { familyId, childId } : null),
    [familyId, childId],
  )

  const entry = useSyncExternalStore(
    subscribe,
    () => (scoped ? ensure(scoped) : EMPTY),
    () => EMPTY,
  )

  useEffect(() => {
    if (!scoped) return
    activate(scoped)
    void refreshAsk(scoped)
  }, [scoped])

  // A Ready link is not final: the server re-confirms it against the pull request
  // and takes it away if that closes or moves, so a visible Ready is asked about
  // again now and then (slowly; the server answers a fresh one without GitHub).
  const viewState = entry.enrolled ? (entry.view?.state ?? null) : null
  const pollEvery = viewState === null ? null : viewState === 'ready' ? (entry.checking ? POLL_MS : READY_POLL_MS) : POLLING.has(viewState) ? POLL_MS : null
  useEffect(() => {
    if (!scoped || pollEvery === null) return
    const timer = setInterval(() => {
      if (typeof document === 'undefined' || document.visibilityState !== 'hidden') void refreshAsk(scoped)
    }, pollEvery)
    return () => clearInterval(timer)
  }, [scoped, pollEvery])

  const actions = useMemo<AskActions>(
    () => ({
      refresh: () => (scoped ? refreshAsk(scoped) : Promise.resolve()),
      save: (words) => (scoped ? saveAsk(scoped, words) : Promise.resolve()),
      send: (words) => (scoped ? sendAsk(scoped, words) : Promise.resolve()),
      retry: () => (scoped ? retryAsk(scoped) : Promise.resolve()),
      startNew: () => {
        if (scoped) startNewAsk(scoped)
      },
      enroll: (code) => (scoped ? enrollAsk(scoped, code) : Promise.resolve()),
    }),
    [scoped],
  )

  return { entry, actions }
}
