import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Button } from '@mui/material'
import { plantings, starter } from './gardens'
import { commands, confirmedGarden, example, traceTrail } from './firefly'
import { stage, stops } from './fireflyScene'
import './firefly.css'

const paths = {
  moon:<><path fill="#977ff3" d="M2 2h20v20H2z"/><path fill="#fff4bc" d="M14 4a8 8 0 1 0 6 12A8 8 0 0 1 14 4Z"/><path fill="white" d="M17 6h2v6h-2zM15 8h6v2h-6z"/></>,
  sun:<><path fill="#ffaf28" d="M12 0l3 5 6-2-2 6 5 3-5 3 2 6-6-2-3 5-3-5-6 2 2-6-5-3 5-3-2-6 6 2Z"/><circle fill="#9c4228" cx="12" cy="12" r="5"/></>,
  home:<><path fill="#ed5345" d="M1 5h22v15H1z"/><path fill="#fff1b4" d="M3 7h18v11H3z"/><path d="m3 8 9 6 9-6" stroke="#9d5134" strokeWidth="2" fill="none"/></>,
  flash:<path fill="#fff699" stroke="#ef8f24" d="M12 1l3 7 6-3-4 6 6 2-6 2 3 6-6-4-2 6-2-6-6 4 3-6-6-2 6-2-4-6 6 3Z"/>,
  bridge:<path fill="#f4a864" d="M1 7h3V4h3v3h10V4h3v3h3v5H1zm2 7h18v3H3zm1 3h3v4H4zm13 0h3v4h-3z"/>,
  tower:<path fill="#a7bbdd" d="M2 2h5v4h3V2h4v4h3V2h5v8H2zm2 10h16v10h-6v-6h-4v6H4z"/>,
}
const names = {moon:'Moon',sun:'Sun',home:'Mailbox',bridge:'Bridge',tower:'Tower',flash:'Flash'}
const labels = {moon:'Fly to Moon',sun:'Fly to Sun',home:'Fly home',flash:'Flash'}
function Icon({name}) {
  return <svg aria-hidden="true" viewBox="0 0 24 24">{paths[name]}</svg>
}

export function FireflyEntry({view,claim,allowed}) {
  const [game,setGame] = useState(null)
  const exit = useRef(null)
  const dialog = useRef(null)
  const entry = useRef(null)
  useLayoutEffect(()=>()=>exit.current?.(false),[])
  function open() {
    if (exit.current || !allowed()) return
    const release = claim()
    if (!release) return
    const modal = dialog.current
    const token = crypto.randomUUID()
    let pending
    const back = ()=>{if (history.state?.firefly!==token) finish(true)}
    function finish(mounted) {
      if (!exit.current) return
      exit.current=null
      clearTimeout(pending)
      window.removeEventListener('popstate',back)
      modal.close()
      release()
      if (mounted) {
        setGame(null)
        entry.current?.focus()
      }
    }
    function close(mounted=true) {
      if (!mounted) {
        // A revoked or replaced child cannot wait for navigation to finish.
        const pop = !pending && history.state?.firefly===token
        finish(false)
        if (pop) history.back()
        return
      }
      if (history.state?.firefly!==token) {finish(true);return}
      if (pending) return
      // Keep the chooser inert until this Back has settled. Otherwise a
      // fast second launch receives the old popstate and instantly exits.
      pending=setTimeout(()=>finish(true),1200)
      try {history.back()} catch {finish(true)}
    }
    exit.current=close
    try {
      modal.showModal()
      history.pushState({...history.state,firefly:token},'')
      window.addEventListener('popstate',back)
      setGame({garden:confirmedGarden(view)})
    } catch {
      close()
    }
  }
  return <>
    <Button id="firefly-trails" ref={entry} onClick={open} variant="outlined" size="large"
      sx={{minHeight:56,textTransform:'none',fontWeight:800,color:'white',background:'#26335a',
        '&:hover':{background:'#374176'}}}>
      <span aria-hidden="true" style={{color:'#ffec87',marginRight:9,fontSize:23}}>✦</span>Firefly Trails
    </Button>
    <dialog ref={dialog} id="fly-modal" aria-label="Firefly Trails"
      onCancel={event=>{event.preventDefault();exit.current?.()}}>
      {game && <Trails garden={game.garden} leave={()=>exit.current?.()}/>}
    </dialog>
  </>
}

