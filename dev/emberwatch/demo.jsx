import { useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { flushSync } from 'react-dom'
import { Stack, Typography } from '@mui/material'
import Entry from '../../src/features/build-studio/BuildStudioChildEntry'
import { EDITABLE_GAMES } from '../../src/features/build-studio/buildStudioGames'
import { holdPendingSave, resetPendingSaveStore } from '../../src/features/build-studio/buildStudioPendingStore'
import { setAskTransportForTests, redeemEnrollment } from '../../src/features/build-studio/blockMuncherAskClient'
import { resolveBuildStudioAccess, BuildStudioAccess } from '../../src/features/build-studio/buildStudioAccess'
import { UserProfile } from '../../src/core/types/enums'
import { createVillageStore } from './store'

if (!import.meta.env.DEV || import.meta.env.VITE_EMBERWATCH_FIXTURE !== true) throw Error('Fixture only')

const device = new URLSearchParams(location.search).get('device') === '2' ? '2' : '1'
let fault = 'none', current
const root = createRoot(document.getElementById('root'))
const profiles = ['A','B','other','disabled','off','parent','loading','unmapped']

setAskTransportForTests(async data => {
  if (data.action === 'redeem') return {ok:true,enrollment:{childId:data.childId,grantId:'a'.repeat(64)}}
  return {ok:['status','load'].includes(data.action),code:'unavailable',view:null}
})

// Synthetic identity is per tab, never shared through the village store.
// Only a genuinely fresh tab defaults to A. Unknown or inaccessible identity
// fails closed, even on a reload from inside the valley.
const profileKey = 'emberwatch:fixture:profile'
function resumeProfile() {
  try { return sessionStorage.getItem(profileKey) ?? 'A' }
  catch { return 'disabled' }
}

function select(name) {
  if (!profiles.includes(name)) name='disabled'
  try { sessionStorage.setItem(profileKey,name) }
  catch { name='disabled' }
  const familyId = name === 'other' ? 'demo-other' : 'demo-family'
  const childId = name === 'B' ? 'demo-b' : 'demo-a'
  const scope = {familyId, childId}
  function access() {
    return resolveBuildStudioAccess({
      ...scope, profile:name === 'parent' ? UserProfile.Parents : name === 'B' ? UserProfile.London : UserProfile.Lincoln,
      isChildProfile:name !== 'parent', childrenLoading:name === 'loading', childrenFamilyId:familyId,
      resolvedChild:{id:childId}, profileChildResolved:name !== 'unmapped',
      optIn:{childId, status:'ready', enabled:profiles.includes(name) && name !== 'disabled'},
    })
  }
  const session = {name,scope,access}
  session.allowed = () => current === session && ['A','B','other'].includes(name) &&
    access() === BuildStudioAccess.ChildBuild
  session.store = createVillageStore({
    owner:[familyId,childId,'valley'].join('/'),device,allowed:session.allowed,
    fault:()=>fault,storage:()=>localStorage,
  })
  current = session
  flushSync(() => root.render(<Demo key={crypto.randomUUID()} session={session}/>))
}

import { StudioSession, Card } from './Card'

function Demo({session}) {
  const {access, name, scope} = session
  const [ready,setReady] = useState(false)
  useEffect(() => {
    let active = true
    if (access() === BuildStudioAccess.ChildBuild) {
      redeemEnrollment(scope,'fixture').finally(() => { if (active) setReady(true) })
    }
    return () => { active=false }
  },[scope,access])
  const reads = EDITABLE_GAMES.map(({projectId})=>({
    projectId,childId:scope.childId,versions:[],status:'ready',error:null,retry:()=>{},
  }))
  return <Stack spacing={2} sx={{maxWidth:560,mx:'auto',py:2,typography:'body1'}}>
    <Typography component="label">Simulated profiles & sync · Device {device} · Profile{' '}
      <select value={name} onChange={e=>select(e.target.value)}>
        {profiles.map(p=><option key={p}>{p}</option>)}
      </select>
    </Typography>
    {ready ? <StudioSession.Provider value={session}>
      <Entry {...scope} childName={'Player '+name}
      projectId={reads[0].projectId} versions={reads[0]} gameReads={{[reads[1].projectId]:reads[1]}}
      LocalVillage={session.allowed() ? Card : undefined}/>
      </StudioSession.Provider>
      : <p>{access() === BuildStudioAccess.Unsettled ? 'Checking profile…' : 'Studio unavailable for play'}</p>}
  </Stack>
}

window.studio = {
  profile:select, fail:name=>{fault=name}, world:()=>current.game?.world(), game:()=>current.game?.game(),
  key:()=>current.store.key, accountKey:()=>current.store.accountKey,
  hold(index){
    const owner={...current.scope,projectId:EDITABLE_GAMES[index].projectId}
    return holdPendingSave(owner,{scope:owner,label:'Local '+EDITABLE_GAMES[index].title,versionId:crypto.randomUUID()})
  },
  clear:resetPendingSaveStore,
}
document.addEventListener('click',e=>{if(e.target.closest('a'))e.preventDefault()},true)
if (history.state?.token) history.replaceState(null,'',location.pathname+location.search)
select(resumeProfile())
