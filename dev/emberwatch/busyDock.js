import { nightPicture, weatherIcon } from './nightPicture.js'
import { decision, nights, names, actions, cost } from './dockRules.js'
import { practiceTrip } from './practiceTrip.js'
import { waiting } from './tripPicture.js'
import { welcomeFeast } from './welcomeFeast.js'
import { crossingDock } from './crossingDock.js'

export { decision, nights }
const example={below:2,shadow:''}

function describe(rule){
  if(!rule)return 'Play by hand'
  return 'Night '+rule.night+' · '+(rule.shadow?'Shadow → '+actions[rule.shadow]+' · ':'')+'Fetch below '+rule.below
}
const same=(a,b)=>a?.below===b.below && a.shadow===b.shadow && a.night===b.night

export function busyDock({screen,menu,button,bar,add,read,change,home,back,draw,speak,status},entry){
  let rule={...(read().river.routine??example)}
  let index=(rule.night??1)-1, turns=[], teaching=false, pause=false
  let played=Boolean(read().river.routine), idea=Boolean(rule.shadow), picking=false
  // Hand play can change its forecast. Keep the editor's forecast with its draft.
  let draftIndex=null, restoredHand=false, trip=null
  function reset(){
    restoredHand=false
    turns=[]
    draw()
  }
  function edit(patch){
    rule={...rule,...patch}
    if(Object.hasOwn(patch,'shadow'))picking=false
    reset()
  }
  function step(hand){
    restoredHand=false
    const turn=decision(turns.at(-1)?.fuel??2,nights[index][turns.length],rule,hand)
    turns.push(turn)
    if(turns.length===4)played=true
    draw()
  }
  function save(restore){
    const tested={...rule,night:index+1}
    change((g,q)=>{
      if(restore){
        if(q.previous)q.routine=q.previous
        else delete q.routine
        delete q.previous
      }else{
        if(q.routine)q.previous=q.routine
        q.routine=tested
      }
      return ''
    },true,()=>{
      if(restore){
        rule={...(read().river.routine??example)}
        index=(rule.night??1)-1
        idea=Boolean(rule.shadow)
        picking=false
        turns=[]
        teaching=Boolean(read().river.routine)
        draftIndex=null
        restoredHand=!teaching
      }
    })
  }
  function tile(parent,text,css=''){
    const el=document.createElement('span')
    el.textContent=text
    el.className=css
    parent.append(el)
    return el
  }
  function line(parent,css='bar'){
    const row=document.createElement('div')
    row.className=css
    parent.append(row)
    return row
  }
  function icon(parent,sky){
    parent.insertAdjacentHTML('afterbegin',weatherIcon(sky))
  }
  function rules(panel,last){
    const label=line(panel)
    tile(label,'If fuel is below')
    for(const below of [1,2,3]){
      const pick=button(label,String(below),()=>edit({below}),below===rule.below)
      pick.setAttribute('aria-pressed',String(below===rule.below))
    }
    const branch=line(panel,'branches')
    const card=(key,text)=>tile(branch,text,last?.branch===key?'chosen':'')
    card('below','↓ Fetch +2')
    card('else','Else → Watch')
  }
  function priority(panel,last){
    if(!idea){
      button(line(panel),'✦ I have an idea · Night 4',()=>{idea=true;reset()})
    }else{
      const row=line(panel)
      const condition=button(row,'Shadow',()=>{picking=true;reset()},Boolean(rule.shadow||picking))
      icon(condition,'S')
      if(picking||rule.shadow){
        tile(row,'→')
        for(const key of ['watch','fetch']){
          const choice=button(row,actions[key],()=>edit({shadow:key}),!picking&&rule.shadow===key)
          if(last?.branch==='shadow'&&last.action===key)choice.classList.add('chosen')
        }
      }else tile(row,'First?')
      button(row,'Remove',()=>{idea=false;edit({shadow:''})})
      if(picking)tile(panel,'Pick what Pip does first.','pip-state')
      else if(rule.shadow)tile(panel,'Otherwise…','pip-state')
    }
  }
  const tools={screen,menu,button,add,line,tile,draw,speak}
  if(entry==='create'||entry==='kept')return crossingDock(tools,entry,{read,change,status,back})
  if(entry==='feast')return welcomeFeast(tools,back,'Back to dock')
  if(entry==='maker')trip=practiceTrip(tools,{
    maker:true,exit:back,backLabel:'Back to dock',
    original:read().river.routine??{below:2,shadow:'watch'},
  })
  return {show,back:()=>trip?trip.back():back()}
  function show(){
    if(trip)return trip.show()
    const {routine,previous}=read().river
    const sky=nights[index], n=turns.length, done=n===4
    const last=turns.at(-1), fuel=last?.fuel??2
    const missed=turns.findIndex(t=>t.miss)
    const progress=turns.filter(t=>!t.miss).length
    const won=progress===4
    const canApply=teaching && won && !same(routine,{...rule,night:index+1})
    const clue=done?(won?'Boat home! Try another night.':'Find the first delay. Try a different move.'):
      names[sky[n]]+' next. '+(sky[n]==='S'?'Watch for the shadow. ':sky[n]==='G'?'Fog takes two fuel. ':'Clear takes one fuel. ')+
      'Fetch adds two, up to four. You have '+fuel+'.'
    const head=screen('Pip’s Busy Night')
    head.classList.add('night-head')
    button(head,'← River',back)
    head.append(menu.querySelector('h2'))
    if(pause){
      button(head,'Village',home)
      add('p','Lamp paused · '+n+' / 4')
      button(bar(),'Resume',()=>{pause=false;draw()},true)
      return
    }
    button(head,'Hear clue',()=>speak(clue))
    button(head,'Pause',()=>{pause=true;draw()})
    button(head,'Village',home)
    const layout=add('div','','dock-layout')
    const left=line(layout,'dock-scene')
    const right=line(layout,'dock-tools')
    const forecast=line(left,'forecast')
    for(const [i,event] of [...sky].entries()){
      const result=turns[i]
      const box=line(forecast,result?(result.miss?'delay':'passed'):i===n?'next':'')
      icon(box,event)
      tile(box,names[event])
      tile(box,(result?result.miss?'! ':'✓ ':i===n?'▶ ':'')+'−'+cost(event))
    }
    left.insertAdjacentHTML('beforeend',nightPicture(progress,fuel,last,sky[n]))
    const meter=line(left)
    tile(meter,'Fuel '+fuel)
    for(let i=0;i<4;i++)tile(meter,'',i<fuel?'oil full':'oil')
    tile(meter,'⛵ '+progress+' / 4')
    const trace=line(left,'dock-trace')
    trace.setAttribute('role','status')
    if(last){
      const branch={shadow:'Shadow first',below:last.before+' < '+rule.below,else:last.before+' ≥ '+rule.below,hand:'You'}
      tile(trace,branch[last.branch]+' → '+actions[last.action]+' · '+names[last.sky])
      const added=last.filled-last.before
      const math=last.before+(last.action==='fetch'?' + '+added:'')+' − '+cost(last.sky)
      tile(trace,math+(last.filled<cost(last.sky)?' · Empty':' = '+fuel)+' · '+(last.miss|| (won?'Boat home!':'Boat moves!')),last.miss?'warn':'')
    }else{
      tile(trace,'Bring the boat home in 4 moves.')
      tile(trace,'Fetch adds 2 · Lamp holds 4')
    }
    const caption=done?won?'★ Boat home!':'Boat waiting · '+(4-progress)+' delayed':
      names[sky[n]]+' next · '+(sky[n]==='S'?'Keep watch!':'Costs '+cost(sky[n])+' fuel')
    tile(right,caption,'dock-caption')
    if(done){
      const invite=button(line(left),'Help them cross',()=>{
        const draft=teaching&&won
        trip=practiceTrip(tools,{
          exit:()=>{trip=null;draw()},backLabel:'Back to night',
          source:draft?'My test':routine?'Saved rule':'Demo',
          original:draft?rule:routine??{below:3,shadow:'watch'}})
        draw()
      },true)
      invite.insertAdjacentHTML('afterbegin',waiting)
    }
    if(teaching){
      priority(right,last)
      rules(right,last)
      const run=line(right)
      button(run,!n?'Test':done?'Test again':'Next turn',()=>{if(done)turns=[];step()},!picking,picking)
      button(run,'Apply',()=>save(false),canApply,!canApply)
      button(run,'Take over',()=>{
        draftIndex=index
        teaching=false
        if(done)turns=[]
        draw()
      })
    }else{
      if(!done){
        const play=line(right,'bar hand')
        button(play,'🪔 Fetch +2',()=>step('fetch'))
        button(play,'👀 Watch',()=>step('watch'))
      }
      if(draftIndex!==null)button(line(right),'Back to my rule',()=>{
        index=draftIndex
        draftIndex=null
        teaching=true
        reset()
      },true)
      if(played && (draftIndex===null || routine))button(line(right),routine?'Replay Pip · Night '+routine.night:'Teach Pip',()=>{
        draftIndex=null
        teaching=true
        rule={...(routine??example)}
        if(routine)index=routine.night-1
        idea=Boolean(rule.shadow)
        picking=false
        reset()
      },done && draftIndex===null)
    }
    if(n){
      const replay=line(right)
      if(missed>=0 && missed<n-1)button(replay,'First delay',()=>{turns.length=missed+1;draw()})
      button(replay,'↶ Back one',()=>{turns.pop();draw()})
      button(replay,'Retry night',reset)
    }
    if(played){
      const choose=line(right,'bar nights')
      tile(choose,'Night')
      for(let i=0;i<(idea||index===3?4:3);i++){
        const pick=button(choose,String(i+1),()=>{index=i;reset()},i===index)
        pick.setAttribute('aria-label','Night '+(i+1))
        pick.setAttribute('aria-pressed',String(i===index))
      }
    }
    if(routine){
      const saved=bar()
      tile(saved,status()+' · '+describe(routine))
      button(saved,'Restore previous · '+describe(previous),()=>save(true))
    }else if(restoredHand){
      add('div','Hand play restored · '+status(),'result').setAttribute('role','status')
    }
  }
}
