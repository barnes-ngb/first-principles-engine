import { actions, cost, decision, names, nights } from './dockRules.js'
import { weatherIcon } from './nightPicture.js'
import { portrait, tripPicture } from './tripPicture.js'

export const crossings=[
  {name:'Early shadows',sky:nights[0],goal:3},
  {name:'Fog',sky:nights[1],goal:2},
  {name:'Late shadow',sky:nights[3],goal:2},
]
const start={fuel:2,moves:0,guided:0,shelf:false}

// One snapshot per choice. Never spend fuel or board anyone on a blocked move.
export function playTurn(state=start,sky,rule,bring,goal){
  if(bring&&state.shelf)return {blocked:'Shelf full. Only one can fits.'}
  const pip=decision(state.fuel,sky,rule)
  const fetch=pip.action==='fetch'
  if(fetch&&!bring&&!state.shelf)return {blocked:'Pip needs a can. Back one to bring fuel.',pip}
  const guide=!bring&&state.guided<goal&&!pip.miss
  return {pip,bring,guide,fuel:pip.fuel,guided:state.guided+Number(guide),
    shelf:!fetch&&(bring||state.shelf),moves:state.moves+Number(!pip.miss)}
}

function reason(pip,rule){
  const branch={shadow:'Shadow first',below:pip.before+' < '+rule.below,else:pip.before+' ≥ '+rule.below}
  return branch[pip.branch]+' → '+actions[pip.action]
}
function result(state,goal){
  if(state.pip?.miss)return state.pip.miss
  if(state.moves===4)return state.guided===goal?'Everyone home!':'Boat home · '+(goal-state.guided)+' waiting'
  return state.guided+' / '+goal+' aboard'
}
const summary=rule=>(rule.shadow?'Shadow first → '+actions[rule.shadow]+' · ':'')+'Below '+rule.below+' → Fetch'

