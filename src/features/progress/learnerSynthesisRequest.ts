import { useEffect, useSyncExternalStore } from 'react'
import { getFunctions, httpsCallable } from 'firebase/functions'
import { app } from '../../core/firebase/firebase'
import type { LearnerModel } from '../../core/types/learnerModel'

interface Request {
  familyId: string
  childId: string
}

interface Result {
  status: 'written' | 'skipped-stale' | 'skipped-no-model' | 'skipped-no-data' | 'failed'
  detail?: string
}

interface Guard {
  phase: 'pending' | 'waiting'
  revision: string
  changed: boolean
  timeout?: ReturnType<typeof setTimeout>
}

// The paid work and the wait for its snapshot outlive a route or profile.
// Keep no advice or errors here. Equality identifies the row we started from,
// never freshness (the marker alone decides that).
const guards = new Map<string, Guard>()
const listeners = new Set<() => void>()
const keyFor = ({ familyId, childId }: Request) => JSON.stringify([familyId, childId])
const revisionOf = (model: LearnerModel) =>
  JSON.stringify([model.updatedAt, model.synthesisStaleAt, model.synthesis?.generatedAt])

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}

function notify() {
  listeners.forEach((listener) => listener())
}

function release(key: string, guard: Guard) {
  if (guards.get(key) !== guard) return
  clearTimeout(guard.timeout)
  guards.delete(key)
  notify()
}

export function useSynthesisStatus(request: Request) {
  return useSyncExternalStore(subscribe, () => guards.get(keyFor(request))?.phase)
}

/** Observe the existing live read, including when the refresh button has gone.
 * A changed snapshot can arrive before the callable returns. In that case
 * retain the in-flight lock but skip the subsequent wait. */
export function useSynthesisSnapshot(familyId: string, model: LearnerModel | null) {
  useEffect(() => {
    if (!model) return
    const key = keyFor({ familyId, childId: model.childId })
    const guard = guards.get(key)
    if (!guard || guard.revision === revisionOf(model)) return
    if (guard.phase === 'waiting') release(key, guard)
    else guard.changed = true
  }, [familyId, model])
}

export async function requestSynthesis(request: Request, model: LearnerModel): Promise<Result | undefined> {
  const key = keyFor(request)
  if (guards.has(key) || model.childId !== request.childId) return
  const guard: Guard = { phase: 'pending', revision: revisionOf(model), changed: false }
  guards.set(key, guard)
  try {
    notify()
    const generate = httpsCallable<Request, Result>(getFunctions(app), 'generateLearnerSynthesisNow', { timeout: 70_000 })
    const { data } = await generate(request)
    if (data.status === 'written' && !guard.changed) {
      guard.phase = 'waiting'
      // A disconnected listener may never catch up. Restore the deliberate
      // retry after a minute without making a call or clearing the warning.
      guard.timeout = setTimeout(() => release(key, guard), 60_000)
      notify()
    }
    return data
  } finally {
    if (guard.phase === 'pending') release(key, guard)
  }
}
