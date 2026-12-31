import { actions, cost, decision, names, nights } from './dockRules.js'
import { weatherIcon } from './nightPicture.js'
import { portrait, tripPicture } from './tripPicture.js'
import { welcomeFeast } from './welcomeFeast.js'
import { courierEditor, courierIcon, courierSummary, explainCard, explainPlan, planCourier, showPlan } from './courier.js'
import { arrival } from './feastPicture.js'

export const crossings=[
  {name:'Early shadows',sky:nights[0],goal:3},
  {name:'Fog',sky:nights[1],goal:2},
  {name:'Late shadow',sky:nights[3],goal:2},
]
const start={fuel:2,moves:0,guided:0,shelf:false}

// Each position for the fog pairs with every other position for the shadow.
export const orders=Array.from({length:4},(_,fog)=>
  [0,1,2,3].filter(i=>i!==fog).map(shadow=>
    [0,1,2,3].map(i=>i===fog?'G':i===shadow?'S':'.').join('')
  )
).flat()
const key=({goal,sky})=>goal+sky
const cans=turns=>turns.filter(t=>t.pip.action==='fetch').length

// One snapshot per choice. Never spend fuel or board anyone on a blocked move.
export function playTurn(state=start,sky,rule,bring,goal){
  if(bring&&state.shelf)return {blocked:'Shelf full. Only one can fits.'}
  const pip=decision(state.fuel,sky,rule)
  const fetch=pip.action==='fetch'
  if(fetch&&!bring&&!state.shelf)return {blocked:'Pip needs a can. Try bringing fuel.',pip}
  const ride=!bring&&state.guided===goal
  const guide=!bring&&!ride&&!pip.miss
  return {pip,bring,ride,guide,fuel:pip.fuel,guided:state.guided+Number(guide),
    shelf:!fetch&&(bring||state.shelf),moves:state.moves+Number(!pip.miss)}
}

function reason(pip,rule){
  const branch={shadow:'Shadow first',fog:'Fog first',below:pip.before+' < '+rule.below,else:pip.before+' ≥ '+rule.below}
  return branch[pip.branch]+' → '+actions[pip.action]
}
function result(state,goal){
  if(state.pip?.miss)return state.pip.miss
  if(state.moves===4)return state.guided===goal?'Everyone home!':'Boat home · '+(goal-state.guided)+' waiting'
  return state.guided+' / '+goal+' aboard'
}
const summary=rule=>(rule.shadow?'Shadow first → '+actions[rule.shadow]+' · ':'')+'Below '+rule.below+' → Fetch'
const fogDemo={below:2,fog:'fetch',shadow:''}

