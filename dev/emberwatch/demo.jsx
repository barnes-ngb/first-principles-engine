import { createContext, useContext, useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { flushSync } from 'react-dom'
import { Button, Paper, Stack, Typography } from '@mui/material'
import Entry from '../../src/features/build-studio/BuildStudioChildEntry'
import { EDITABLE_GAMES } from '../../src/features/build-studio/buildStudioGames'
import { holdPendingSave, resetPendingSaveStore } from '../../src/features/build-studio/buildStudioPendingStore'
import { setAskTransportForTests, redeemEnrollment } from '../../src/features/build-studio/blockMuncherAskClient'
import { resolveBuildStudioAccess, BuildStudioAccess } from '../../src/features/build-studio/buildStudioAccess'
import { UserProfile } from '../../src/core/types/enums'
import { createVillageStore } from './store'

if (!import.meta.env.DEV || import.meta.env.VITE_EMBERWATCH_FIXTURE !== true) throw Error('Fixture only')

const device = new URLSearchParams(location.search).get('device') === '2' ? '2' : '1'
let fault = 'none', current, game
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

const StudioSession = createContext(null)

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

function summary({world:g}, detailed=false) {
  const bell = rule => rule === 'pine' ? 'pine' : 'gatepost'
  const gate = g.gate ? 'Gate standing' : g.damage ? 'Gate needs repair' : 'Open gate'
  const phase = g.phase === 'night' ? 'Night ' : g.phase === 'dawn' ? 'Dawn ' : 'Day '
  const details = [phase+g.day, g.wood+(g.wood===1?' log':' logs'), gate]
  if (g.seen) details.push('Bell at the '+bell(g.bell))
  if (detailed) {
    details.push(Math.floor(g.clock)+'s', 'Gate costs '+g.price+' logs',
      'Spent '+g.invested, 'Rule revision '+g.ruleRevision)
    if (g.activeBell) details.push('This night at the '+bell(g.activeBell))
    if (g.undoBell) details.push('Undo to '+bell(g.undoBell))
  }
  return details.join(' · ')
}

function Card({claim}) {
  const session = useContext(StudioSession)
  const {store, allowed} = session
  const [view,setView] = useState(null)
  const primary = useRef(null)
  const dialog = useRef(null)
  const alive = useRef(true)
  const focus = useRef(false)
  const retire = useRef(null)
  const busy = useRef(false)

  async function run(action='read') {
    if (!allowed() || busy.current) return
    const release = action==='play' ? claim() : null
    if (action==='play' && !release) return
    busy.current=true
    setView(null)
    try {
      await navigator.locks.request(store.key,{ifAvailable:true},async lock=>{
        if (!lock) throw Error('Already open in another tab')
        if (!allowed() || !alive.current) return
        const next = await navigator.locks.request(store.accountKey,()=>{
          if (!allowed() || !alive.current) return null
          return action==='device'||action==='account' ? store.resolve(view,action==='device') : store.inspect()
        })
        if (!next || !allowed() || !alive.current) return
        if (action!=='play' || next.conflict || view.local?.id !== next.local?.id) {
          setView(next)
          return
        }
        const {mountValley} = await import('./valley')
        if (!allowed() || !alive.current) return
        // Loading the lazy chunk can span another game's pending save.
        release()
        if (!claim()) return
        const visit = store.open(next)
        const modal = dialog.current
        let activeGame
        modal.showModal()
        try {
          await new Promise(resolve=>{
            const token = visit.visit
            history.pushState({token},'', '#village')
            const pop = () => {
              if (history.state?.token !== token) {
                history.pushState({token},'', '#village')
                activeGame.exit()
              }
            }
            const done = () => {
              window.removeEventListener('popstate',pop)
              if (history.state?.token === token) {
                window.addEventListener('popstate',resolve,{once:true})
                history.back()
              } else resolve()
            }
            activeGame=mountValley(modal.firstChild,visit,done)
            game=activeGame
            window.addEventListener('popstate',pop)
            retire.current=()=>{
              window.removeEventListener('popstate',pop)
              if (history.state?.token === token) history.back()
              activeGame.stop()
              if (game===activeGame) game=null
              resolve()
            }
          })
        } finally {
          modal.close()
          if (activeGame && game===activeGame) {
            activeGame.stop()
            game=null
          }
          retire.current=null
        }
        if (allowed() && alive.current) {
          focus.current=true
          setView(await navigator.locks.request(store.accountKey,store.inspect))
        }
      })
    } catch (e) {
      if (alive.current && allowed()) setView({error:e.message==='Already open in another tab' ? e.message : 'Could not verify your village. Your saves are protected.'})
    } finally {
      busy.current=false
      release?.()
    }
  }

  useEffect(()=>{
    alive.current=true
    run()
    return ()=>{alive.current=false;retire.current?.()}
  },[])
  useEffect(()=>{
    if (view && focus.current) {
      primary.current?.focus()
      focus.current=false
    }
  },[view])

  return <Paper component="section" aria-label="Emberwatch" variant="outlined" sx={{p:2,borderRadius:2}}>
    <Stack spacing={1.5}>
      <Typography variant="h6" component="h2" fontWeight={800}>🔥 Emberwatch</Typography>
      {!view ? <span>Checking village…</span> : view.error ? <>
        <span role="alert">{view.error}</span><Button ref={primary} onClick={()=>run()}>Retry</Button>
      </> : view.conflict ? <>
        <strong>Two villages · Choose one to keep playing</strong>
        <span>This device · {summary(view.local,true)}</span>
        <Button ref={primary} onClick={()=>run('device')}>Keep this device’s village</Button>
        {view.remote && <><span>Account · {summary(view.remote,true)}</span>
          <Button onClick={()=>run('account')}>Keep account village</Button></>}
        <span>The other copy will stay archived on this device.</span>
      </> : <>
        {view.local && <span>{summary(view.local)}</span>}
        {(view.local?.pending || view.offline) && <span>Saved on this tablet · Sync pending <Button onClick={()=>run()}>Retry</Button></span>}
        <Button ref={primary} variant="contained" size="large" sx={{minHeight:56,textTransform:'none',fontWeight:700}}
          onClick={()=>run('play')}>{view.local?'Continue my village':'Start my village'}</Button>
      </>}
    </Stack>
    <dialog aria-label="Emberwatch valley" ref={dialog} onCancel={e=>e.preventDefault()}
      style={{position:'fixed',padding:0,margin:0,border:0,maxWidth:'100%',maxHeight:'100dvh',width:'100%',height:'100dvh'}}>
      <div id="emberwatch"/>
    </dialog>
  </Paper>
}

window.studio = {
  profile:select, fail:name=>{fault=name}, world:()=>game?.world(), game:()=>game?.game(),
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
