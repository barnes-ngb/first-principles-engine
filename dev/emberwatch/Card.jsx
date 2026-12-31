import { createContext, useContext, useEffect, useRef, useState } from 'react'
import { Button, Paper, Stack, Typography } from '@mui/material'
import { crewSummary } from './trailCrew.js'
import { crossingSummary } from './crossing.js'
import { trailSummary } from './trail.js'
export const StudioSession = createContext(null)

function summary({world:g}, detailed=false) {
  const bell = rule => rule === 'pine' ? 'pine' : 'gatepost'
  const gate = g.gate ? 'Gate standing' : g.damage ? 'Gate needs repair' : 'Open gate'
  const phase = g.phase === 'night' ? 'Night ' : g.phase === 'dawn' ? 'Dawn ' : 'Day '
  const details = [phase+g.day, g.wood+(g.wood===1?' log':' logs'), gate]
  if (g.seen) details.push('Bell at the '+bell(g.bell))
  if (g.shine) details.push('Light at the '+bell(g.shine))
  if (g.courier) details.push(g.courier==='clue'?'Letter on bridge':'Mailbox by cottage')
  if (g.river) {
    const q=g.river
    details.push(q.dock?'Dock lit':q.beacon && q.steps===3?'Courier home':'Lost Courier')
    if(q.crossing)details.push(detailed?crossingSummary(q.crossing):'⛵ '+q.crossing.name)
    const dockRule = rule => 'Night '+rule.night+' · Fetch below '+rule.below+(rule.shadow?', shadow first → '+rule.shadow:'')
    if (q.routine) details.push('Busy Night · '+dockRule(q.routine))
    if (detailed && q.previous) details.push('Restore dock · '+dockRule(q.previous))
    if (q.active) details.push('Pip · '+q.active+(q.done?' done':q.paused?' paused':' active'))
    if (detailed) details.push('Trail '+q.steps+' · Watch '+q.visitor+' · '+(q.route||'River')+' '+q.mile,
      q.bridge?'Bridge repaired':'Broken bridge',q.post?'Watch post':'No post',
      q.beacon?'Beacon lit':'Beacon off',q.broken?'Lantern broken':q.revealed?'Visitor lit':'Watch ready',
      ...Object.entries(q.plans).map(([name,plan])=>name==='wood'?
        'Wood '+plan.target+(plan.repeat?' keep stocked':' once'):name==='watch'?'Ring '+plan.when:'Flash '+plan.first),
      ...(q.lamps!=null?['Dock lights '+q.lamps.toString(2).padStart(4,'0')]:[]))
  }
  if (g.trail?.crew) details.push(crewSummary(g.trail))
  if (g.trail) details.push(trailSummary(g.trail,detailed))
  if (g.garden) {
    const layout = rule => (rule.stamp==='moon'?'Moon':'Sun')+' at '+rule.then+
      (rule.stamp==='moon'?', Sun':', Moon')+' at '+rule.else
    details.push(layout(g.garden))
    if (detailed && Object.hasOwn(g,'undoGarden')) {
      details.push('Undo garden to '+(g.undoGarden ? layout(g.undoGarden) : 'unopened mailbox'))
    }
  }
  if (detailed) {
    details.push(Math.floor(g.clock)+'s', 'Gate costs '+g.price+' logs',
      'Spent '+g.invested, 'Rule revision '+g.ruleRevision)
    if (g.activeBell) details.push('This night at the '+bell(g.activeBell))
    if (g.activeShine) details.push('Path light at '+bell(g.activeShine))
    if (g.undoBell) details.push('Undo to '+bell(g.undoBell)+(g.undoShine?', light at '+bell(g.undoShine):', light off'))
  }
  return details.join(' · ')
}

export function Card({claim,familyId,childId}) {
  const session = useContext(StudioSession)
  if (!session || !familyId || !childId || session.scope.familyId !== familyId ||
      session.scope.childId !== childId || !session.allowed()) return null
  return <Village session={session} claim={claim}/>
}

function Village({session,claim}) {
  const {store, allowed} = session
  const [view,setView] = useState(null)
  const primary = useRef(null)
  const dialog = useRef(null)
  const alive = useRef(true)
  const focus = useRef(false)
  const retire = useRef(null)
  const busy = useRef(false)

  async function run(action='read',fromTrail=false) {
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
          return action==='device'||action==='account' ? store.resolve(view,action==='device') : store.inspect(action,view)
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
        if (!claim()) { setView(next); return }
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
            activeGame=mountValley(modal.firstChild,visit,done,session.gardenTools,session.outing,fromTrail,session.busyNight)
            session.game=activeGame
            window.addEventListener('popstate',pop)
            retire.current=()=>{
              window.removeEventListener('popstate',pop)
              if (history.state?.token === token) history.back()
              activeGame.stop()
              if (session.game===activeGame) session.game=null
              resolve()
            }
          })
        } finally {
          modal.close()
          if (activeGame && session.game===activeGame) {
            activeGame.stop()
            session.game=null
          }
          retire.current=null
        }
        if (allowed() && alive.current) {
          focus.current=true
          setView(await navigator.locks.request(store.accountKey,()=>store.inspect("leave")))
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
      {view && !view.error && session.Trails && <session.Trails
        invite={session.outing && !view.conflict && !view.offline && !(view.local?.pending&&view.local.confirmed)
          ? ()=>run('play',true) : undefined}
        view={view} claim={claim} allowed={allowed} scope={session.scope}/>}
      {!view ? <span>Checking village…</span> : view.error ? <>
        <span role="alert">{view.error}</span><Button ref={primary} onClick={()=>run()}>Retry</Button>
      </> : view.conflict ? <>
        <strong>Two villages · Choose one to keep playing</strong>
        <span>This device · {summary(view.local,true)}</span>
        <Button ref={primary} onClick={()=>run('device')}>Keep this device’s village</Button>
        {view.remote && <><span>Account · {summary(view.remote,true)}</span>
          <Button onClick={()=>run('account')}>Keep account village</Button></>}
        <span>The other copy will stay archived on this device. {store.account && 'Keeping this device’s village saves it to the account.'}</span>
      </> : <>
        {view.local && <span>{summary(view.local)}</span>}
        {session.release && !view.local && <span>
          Played the tablet trial? Tap <b>Save &amp; leave</b> there first. Wait for the account save, then refresh here.
        </span>}
        {store.account && view.local && !view.local.pending && !view.offline &&
          <span role="status">Saved to your account</span>}
        {(view.local?.pending || view.offline) && <span>Saved on this tablet · Sync pending <Button onClick={()=>run('sync')}>{store.account && !view.local?.confirmed ? 'Sync to account' : 'Retry'}</Button></span>}
        {!(store.account && view.local?.pending && view.local.confirmed) && <Button ref={primary} variant="contained" size="large" sx={{minHeight:56,textTransform:'none',fontWeight:700}}
          onClick={()=>run('play')}>{view.local?'Continue my village':'Start my village'}</Button>}
      </>}
    </Stack>
    <dialog aria-label="Emberwatch valley" ref={dialog} onCancel={e=>e.preventDefault()}
      style={{position:'fixed',padding:0,margin:0,border:0,maxWidth:'100%',maxHeight:'100dvh',width:'100%',height:'100dvh'}}>
      <div id="emberwatch"/>
    </dialog>
  </Paper>
}