function Places({places}) {
  return places.map((place,i)=><span key={i}><Icon name={place}/>{names[place]}</span>)
}

export function Trails({garden,leave}) {
  const [program,setProgram] = useState(example)
  const [selected,select] = useState(0)
  const [tested,setTested] = useState(null)
  const [phase,setPhase] = useState('edit')
  const [run,setRun] = useState(null)
  const [step,setStep] = useState(0)
  const [answer,setAnswer] = useState([])
  const canvas = useRef(null)
  const paint = useRef(null)
  const plots = useMemo(()=>plantings(garden??starter),[garden])
  const rehearsal = phase==='try'
  const editing = phase==='edit'
  const watching = phase==='watch'
  const result = phase==='result'
  const answering = phase==='answer'
  const full = program.length===4

  useLayoutEffect(()=>{
    paint.current = stage(canvas.current,plots)
  },[plots])

  // Each card gets its own visible interval, even after a dropped frame.
  // Hidden tabs restart the whole demonstration on request.
  useEffect(()=>{
    let frame, start, index=0
    const playing = phase==='try'||phase==='watch'
    function pause() {
      if (document.hidden && playing) {
        cancelAnimationFrame(frame)
        setPhase('paused')
      }
    }
    function tick(time) {
      if (document.hidden && playing) {pause();return}
      if (playing) {
        start ??= time
        const progress=(time-start)/(run.slow?1900:1100)
        if (progress>=1) {
          index++
          if (index===run.trace.steps.length) {
            if (phase==='try') setTested(run.trace)
            setPhase(phase==='try'?'edit':'answer')
            return
          }
          setStep(index)
          start=time
        }
        paint.current(run.trace.steps[index],(time-start)/(run.slow?1900:1100),time/1000)
      } else {
        const end = tested?.steps.at(-1)?.to
        paint.current(end?{from:end,to:end,command:'idle'}:null,1,time/1000)
      }
      frame=requestAnimationFrame(tick)
    }
    frame=requestAnimationFrame(tick)
    document.addEventListener('visibilitychange',pause)
    return ()=>{
      cancelAnimationFrame(frame)
      document.removeEventListener('visibilitychange',pause)
    }
  },[phase,run,tested])

  function change(next,index) {
    setProgram(next)
    select(Math.max(0,Math.min(next.length-1,index)))
    setTested(null)
    setRun(null)
    setAnswer([])
  }
  function move(offset) {
    const next = [...program]
    const [item] = next.splice(selected,1)
    next.splice(selected+offset,0,item)
    change(next,selected+offset)
  }
  function begin(mode,slow=false) {
    const trace = mode==='try' ? traceTrail(program,garden??starter) : tested
    setRun({mode,trace,slow})
    setStep(0)
    setAnswer([])
    setPhase(mode)
  }
  function tap(place) {
    if (!answering) return
    const next=[...answer,place]
    setAnswer(next)
    if (next.length===tested.flashes.length) setPhase('result')
  }
  const canPlay = Boolean(tested?.flashes.length)
  function status() {
    if (phase==='paused') return 'Ready to watch again?'
    if (rehearsal) return (step+1)+' · '+labels[program[step]]
    if (watching) return 'Watch for rings. Remember where they flash!'
    if (answering) return 'Tap the places in order · '+(answer.length+1)+' of '+tested.flashes.length
    if (result) return answer.every((v,i)=>v===tested.flashes[i])?'You found every flash!':'Let’s compare the trails.'
    if (!program.length) return 'Tap a picture to add your first step.'
    if (tested && !canPlay) return full?'Remove a step, then add Flash.':'Add Flash to make a game.'
    if (tested) return 'Ready! Play it yourself or pass the tablet.'
    return full?'Try the trail or tap a step to change it.':'Tap to add a step, or try your trail.'
  }
  return <div id="fly-game" data-phase={phase}>
    <header><div><h2>Firefly Trails</h2><small>{garden?'Your garden':'Practice garden'} · This visit only</small></div>
      <button id="fly-exit" onClick={leave}>Leave</button></header>
    <div className="fly-layout">
      <section>
        <div className="fly-scene">
          <canvas ref={canvas} width="360" height="144" aria-label="Firefly at the cottage, bridge and watchtower"/>
          <div className="fly-stops">
            {Object.keys(stops).map(place=><button key={place} id={'fly-'+place} disabled={!answering}
              onClick={()=>tap(place)}><b>{(plots[place]??['home']).map(key=>
                <Icon key={key} name={key}/>)}{names[place]}</b></button>)}
          </div>
        </div>
        <div role="status" id="fly-status">{status()}</div>
      </section>
      <section className="fly-tools">
        {(editing||rehearsal) && <>
          <div className="fly-row fly-cards">
            {Array.from({length:4},(_,i)=><button id={'fly-step-'+i} key={i}
              aria-label={(i+1)+' '+(labels[program[i]]??'Empty')} aria-pressed={i===(rehearsal?step:selected)&&Boolean(program[i])}
              disabled={!program[i]||!editing} onClick={()=>select(i)}>
              <small>{i+1}</small>
              {program[i]?<><Icon name={program[i]}/>{program[i]==='home'?'Home':names[program[i]]}</>:'–'}
            </button>)}
          </div>
          {editing && <>
            <div className="fly-row">
              <button id="fly-left" disabled={!selected} onClick={()=>move(-1)}>← Left</button>
              <button id="fly-right" disabled={selected>=program.length-1} onClick={()=>move(1)}>Right →</button>
              <button id="fly-remove" disabled={!program.length} onClick={()=>change(program.filter((_,i)=>i!==selected),selected)}>Remove</button>
              <button id="fly-clear" disabled={!program.length} onClick={()=>change([],0)}>Clear</button>
            </div>
            <div className="fly-row fly-add">
              {commands.map(key=><button id={'fly-add-'+key} key={key} disabled={full}
                onClick={()=>change([...program,key],program.length)}><Icon name={key}/>{labels[key]}</button>)}
            </div>
            {canPlay && <div className="fly-track"><b>Flashes</b><Places places={tested.flashes}/></div>}
            <div className="fly-row">
              <button id="fly-try" className="fly-gold" disabled={!program.length} onClick={()=>begin('try')}>Try</button>
              <button id="fly-play" disabled={!canPlay} onClick={()=>begin('watch')}>Play my game</button>
            </div>
            <div className="fly-row">
              <button id="fly-reset" onClick={()=>change(example,0)}>Reset example</button>
              <button id="fly-slow" disabled={!program.length} onClick={()=>begin('try',true)}>Slow trace</button>
            </div>
          </>}
        </>}
        {phase==='paused' && <button className="fly-gold" id="fly-resume" onClick={()=>begin(run.mode,run.slow)}>Watch again</button>}
        {(answering||result)&&<>
          {result&&<div id="fly-expected" className="fly-track"><b>Flashed</b><Places places={tested.flashes}/></div>}
          <div id="fly-answer" className="fly-track"><b>Your taps</b><Places places={answer}/></div>
          <div className="fly-row">
            <button id="fly-replay" className="fly-gold" onClick={()=>begin('watch')}>Replay</button>
            <button id="fly-slow" onClick={()=>begin('try',true)}>Slow trace</button>
          </div>
        </>}
        {!editing&&<button id="fly-edit" onClick={()=>setPhase('edit')}>Edit trail</button>}
      </section>
    </div>
  </div>
}