// Only drawing and navigation capabilities cross this boundary. The dock's
// own turns, test eligibility and unsaved editor stay parked in busyDock.
export function practiceTrip(tools,{exit,backLabel,source,original,maker=false,guest=false,weather=nights[1],lesson=false,book}){
  const {screen,menu,button,add,line,tile,draw,speak}=tools
  let rule={...original}, route=maker?{sky:weather,goal:2}:crossings[0]
  let mode=guest||lesson||book?.play?'play':maker?'design':'intro', edit, child, selected=null
  let turns=[], blocked=null, inspect=null, priorSky=null
  const previous=new Map()
  const canTeach=maker&&!guest
  let card=lesson?{empty:true,bring:true}:book?.card??null, automatic=Boolean(card), draft=null
  function teachCourier(){
    draft={...card}
    draw()
  }
  function openLesson(){
    child=practiceTrip(tools,{
      maker:true,lesson:true,weather:'.S.G',original:{below:2,shadow:'watch',fog:'fetch'},
      backLabel:'Back to my trip',exit:()=>{child=null;draw()},
    })
    draw()
  }
  // The dialog survives redraws and nested examples. Attach after its
  // capture phase to check only the next click, even across a visit boundary.
  function switchButton(row,label,...args){
    const control=button(row,label,...args)
    control.addEventListener('click',tap=>{
      if(!tap.detail)return
      menu.addEventListener('click',event=>{
        if(!event.detail||event.timeStamp-tap.timeStamp>=280||
           Math.hypot(event.clientX-tap.clientX,event.clientY-tap.clientY)>10)return
        if(label==='Step'&&event.target.closest('button')?.textContent==='Step')return
        event.preventDefault()
        event.stopPropagation()
      },{capture:true,once:true})
    },true)
    return control
  }

  // A nested visit leaves its parent intact. A guest receives only the weather.
  function openCopy(passing){
    window.speechSynthesis?.cancel()
    child=practiceTrip(tools,{
      maker:true,guest:passing,exit:()=>{window.speechSynthesis?.cancel();child=null;draw()},
      backLabel:passing?'Back to my crossing':'Back to travelers',
      weather:route.goal===2?route.sky:nights[1],
      original:passing?{below:2,shadow:''}:rule,
    })
    draw()
  }
  function remember(){
    previous.set(key(route),{rule,frames:[...turns]})
  }
  function reset(next=route){
    const last=turns.at(-1)
    if(mode==='play'&&(last?.pip.miss||turns.length===4))remember()
    route=next
    turns=[]
    blocked=inspect=selected=null
    mode='play'
  }
  function design(sky,undo=false){
    if(undo)priorSky=null
    else if(sky!==route.sky)priorSky=route.sky
    reset({sky,goal:2})
    mode='design'
    draw()
  }
  function swap(i){
    if(selected===null){selected=i;draw();return}
    const cards=[...route.sky]
    cards[i]=route.sky[selected]
    cards[selected]=route.sky[i]
    design(cards.join(''))
  }
  function move(bring,plan){
    const step=playTurn(turns.at(-1),route.sky[turns.length],rule,bring,route.goal)
    if(plan&&!step.blocked)step.courier=plan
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
    return choice
  }
  function program(panel,step){
    const row=line(panel,'program')
    for(const [id,sky] of [['fog','G'],['shadow','S']]){
      const card=tile(row,names[sky]+' · '+(actions[rule[id]]||'Off'),step?.branch===id?'chosen':'')
      card.insertAdjacentHTML('afterbegin',weatherIcon(sky))
    }
    tile(row,'Below '+rule.below+' → Fetch',step?.branch==='below'?'chosen':'')
    tile(row,'Else → Watch',step?.branch==='else'?'chosen':'')
  }
  function editor(panel){
    tile(panel,maker?'Weather goes first':'Only this practice copy changes.','dock-caption')
    if(maker){
      for(const [id,sky] of [['fog','G'],['shadow','S']]){
        const row=line(panel,'bar condition')
        const text='If '+id
        tile(row,text).insertAdjacentHTML('afterbegin',weatherIcon(sky))
        for(const action of ['fetch','watch','']){
          const label=actions[action]||'Off'
          const b=pick(row,label,(edit[id]||'')===action,()=>{edit[id]=action;draw()})
          b.setAttribute('aria-label',text+' '+label)
        }
      }
    }
    const fuel=line(panel)
    tile(fuel,'Fetch below')
    for(const below of [1,2,3])pick(fuel,String(below),edit.below===below,()=>{edit.below=below;draw()})
    tile(panel,maker?'Else → Watch · Off uses the fuel rule':'Otherwise, Watch.','pip-state')
    if(!maker){
      const shadow=line(panel)
      tile(shadow,'Shadow first')
      for(const key of ['watch','fetch',''])pick(shadow,actions[key]||'Off',key===edit.shadow,()=>{edit.shadow=key;draw()})
    }
    const row=line(panel)
    button(row,'Try copy',()=>{reset();rule=edit;edit=null;draw()},true)
    button(row,'Cancel',()=>{edit=null;draw()})
  }
  const teach=()=>{edit={...rule};draw()}
  function workshop(panel){
    tile(panel,'Get both travelers home','dock-caption')
    const row=line(panel)
    button(row,'Fog trip',()=>design(nights[1]))
    button(row,'Shuffle',()=>{
      const others=orders.filter(sky=>sky!==route.sky)
      design(others[Math.floor(Math.random()*others.length)])
    })
    button(row,'Undo cards',()=>design(priorSky,true),false,!priorSky)
    program(panel)
    const play=line(panel)
    button(play,'Try crossing',()=>{reset();draw()},true)
    button(play,'Teach Pip',teach)
    switchButton(line(panel),'Teach the Courier',teachCourier).insertAdjacentHTML('afterbegin',courierIcon)
    const help=line(panel)
    button(help,'Show me',()=>{mode='example';draw()})
    button(help,'Pass the puzzle',()=>openCopy(true))
    tile(panel,book?'Keep a copy before leaving.':'Practice clears when you leave.','pip-state')
  }

  function back(){
    if(child)return child.back()
    if(draft){draft=null;draw();return}
    if(maker&&!guest&&(edit||mode==='example')){
      edit=null
      if(mode==='example')mode='design'
      draw()
    }else{window.speechSynthesis?.cancel();exit()}
  }
  return {show,back}
  function show(){
    if(child)return child.show()
    if(canTeach)window.speechSynthesis?.cancel()
    const example=mode==='example'
    const designing=mode==='design'&&!edit&&!draft
    const sky=example?'GS..':route.sky, goal=route.goal
    const frames=example?[playTurn(start,'G',fogDemo,true,2)]:turns
    const n=frames.length, state=frames.at(-1)??start
    const done=n===4||Boolean(state.pip?.miss)
    const display=frames[inspect]??state
    const step=display.pip
    const event=sky[n]
    const waiting=goal-state.guided
    const spare=state.moves===4&&waiting>0&&state.shelf
    const reviewing=inspect!==null
    const running=mode==='play'&&!reviewing&&!done&&!edit&&!draft
    const next=running&&automatic?decision(state.fuel,event,rule):null
    const plan=next?planCourier(card,next,state.shelf,waiting):null
    const invite=canTeach&&state.moves===4&&!waiting&&!card&&!reviewing&&!edit&&!draft
    const offer='You helped me get home. Can you teach me to help the next boat?'
    const intro='Guide '+goal+' travelers in 4 moves. You go first. Pip watches or takes one can from the shelf.'
    const fogAction=maker&&frames.find(turn=>turn.pip.sky==='G')?.pip.action
    const lowFuel=fogAction==='watch'?'Fog takes two fuel. What should Pip do when it gets foggy?':
      fogAction==='fetch'?'Pip fetched in fog. Could he fetch sooner?':'The lamp ran low. Try fetching sooner.'
    const hint=state.pip?.miss==='Lamp went out'?lowFuel:
      state.pip?.miss?'Pip must watch when a shadow comes. Which rule goes first?':
      spare?'One can is left on the shelf. Try guiding someone instead of bringing it.':
      done&&waiting?'Each can costs you a turn. Could Pip fetch less often?':
      done&&guest?'Hand it back or try a new rule!':
      done?'Everyone made it! Try the same rule on another trip.':
      guest&&!n?intro:
      names[event]+' next. '+(event==='S'?'Watch for shadows. ':'The lamp needs '+cost(event)+' fuel. ')+
      (state.shelf?'The shelf has one can.':'Bring a can if Pip will fetch.')
    const swapHint=selected===null?'Tap two cards to swap them.':'Tap another card to swap with '+(selected+1)+'.'
    const stopped=blocked&&(maker?blocked.blocked:blocked.blocked+' Tap Back one to try again.')
    const clue=draft?explainCard(draft)+(lesson?'':' Tap Example to try a separate trip.')+
      (done?' Use rule restarts this trip.':''):
      edit?(maker?'Choose what Pip does in fog or shadow. Off uses the fuel rule.':'Change when Pip fetches. The shadow rule goes first. Only this practice copy changes.'):
      designing?swapHint+' '+intro:
      example?'I bring one can. If there’s fog, Pip fetches it. Two in, two out. Your rule stays the same.':
      mode==='intro'?intro:mode==='demo'?'I guided one traveler. Pip watched the shadow. Now try from the start.':
      stopped?(plan?explainPlan(plan)+' ':'')+stopped:
      plan?names[event]+' next. '+explainPlan(plan)+' Tap Step.':
      reviewing&&display.courier?'Turn '+(inspect+1)+'. '+explainPlan(display.courier)+' '+(step.miss||step.fuel+' fuel left.'):
      invite?hint+' '+offer:
      (reviewing?'Turn '+(inspect+1)+'. '+names[step.sky]+'. Pip chose '+actions[step.action]+
        (step.action==='fetch'?' and used a can.':' and left the shelf alone.')+' '+(step.miss||step.fuel+' fuel left.'):hint)
    const head=screen(book?book.title:(lesson?'Courier example':guest?'Puzzle turn':maker?'Make a crossing':'Work beside Pip')+' · Practice')
    head.classList.add('night-head')
    const leave=canTeach?switchButton:button
    leave(head,backLabel,()=>{window.speechSynthesis?.cancel();exit()})
    head.append(menu.querySelector('h2'))
    button(head,'Hear clue',()=>speak(clue))
    const home=mode==='play'&&!draft&&!edit&&!reviewing&&state.moves===4&&!waiting
    const feast=button(head,home?'Welcome them':'Welcome Feast',()=>{
      child=welcomeFeast(tools,()=>{child=null;draw()},'Back to crossing')
      draw()
    },home)
    if(home)feast.insertAdjacentHTML('afterbegin',arrival)
    const layout=add('div','','dock-layout trip'+(maker?' maker':''))
    const left=line(layout,'dock-scene')
    const panel=line(layout,'dock-tools')
    const forecast=line(left,'forecast')
    for(const [i,weather] of [...sky].entries()){
      const turn=frames[i]
      if(designing){
        const card=pick(forecast,'',selected===i,()=>swap(i))
        card.setAttribute('aria-label','Card '+(i+1)+' '+names[weather])
        card.classList.add('weather-card',weather==='G'?'mist':weather==='S'?'shade':'clear')
        card.insertAdjacentHTML('afterbegin',weatherIcon(weather))
        tile(card,(i+1)+' · '+names[weather])
        tile(card,selected===i?'↔':'−'+cost(weather))
        continue
      }
      const canView=turn&&!blocked&&!edit&&!draft&&mode==='play'
      const cell=canView?button(forecast,'',()=>{inspect=inspect===i?null:i;draw()}):line(forecast,'')
      cell.className=turn?(turn.pip.miss?'delay':'passed'):i===n&&!done?'next':''
      if(canView){
        cell.setAttribute('aria-label','Turn '+(i+1))
        cell.setAttribute('aria-pressed',String(i===inspect))
      }
      cell.insertAdjacentHTML('afterbegin',weatherIcon(weather))
      tile(cell,names[weather]+' −'+cost(weather))
      tile(cell,turn?(turn.pip.miss?'! ':'✓ ')+actions[turn.pip.action]:'Turn '+(i+1))
    }
    left.insertAdjacentHTML('beforeend',tripPicture(goal,display,step&&{...step,guide:display.guide},!!display.courier||!!plan||!!draft))
    const meter=line(left)
    tile(meter,'Fuel '+display.fuel)
    tile(meter,display.shelf?'Shelf full · 1 can':'Shelf empty')
    tile(meter,'Boat '+display.moves+' / 4')
    const trace=line(left,'dock-trace')
    trace.setAttribute('role','status')
    if(designing){
      tile(trace,swapHint)
      tile(trace,previous.size?'Which part needs changing this time, your move or Pip’s?':'Fog takes 2 fuel · Watch for shadows')
    }else if(blocked){
      if(blocked.pip||next)tile(trace,reason(blocked.pip??next,rule))
      tile(trace,stopped,'warn')
    }else if(step){
      const fetch=step.action==='fetch'
      const hand=display.bring?'Bring fuel':display.ride?'Ride along':display.guide?'Guide':'Tried to guide'
      tile(trace,'Turn '+(inspect===null?n:inspect+1)+' · '+(display.courier?'Courier · ':'')+hand+' · '+reason(step,example?fogDemo:rule),'step')
      tile(trace,(fetch?'Used 1 can · ':'')+step.before+(fetch?' + '+(step.filled-step.before):'')+
        ' − '+cost(step.sky)+(step.filled<cost(step.sky)?' · Empty':' = '+step.fuel)+' · '+(step.miss||'Boat moves!'))
    }else{
      tile(trace,guest?'Guide both travelers in 4 turns. You go first!':'Bring fuel → 1 can on the shelf')
      tile(trace,'Fetch uses 1 can · Watch leaves it')
    }
    if(book&&!draft&&!edit&&!reviewing&&(designing||mode==='play')){
      const boat=line(left,'bar boat-actions')
      switchButton(boat,'Keep my crossing',()=>book.keep(route.sky,rule,card),done||!!blocked)
      boat.append(feast)
    }
    if(draft){
      courierEditor(tools,panel,draft,{
        switchButton,
        update:value=>{draft=value;draw()},cancel:()=>{draft=null;draw()},
        example:lesson?null:openLesson,done,
        use:()=>{
          if(done||mode==='design')reset()
          card=draft
          draft=blocked=null
          automatic=true
          draw()
        },
      })
      return
    }
    if(edit){editor(panel);return}
    if(designing){workshop(panel);return}
    if(example){
      tile(panel,'Example · If fog → Fetch','dock-caption')
      tile(panel,clue)
      button(line(panel),'My turn',()=>{mode='design';draw()},true)
      return
    }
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
    if(!maker){
      const routes=line(panel,'bar routes')
      for(const option of crossings)pick(routes,option.name,route===option,()=>{if(option!==route){reset(option);draw()}})
    }
    tile(panel,reviewing?'Turn '+(inspect+1)+' · '+result(display,goal):result(state,goal)+(done?'':' · '+names[event]+' next'),'dock-caption')
    if(maker)program(panel,next??(blocked?blocked.pip:step))
    else tile(panel,summary(rule),'pip-state')
    if(plan){
      tile(panel,'Next · '+explainCard(card),'pip-state')
      showPlan(tools,panel,plan,'Turn '+(n+1))
    }else if(display.courier&&(reviewing||done)){
      tile(panel,explainCard(display.courier.card),'pip-state')
      showPlan(tools,panel,display.courier,'Turn '+(reviewing?inspect+1:n))
    }
    let controls
    if(reviewing){
      button(line(panel),'Back to trip',()=>{inspect=null;draw()},true)
      if(maker)return
    }else if(plan){
      controls=line(panel)
      if(!blocked){
        switchButton(controls,'Step',()=>move(plan.bring,plan),true)
      }else tile(panel,'Change the rule or try by hand.','pip-state')
      switchButton(controls,'By hand',()=>{automatic=false;blocked=null;draw()},!!blocked)
    }else if(maker&&blocked){
      button(line(panel),'Try again',()=>{blocked=null;draw()},true)
    }else if(!done&&!blocked){
      const play=line(panel,'bar hand')
      for(const bring of [true,false]){
        const b=button(play,bring?'Bring fuel':waiting?'Guide someone':'Ride along',()=>move(bring))
        b.insertAdjacentHTML('afterbegin',portrait(bring,maker&&!waiting))
      }
    }else if(done){
      tile(panel,hint)
      if(maker&&step.miss)tile(panel,'Tap a turn to look back.','pip-state')
    }
    if(canTeach){
      if(invite)tile(panel,offer,'pip-state')
      const crew=controls??line(panel)
      if(card&&!automatic&&!done)switchButton(crew,'Hand back',()=>{automatic=true;blocked=null;draw()})
      switchButton(crew,'Teach the Courier',teachCourier,invite||(automatic&&spare)).insertAdjacentHTML('afterbegin',courierIcon)
    }
    const row=line(panel)
    if(n||(!maker&&blocked))button(row,maker?'Undo last move':'Back one',()=>{
      inspect=null
      if(maker&&done)remember()
      if(maker||!blocked)turns.pop()
      blocked=null
      draw()
    },!reviewing&&((!maker&&Boolean(blocked))||(spare&&!automatic&&state.bring)))
    button(row,'Retry trip',()=>{reset();draw()},!reviewing&&spare&&!automatic&&!state.bring)
    button(row,maker?'Teach Pip':'Edit copy',teach,!reviewing&&done&&!spare&&(!maker||waiting>0||Boolean(step?.miss)))
    if(maker&&!guest){
      const designRow=line(panel)
      button(designRow,'Edit weather',()=>design(sky))
      button(designRow,'Pass the puzzle',()=>openCopy(true),done&&!waiting&&!step.miss)
    }else if(!maker&&done&&!reviewing){
      button(line(panel),'Make a crossing',()=>openCopy(false))
    }
    const before=previous.get(key(route))
    if(before){
      const compare=line(card?layout:panel,'branches')
      function score(label,r,frames){
        const count=cans(frames)
        const used=count+' can'+(count===1?'':'s')+' used'
        const outcome=result(frames.at(-1)??start,goal)
        if(!maker){
          tile(compare,label+' · '+r.below+' · '+(actions[r.shadow]||'Off')+' · '+used+' · '+outcome)
          return
        }
        const box=tile(compare,label+' · Below '+r.below)
        tile(box,'Fog '+(actions[r.fog]||'Off')+' · Shadow '+(actions[r.shadow]||'Off'),'responses')
        if(card){
          const role=tile(box,courierSummary(frames),'crew-rule')
          if(frames.some(t=>t.courier))role.insertAdjacentHTML('afterbegin',courierIcon)
        }
        const moves=tile(box,used,'moves')
        moves.setAttribute('role','img')
        const labels=frames.map(t=>{
          const move=t.bring?'Bring fuel':t.ride?'Ride along':'Guide someone'
          if(!card)return move
          return t.courier?'Courier. '+explainCard(t.courier.card)+' Chose '+move:'By hand. '+move
        })
        moves.setAttribute('aria-label',(labels.join(', ')||'No moves')+'. '+used)
        moves.insertAdjacentHTML('afterbegin',frames.map(t=>portrait(t.bring,t.ride)).join(''))
        tile(box,outcome,'outcome')
      }
      score('Before',before.rule,before.frames)
      score('Now',rule,turns)
    }
  }
}
