import { createRoot } from 'react-dom/client'
import { flushSync } from 'react-dom'
import { onSnapshot } from 'firebase/firestore'
import BuildStudioPage from '../../src/features/build-studio/BuildStudioPage'
import { EDITABLE_GAMES } from '../../src/features/build-studio/buildStudioGames'
import { holdPendingSave, resetPendingSaveStore } from '../../src/features/build-studio/buildStudioPendingStore'
import { setAskTransportForTests, redeemEnrollment } from '../../src/features/build-studio/blockMuncherAskClient'
import { Identity } from './identity'
import { StudioSession, Card } from './Card'
import { connect, accessDoc, buildStudioOptInDoc } from './emulator'
import { accountRepository, accountStore } from './accountStore'
import * as gardenTools from './gardenEditor'
import { FireflyEntry } from './FireflyTrails'

const root = createRoot(document.getElementById('root'))
const profiles = ['A','B','other','disabled','off','parent','loading','unmapped']
const profileKey = 'emberwatch:account:profile'
let current, fault = 'none'

setAskTransportForTests(async data => {
  if (data.action === 'redeem') return {ok:true,enrollment:{childId:data.childId,grantId:'a'.repeat(64)}}
  return {ok:['status','load'].includes(data.action),code:'unavailable',view:null}
})

function render(session,message) {
  if (current !== session) return
  flushSync(()=>root.render(<main style={{maxWidth:600,margin:'auto',fontFamily:'sans-serif'}}>
    <label>Local account emulator · Profile{' '}
      <select value={session.name} onChange={e=>select(e.target.value)}>
        {profiles.map(p=><option key={p}>{p}</option>)}
      </select>
    </label>
    {message ? <p>{message} <button onClick={()=>select(session.name)}>Retry</button></p> :
      <Identity.Provider value={session}>
        <StudioSession.Provider value={session}>
          <BuildStudioPage LocalVillage={session.allowed() ? Card : undefined}/>
        </StudioSession.Provider>
      </Identity.Provider>}
  </main>))
}

async function select(name) {
  current?.stop?.()
  if (!profiles.includes(name)) name='unmapped'
  const session = current = {name,gardenTools,outing:true,busyNight:true,Trails:FireflyEntry}
  render(session,'Checking profile…')
  try {
    sessionStorage.setItem(profileKey,name)
    const client = await connect(name === 'other')
    if (current !== session) return
    const {familyId,auth} = client
    const profile = ['B','off','disabled'].includes(name) ? name : 'A'
    const childId = 'demo-' + profile.toLowerCase()
    const scope = session.scope = {familyId,childId}
    const capability = accessDoc(familyId,childId)
    const enrollment = buildStudioOptInDoc(familyId,childId)
    const matches = access => access?.familyId === familyId && access.childId === childId &&
      access.profile === profile && name !== 'unmapped'
    const authorize = (opt,access) => matches(access) && access.enabled === true &&
      opt?.childId === childId && opt.enabled === true && ['A','B','other'].includes(name)
    const allowed = session.allowed = () => current === session && session.enabled &&
      auth.currentUser?.uid === familyId
    const repository = accountRepository({...client,childId,enrollment,capability,authorize,allowed})
    session.store = accountStore({repository,allowed,storage:()=>localStorage,fault:()=>fault})
    if (['A','B','other'].includes(name)) await redeemEnrollment(scope,'fixture')
    if (current !== session) return
    const fresh = {}
    function update(key,snapshot) {
      if (current !== session) return
      fresh[key] = snapshot && !snapshot.metadata.fromCache && !snapshot.metadata.hasPendingWrites
        ? snapshot.data() ?? null : undefined
      session.enabled = authorize(fresh.opt,fresh.access)
      session.mapped = matches(fresh.access)
      render(session, fresh.opt === undefined || fresh.access === undefined
        ? 'Waiting for account verification…' : null)
    }
    const listeners = [[enrollment,'opt'],[capability,'access']].map(([ref,key])=>
      onSnapshot(ref,{includeMetadataChanges:true},s=>update(key,s),()=>update(key)))
    session.stop = () => listeners.forEach(stop=>stop())
  } catch {
    render(session,'Could not verify your account.')
  }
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
try { select(sessionStorage.getItem(profileKey) ?? 'A') }
catch { select('unmapped') }