// Only drawing and navigation capabilities cross this boundary. The dock's
// own turns, test eligibility and unsaved editor stay parked in busyDock.
export function practiceTrip({screen,menu,button,add,line,tile,draw,speak,exit,source,original}){
  let rule={...original}, route=crossings[0], mode='intro', edit
  let turns=[], blocked=null, inspect=null
  const previous=new Map()
  function reset(next=route){
    const last=turns.at(-1)
    if(mode==='play'&&(last?.pip.miss||turns.length===4)){
      previous.set(route,{rule,state:last,cans:turns.filter(t=>t.pip.action==='fetch').length})
    }
    route=next
    turns=[]
    blocked=inspect=null
    mode='play'
  }
  function move(bring){
    inspect=null
    const step=playTurn(turns.at(-1),route.sky[turns.length],rule,bring,route.goal)
    if(step.blocked)blocked=step
    else{
      blocked=null
      turns.push(step)
    }
    draw()
  }
  function pick(row,label,selected,action){
    const choice=button(row,label,action,selected)
    choice.setAttribute('aria-pressed',String(selected))
  }
  function editor(panel){
    tile(panel,'Only this practice copy changes.','dock-caption')
    const fuel=line(panel)
    tile(fuel,'Fetch below')
    for(const below of [1,2,3])pick(fuel,String(below),edit.below===below,()=>{edit.below=below;draw()})
    tile(panel,'Otherwise, Watch.','pip-state')
    const shadow=line(panel)
    tile(shadow,'Shadow first')
    for(const key of ['watch','fetch',''])pick(shadow,actions[key]||'Off',key===edit.shadow,()=>{edit.shadow=key;draw()})
    const row=line(panel)
    button(row,'Try copy',()=>{reset();rule=edit;edit=null;draw()},true)
    button(row,'Cancel',()=>{edit=null;draw()})
  }
  return function show(){
    const {sky,goal}=route
    const n=turns.length, state=turns.at(-1)??start
    const done=n===4||Boolean(state.pip?.miss)
    const display=turns[inspect]??state
    const step=display.pip
    const event=sky[n]
    const waiting=goal-state.guided
    const spare=state.moves===4&&waiting>0&&state.shelf
    const reviewing=inspect!==null
    const intro='Guide '+goal+' travelers in 4 moves. You go first. Pip watches or takes one can from the shelf.'
    const hint=state.pip?.miss==='Lamp went out'?'Fog takes two. Other skies take one. Try fetching sooner.':
      state.pip?.miss?'Pip must watch when a shadow comes. Which rule goes first?':
      spare?'One can is left on the shelf. Try guiding someone instead of bringing it.':
      done&&waiting?'Each can costs you a turn. Could Pip fetch less often?':
      done?'Everyone made it! Try the same rule on another trip.':
      names[event]+' next. '+(event==='S'?'Watch for shadows. ':'The lamp needs '+cost(event)+' fuel. ')+
      (state.shelf?'The shelf has one can.':'Bring a can if Pip will fetch.')
    const clue=edit?'Change when Pip fetches. The shadow rule goes first. Only this practice copy changes.':
      mode==='intro'?intro:mode==='demo'?'I guided one traveler. Pip watched the shadow. Now try from the start.':
      blocked?.blocked??(reviewing?'Turn '+(inspect+1)+'. '+names[step.sky]+'. Pip chose '+actions[step.action]+(step.action==='fetch'?' and used a can.':' and left the shelf alone.'):hint)
    const head=screen('Work beside Pip · Practice')
    head.classList.add('night-head')
    button(head,'Back to night',exit)
    head.append(menu.querySelector('h2'))
    button(head,'Hear clue',()=>speak(clue))
    const layout=add('div','','dock-layout trip')
    const left=line(layout,'dock-scene')
    const panel=line(layout,'dock-tools')
    const forecast=line(left,'forecast')
    for(const [i,weather] of [...sky].entries()){
      const turn=turns[i]
      const cell=turn&&!blocked&&!edit?button(forecast,'',()=>{inspect=inspect===i?null:i;draw()}):line(forecast,'')
      cell.className=turn?(turn.pip.miss?'delay':'passed'):i===n&&!done?'next':''
      if(turn&&!blocked&&!edit){
        cell.setAttribute('aria-label','Turn '+(i+1))
        cell.setAttribute('aria-pressed',String(i===inspect))
      }
      cell.insertAdjacentHTML('afterbegin',weatherIcon(weather))
      tile(cell,names[weather]+' −'+cost(weather))
      tile(cell,turn?(turn.pip.miss?'! ':'✓ ')+actions[turn.pip.action]:'Turn '+(i+1))
    }
    left.insertAdjacentHTML('beforeend',tripPicture(goal,display,step&&{...step,guide:display.guide}))
    const meter=line(left)
    tile(meter,'Fuel '+display.fuel)
    tile(meter,display.shelf?'Shelf full · 1 can':'Shelf empty')
    tile(meter,'Boat '+display.moves+' / 4')
    const trace=line(left,'dock-trace')
    trace.setAttribute('role','status')
    if(blocked){
      if(blocked.pip)tile(trace,reason(blocked.pip,rule))
      tile(trace,blocked.blocked,'warn')
    }else if(step){
      const fetch=step.action==='fetch'
      const hand=display.bring?'Bring fuel':display.guide?'Guide':step.miss?'Tried to guide':'Ride along'
      tile(trace,'Turn '+(inspect===null?n:inspect+1)+' · '+hand+' · '+reason(step,rule),'step')
      tile(trace,(fetch?'Used 1 can · ':'')+step.before+(fetch?' + '+(step.filled-step.before):'')+
        ' − '+cost(step.sky)+(step.filled<cost(step.sky)?' · Empty':' = '+step.fuel)+' · '+(step.miss||'Boat moves!'))
    }else{
      tile(trace,'Bring fuel → 1 can on the shelf')
      tile(trace,'Fetch uses 1 can · Watch leaves it')
    }
    if(edit){editor(panel);return}
    if(mode!=='play'){
      tile(panel,mode==='intro'?'Help them cross':'One move together','dock-caption')
      tile(panel,clue)
      const row=line(panel)
      if(mode==='intro'){
        button(row,'Show me',()=>{
          // A separate worked example, even if the copied rule would fetch.
          mode='demo'
          turns=[playTurn(start,sky[0],{below:3,shadow:'watch'},false,goal)]
          draw()
        },true)
        button(row,'Skip',()=>{reset();draw()})
      }else button(row,'My turn',()=>{reset();draw()},true)
      tile(panel,mode==='demo'?'Demo · Shadow first → Watch':source+' copy · '+summary(rule),'pip-state')
      return
    }
    const routes=line(panel,'bar routes')
    for(const option of crossings)pick(routes,option.name,route===option,()=>{if(option!==route){reset(option);draw()}})
    tile(panel,reviewing?'Turn '+(inspect+1)+' · '+result(display,goal):result(state,goal)+(done?'':' · '+names[event]+' next'),'dock-caption')
    tile(panel,summary(rule),'pip-state')
    if(reviewing){
      button(line(panel),'Back to trip',()=>{inspect=null;draw()},true)
    }else if(!done&&!blocked){
      const play=line(panel,'bar hand')
      for(const bring of [true,false]){
        const b=button(play,bring?'Bring fuel':waiting?'Guide someone':'Ride along',()=>move(bring))
        b.insertAdjacentHTML('afterbegin',portrait(bring))
      }
    }else if(done)tile(panel,hint)
    const row=line(panel)
    if(n||blocked)button(row,'Back one',()=>{
      inspect=null
      if(blocked)blocked=null
      else turns.pop()
      draw()
    },!reviewing&&(Boolean(blocked)||(spare&&state.bring)))
    button(row,'Retry trip',()=>{reset();draw()},!reviewing&&spare&&!state.bring)
    button(row,'Edit copy',()=>{edit={...rule};draw()},!reviewing&&done&&!spare)
    const before=previous.get(route)
    if(before){
      const compare=line(panel,'branches')
      function score(label,r,s,cans){
        tile(compare,label+' · '+r.below+' · '+(actions[r.shadow]||'Off')+' · '+cans+' can'+(cans===1?'':'s')+' used · '+result(s,goal))
      }
      score('Before',before.rule,before.state,before.cans)
      score('Now',rule,state,turns.filter(t=>t.pip.action==='fetch').length)
    }
  }
}
