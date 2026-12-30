import { canHost, planFeast, playFeast } from './feastRules.js'
import { badge, feastPicture } from './feastPicture.js'

const evenings=[{steps:1,embers:2},{steps:2,embers:1}]
const names={shadow:'Shadow near',fire:'Fire low',step:'Last step',ember:'Last ember',wood:'Add wood',ring:'Ring'}
const problem={fire:'Fire went out',shadow:'Shadow on the path'}
const ready=state=>!state.miss&&!state.embers&&!state.steps
const count=(n,unit)=>n+' '+unit+(n===1?'':'s')
const key=s=>s.steps+'-'+s.embers
const outcome=state=>problem[state.miss]??(ready(state)?'Feast time!':'')
const legend='0 means safe. 1 means act now.'
function ran(turn){
  const rule=turn.plan?.cards.find(c=>c.match)
  return (rule?names[rule.when]+' → ':'')+names[turn.action]
}
function summary(turns){
  const viaPip=turns.some(t=>t.pip)
  return turns.map(ran).join(viaPip?' / ':' → ')+' · '+outcome(turns.at(-1))
}

// A visit has no village, clock, save or Apply capability. Back drops this
// whole closure and reveals the very same parent (including a guest's draft).
export function welcomeFeast({screen,menu,button,add,line,tile,draw,speak},exit,backLabel){
  let supper=evenings[0], orchard=false, pip=false, program={woodFirst:false}
  let turns=[], setup=null, edit=null, demo=false
  const before=new Map(), solved=new Set()
  let lastSwitch=null
  window.speechSynthesis?.cancel()

  // These controls replace the panel under the player's finger. Only the
  // very next click can be a repeated tap. Keyboard clicks have detail 0.
  function switchButton(...args){
    const control=button(...args)
    control.addEventListener('click',event=>{
      if(event.detail)lastSwitch={x:event.clientX,y:event.clientY,time:event.timeStamp}
    },true)
  }
  function guardRetap(event){
    const tap=lastSwitch
    lastSwitch=null
    if(tap&&event.detail&&event.timeStamp-tap.time<280&&
       Math.hypot(event.clientX-tap.x,event.clientY-tap.y)<=10){
      event.preventDefault()
      event.stopPropagation()
    }
  }

  function leave(){
    window.speechSynthesis?.cancel()
    exit()
  }
  function back(){
    if(!demo&&!edit&&!setup)return leave()
    demo=false
    edit=setup=null
    draw()
  }
  function restart(next=supper){
    window.speechSynthesis?.cancel()
    supper=next
    turns=[]
    setup=edit=null
    draw()
  }
  function reprogram(patch){
    program={...program,...patch}
    solved.clear()
    restart()
  }
  function move(action){
    window.speechSynthesis?.cancel()
    const state=turns.at(-1)??supper
    const plan=pip?planFeast(state,program):null
    if(plan)action=plan.action
    const turn={...playFeast(state,action),action,pip,plan}
    turns.push(turn)
    if(ready(turn)&&pip)solved.add(key(supper))
    draw()
  }
  function remember(){
    if(turns.length&&outcome(turns.at(-1)))before.set(key(supper),summary(turns))
  }
  function retry(next){
    remember()
    restart(next)
  }
  function pick(row,label,selected,action,icon){
    const b=button(row,label,action,selected)
    b.setAttribute('aria-pressed',String(selected))
    if(icon)b.insertAdjacentHTML('afterbegin',badge(icon))
    return b
  }
  function spots(panel){
    const row=line(panel)
    for(const garden of [false,true])pick(row,garden?'Orchard':'Riverbank',garden===(setup?.orchard??orchard),()=>{
      if(setup)setup.orchard=garden
      else orchard=garden
      draw()
    })
  }
  function maker(panel){
    tile(panel,'Make a supper','dock-caption')
    for(const [prop,label,icon] of [['steps','Steps','shadow'],['embers','Embers','fire']]){
      const row=line(panel,'bar feast-set')
      tile(row,label).insertAdjacentHTML('afterbegin',badge(icon))
      for(const n of [0,1,2]){
        const b=pick(row,String(n),setup[prop]===n,()=>{setup[prop]=n;draw()})
        b.setAttribute('aria-label',label+' '+n)
      }
    }
    spots(panel)
    tile(panel,legend,'pip-state')
    const row=line(panel)
    button(row,'Try supper',()=>{
      orchard=setup.orchard
      retry({steps:setup.steps,embers:setup.embers})
    },true,!canHost(setup))
    button(row,'Cancel',()=>{setup=null;draw()})
  }
  function editor(panel){
    for(const [prop,question,choices] of [['when','What comes first?',['ember','step']],['action','What should Pip do?',['wood','ring']]]){
      tile(panel,question,'dock-caption')
      const row=line(panel)
      for(const id of choices)pick(row,names[id],edit[prop]===id,()=>{edit[prop]=id;draw()},id)
    }
    const row=line(panel)
    switchButton(row,'Use rule',()=>{remember();reprogram({first:edit})},true,!edit.when||!edit.action)
    button(row,'Cancel',()=>{edit=null;draw()})
    if(program.first)button(row,'Remove rule',()=>{remember();reprogram({first:null})})
  }
  function cards(panel,plan,finished){
    const box=line(panel,'feast-rules')
    const hit=plan.cards.findIndex(r=>r.match)
    for(const [i,card] of plan.cards.entries()){
      const run=i===hit
      const row=line(box,run?'chosen':card.match?'waiting':'')
      tile(row,names[card.when]).insertAdjacentHTML('afterbegin',badge(card.when))
      tile(row,'→')
      tile(row,names[card.action])
      tile(row,run?finished?'Ran':'Runs':card.match?finished?'Waited':'Waits':'Skip')
    }
  }
  function meter(row,n,unit,icon,problem,ok){
    const text=problem||(n?count(n,unit):ok)
    const label=tile(row,text,problem?'warn':n===1?'urgent':'')
    for(let i=0;i<n;i++)label.insertAdjacentHTML('afterbegin',badge(icon))
    return text
  }

  function show(){
    const head=screen('Welcome Feast · Practice')
    head.classList.add('night-head')
    button(head,backLabel,leave)
    head.append(menu.querySelector('h2'))
    const layout=add('div','','dock-layout feast')
    if(lastSwitch)layout.addEventListener('click',guardRetap,{capture:true,once:true})
    const left=line(layout,'dock-scene')
    const panel=line(layout,'dock-tools')
    const turn=demo?{...playFeast(evenings[0],'ring'),action:'ring'}:setup?null:turns.at(-1)
    const state=setup??turn??supper
    const win=ready(state), done=win||Boolean(state.miss)
    // Keep the same rows under a second tap on a move, Retry or Back one.
    // A supper that starts safe has no controls to reserve.
    const hasJobs=!ready(supper)
    const plan=planFeast(state,program)
    const stage=line(left,'hearth')
    stage.insertAdjacentHTML('beforeend',feastPicture(state,setup?.orchard??orchard,turn,win))
    const meters=line(left,'feast-meters')
    const steps=meter(meters,state.steps,'step',state.steps===1?'step':'shadow',state.miss==='shadow'?'Path blocked':'','Path clear')
    const embers=meter(meters,state.embers,'ember',state.embers===1?'ember':'fire',state.miss==='fire'?'Fire out':'','Fire bright')
    const trace=line(left,'dock-trace')
    trace.setAttribute('role','status')
    // Multiple cards may ask for the same action. Only the other job waited.
    const waiting=turn?.plan?.cards.find(c=>c.match&&c.action!==turn.action)
    const result=turn?(turn.pip?'Pip ran ':'You → ')+ran(turn)+(waiting?' · '+names[waiting.action]+' waited':''):''
    const clue=setup?canHost(state)?'Pick the steps and embers. 2 lets you wait one turn.':'Both need help now. This takes two helpers!':
      edit?'Pick a picture and a job. Pip checks this rule first.':
      demo?'One step left. I rang the bell. Now the path is clear!':
      state.miss?problem[state.miss]+'. Guests wait safely. Try again.':
      win?'Feast time! Everyone is at the table.':
      pip?'Pip runs the first match. Guide a guest to take a turn.':
      'One job per turn. One step or one ember means act now. Tap the bell or fire.'
    tile(trace,clue,state.miss||!canHost(state)?'warn':'')
    if(result&&!edit&&!demo)tile(trace,result)
    const prev=before.get(key(supper))
    if(prev&&!setup&&!demo&&!edit)tile(trace,'Before · '+prev,'feast-before')
    if(turn&&done&&!edit&&(prev||turn.pip))tile(trace,'Now · '+summary(turns))
    const hint=setup?' '+legend:pip&&!done&&!edit&&!demo?' Next, '+names[plan.action]+'.':''
    button(head,'Hear clue',()=>speak([steps,embers,edit?'':result,clue+hint].filter(Boolean).join('. ')))
    if(setup)return maker(panel)
    if(edit)return editor(panel)
    if(demo){
      tile(panel,'One move · Ring','dock-caption')
      button(line(panel),'My turn',()=>{demo=false;draw()},true)
      return
    }

    const row=line(panel,'bar feasts')
    evenings.forEach((s,i)=>{
      const label='Supper '+(i+1)
      const b=pick(row,label,supper===s,()=>retry(s))
      if(pip&&solved.has(key(s))){
        b.setAttribute('aria-label',label)
        b.setAttribute('aria-description','Pip solved this supper with your current rules.')
        b.textContent+=' ✓'
      }
    })
    button(row,'Make a supper',()=>{setup={...supper,orchard};draw()})
    if(pip){
      tile(panel,solved.size&&evenings.every(s=>solved.has(key(s)))?'One program fed both suppers!':
        'Can one program serve both suppers?','dock-caption')
      cards(panel,done&&turn?turn.plan:plan,done)
      const controls=line(panel)
      button(controls,'Swap rules',()=>{remember();reprogram({woodFirst:!program.woodFirst})})
      button(controls,program.first?'Edit first rule':'Add first rule',()=>{edit={...program.first};draw()})
      if(hasJobs)button(line(panel),'Guide guest',()=>move(),!done,done).insertAdjacentHTML('afterbegin',badge('guide'))
    }else{
      spots(panel)
      if(hasJobs){
        tile(panel,win?'Supper is served!':state.miss?'Try another move.':
          state.steps&&state.embers?'Which job needs you first?':'One job left!','dock-caption')
        const hand=line(panel,'bar hand')
        for(const action of ['ring','wood']){
          const available=!done&&(action==='ring'?state.steps:state.embers)
          const b=button(hand,names[action],()=>move(action),false,!available)
          b.insertAdjacentHTML('afterbegin',badge(action))
          if(available){
            const hot=button(stage,action==='ring'?'Ring the bell':'Feed the fire',()=>move(action))
            hot.classList.add('hotspot',action)
          }
        }
      }
    }
    const play=line(panel)
    switchButton(play,pip?'Play by hand':'Teach Pip',()=>{
      pip=!pip
      if(!pip&&!done)draw()
      else retry()
    },!pip&&win)
    button(play,'Show me',()=>{demo=true;draw()})
    if(hasJobs){
      const undo=line(panel)
      button(undo,'Back one',()=>{window.speechSynthesis?.cancel();remember();turns.pop();draw()},false,!turn)
      button(undo,'Retry',()=>retry(),Boolean(state.miss),!turn)
    }
  }
  return {show,back}
}
