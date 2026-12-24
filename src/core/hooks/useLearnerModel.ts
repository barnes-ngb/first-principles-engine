import { useEffect, useState } from 'react'
import { doc, onSnapshot } from 'firebase/firestore'

import { learnerModelsCollection } from '../firebase/firestore'
import type { LearnerModel } from '../types/learnerModel'

export interface UseLearnerModelResult {
  /** The child's learner model, or null when none exists / not yet loaded. */
  model: LearnerModel | null
  /**
   * True until the first snapshot resolves (found or absent). Distinguishes
   * "still loading" from "loaded, no model" so callers can gate without acting
   * mid-load (e.g. the planner focus line stays silent until this is false).
   */
  loading: boolean
  /** A failed read is not permission to bootstrap a missing document. */
  loadFailed?: boolean
}

/**
 * Subscribe to a single child's learner model (doc id = childId) at
 * `families/{familyId}/learnerModels/{childId}` (FEAT-65, Phase 3b).
 *
 * **Read-only.** The model is owned by the seeder / Review-Chat writers / the
 * `learnerSynthesis` beat; surfaces read it and never regenerate on load (D6).
 * The first reusable read hook — the diag panel and Review Chat `getDoc` inline;
 * the Foundations tab and planner focus line share this instead.
 */
export function useLearnerModel(
  familyId: string | undefined,
  childId: string | undefined,
): UseLearnerModelResult {
  const key = JSON.stringify([familyId, childId])
  const initial = () => ({
    scope: { key },
    model: null as LearnerModel | null,
    loading: !!familyId && !!childId,
    loadFailed: false,
  })
  const [{ scope, model, loading, loadFailed }, setRead] = useState(initial)

  // Reset before paint. Each visit has its own scope object, even A → B → A.
  if (scope.key !== key) setRead(initial)

  useEffect(() => {
    // The synchronous key-change block above already reset model/loading for the
    // no-family/no-child case; just skip subscribing.
    if (!familyId || !childId) return
    let active = true
    function settle(next: LearnerModel | null, failed: boolean) {
      if (!active) return
      setRead((prev) => prev.scope === scope
        ? { scope, model: next, loading: false, loadFailed: failed }
        : prev)
    }
    const ref = doc(learnerModelsCollection(familyId), childId)
    const unsub = onSnapshot(
      ref,
      (snap) => {
        const next = snap.exists() ? snap.data() : null
        if (next && next.childId !== childId) settle(null, true)
        else settle(next, false)
      },
      (err) => {
        if (!active) return
        console.error('useLearnerModel failed:', err)
        settle(null, true)
        active = false
      },
    )
    return () => {
      active = false
      unsub()
    }
  }, [familyId, childId, scope])

  return { model, loading, loadFailed }
}
