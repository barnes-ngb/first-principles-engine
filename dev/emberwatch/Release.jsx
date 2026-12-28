import { useLayoutEffect, useRef, useState } from 'react'
import { doc, onSnapshot } from 'firebase/firestore'
import { getFirebaseAuth } from '../../src/core/firebase/firebase'
import { db } from '../../src/core/firebase/firestore'
import { Card, StudioSession } from './Card'
import { FireflyEntry } from './FireflyTrails'
import { accountStore, tabletRepository } from './accountStore'

// The parent page has already resolved the signed-in child, enrollment and
// shelf. Independently require fresh permission for the village. No pairing
// secret, trial grant, fallback child or cached snapshot grants this access.
export default function Release({familyId, childId, claim}) {
  const [session, setSession] = useState(null)
  const generation = useRef(0)
  useLayoutEffect(()=>{
    const auth = getFirebaseAuth()
    const viewer = auth.currentUser
    const current = () => auth.app === db.app && viewer?.uid === familyId &&
      viewer.isAnonymous === false && auth.currentUser === viewer
    if (!current() || ![familyId,childId].every(id=>typeof id==='string' && /^[\w-]+$/.test(id))) return

    const enrollment = doc(db,'families',familyId,'settings','buildStudio_'+childId)
    const capability = doc(db,'families',familyId,'settings','emberwatchRelease')
    const enrolled = opt => opt?.enabled === true && opt.childId === childId
    const released = grant => grant?.schema === 1 && Object.keys(grant).length === 4 &&
      grant.enabled === true && grant.familyId === familyId && grant.childId === childId
    const authorize = (opt,grant) => enrolled(opt) && released(grant)

    let mounted = true
    let visit = null
    const verified = new Set()
    const checks = [[capability,released],[enrollment,enrolled]]
    function close() {
      if (!visit) return
      visit = null // Invalidate even a pending async callback before React renders.
      if (mounted) setSession(null)
    }
    function update(ref, valid) {
      if (!mounted) return
      if (!valid || !current()) {
        verified.delete(ref)
        close()
        return
      }
      verified.add(ref)
      if (visit || verified.size !== checks.length) return

      const scope = {familyId,childId}
      const allowed = () => mounted && visit?.scope === scope && current()
      // This is the same project-checked account and immutable operations as
      // the private preview. Only the authorization documents differ.
      let repository
      try {
        repository = tabletRepository({db,...scope,enrollment,capability,authorize,allowed})
      } catch {
        return // Unsupported Firebase project. The other games remain available.
      }
      const store = accountStore({repository,allowed,storage:()=>localStorage})
      visit = {scope,allowed,store,release:true,outing:import.meta.env.VITE_EMBERWATCH_OUTING==='true',
        busyNight:import.meta.env.VITE_EMBERWATCH_BUSY_NIGHT==='true',id:++generation.current,Trails:FireflyEntry}
      setSession(visit)
    }
    const stops = checks.map(([ref,valid])=>onSnapshot(ref,{includeMetadataChanges:true},snap=>{
      const {fromCache,hasPendingWrites} = snap.metadata
      update(ref,!fromCache && !hasPendingWrites && valid(snap.data()))
    },()=>update(ref,false)))
    return ()=>{
      mounted = false
      close()
      stops.forEach(stop=>stop())
    }
  },[familyId,childId])

  if (!session?.allowed() || session.scope.familyId!==familyId || session.scope.childId!==childId) return null
  return <StudioSession.Provider key={session.id} value={session}>
    <Card familyId={familyId} childId={childId} claim={claim}/>
  </StudioSession.Provider>
}
