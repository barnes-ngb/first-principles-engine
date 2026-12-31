import {crossing, crossingName} from './crossing.js'
import {names, decision} from './dockRules.js'
import {explainCard, planCourier} from './courier.js'
import {playTurn, practiceTrip} from './practiceTrip.js'
import {tripPicture} from './tripPicture.js'
import {weatherIcon} from './nightPicture.js'

// Replay the finished instructions, never the history of a mixed hand/program run.
export function rehearsal({sky,pip,courier}){
  if(!courier)return 'By hand · You choose when to bring fuel or guide.'
  let state={fuel:2,moves:0,shelf:false,guided:0}
  for(const weather of sky){
    const next=decision(state.fuel,weather,pip)
    const plan=planCourier(courier,next,state.shelf,2-state.guided)
    const turn=playTurn(state,weather,pip,plan.bring,2)
    const problem=turn.blocked||turn.pip.miss
    if(problem)return 'Turn '+(state.moves+1)+' · '+problem
    state=turn
  }
  return state.guided===2?'Both travelers get home!':
    'Turn 4 · '+(2-state.guided)+' still waiting. Can the courier guide sooner?'
}

export function crossingDock(tools,entry,{read,change,status,back}){
  const {screen,menu,add,line,tile,button,draw,speak}=tools
  let trip, pending, replace=false, name, leaving=false, fromBoat=false
  const saved=()=>read().river.crossing
  function begin(kind){
    window.speechSynthesis?.cancel()
    const copy=kind==='create'?null:saved()
    fromBoat=!!copy
    const guest=kind==='guest'
    name=copy?.name??'My foggy crossing'
    const title=copy?(kind==='play'?name:'Change a copy'):'Make a crossing'
    trip=practiceTrip(tools,{
      maker:true,guest,weather:copy?.sky,
      original:guest?{below:2,shadow:''}:copy?.pip??read().river.routine??{below:2,shadow:'watch'},
      exit:()=>{if(guest)finish();else{leaving=true;draw()}},
      backLabel:guest?'Give it back':copy?'My boat':'Back to dock',
      // A guest gets the weather alone. tools has no village or save callbacks.
      book:guest?undefined:{title,play:kind==='play',card:copy?.courier,
        keep:(sky,pip,card)=>{pending=crossing(name,sky,pip,card);draw()}},
    })
  }
  if(entry==='create')begin('create')
  function finish(){
    trip=pending=null
    replace=leaving=false
    if(fromBoat)draw()
    else back()
  }
  function cancel(){
    if(replace)replace=false
    else{pending=null;leaving=false}
    draw()
  }
  // Redrawing the centered dialog puts a new action under the same finger.
  // Require a separate, deliberate tap, even if the name wraps onto two lines.
  function guard(button){
    button.disabled=true
    setTimeout(()=>{if(button.isConnected)button.disabled=false},500)
  }
  function store(){
    const snapshot={...pending,name:name.trim()}
    if(!crossingName(snapshot.name))return
    if(saved()&&!replace){replace=true;draw();return}
    change((g,q)=>{
      q.crossing=snapshot
      return 'Crossing kept'
    },true,()=>{pending=trip=null;replace=false})
  }
  function show(){
    if(leaving){
      screen('Leave this try?')
      add('p',saved()?'Your kept boat stays safe. Changes to this copy will go away.':'This practice trip will go away.')
      const row=add('div','','bar')
      button(row,'Keep playing',cancel,true)
      guard(button(row,'Leave this try',finish))
      return
    }
    if(trip&&!pending)return trip.show()
    const item=pending??saved()
    const head=screen(replace?'Replace your boat?':pending?'Keep my crossing':'My crossing')
    head.classList.add('night-head')
    button(head,replace?'Edit name':pending?'Back to copy':'← River',pending?cancel:back)
    head.append(menu.querySelector('h2'))
    const layout=add('div','','dock-layout trip kept-boat')
    const left=line(layout,'dock-scene')
    const forecast=line(left,'forecast')
    for(const weather of item.sky){
      const card=line(forecast,'')
      card.innerHTML=weatherIcon(weather)
      tile(card,names[weather])
    }
    left.insertAdjacentHTML('beforeend',tripPicture(2,{moves:0,guided:0,shelf:false},null,!!item.courier))
    const panel=line(layout,'dock-tools')
    if(pending&&!replace){
      const label=document.createElement('label')
      label.textContent='Boat name'
      const input=document.createElement('input')
      input.value=name
      input.maxLength=24
      input.autocomplete='off'
      label.append(input)
      panel.append(label)
      input.oninput=()=>{name=input.value;saveButton.disabled=!crossingName(name.trim())}
    }else tile(panel,replace?'Replace “'+saved().name+'” with “'+name.trim()+'”?':item.name,'dock-caption')
    const {below,fog,shadow}=item.pip
    tile(panel,'Pip · Below '+below+' → Fetch · Fog '+(fog||'off')+' · Shadow '+(shadow||'off'),'pip-state')
    if(item.courier)tile(panel,explainCard(item.courier),'pip-state')
    const result=(item.courier?'Rules from turn 1 · ':'')+rehearsal(item)
    tile(panel,result,'dock-trace')
    button(head,'Hear',()=>speak(result))
    let saveButton
    if(pending){
      tile(panel,replace?'Only one boat fits. Your previous crossing will be replaced.':
        'Keep the weather and rules, even if you’re still working on them. Start at turn 1 next time.','pip-state')
      const row=line(panel)
      saveButton=button(row,replace?'Replace crossing':saved()?'Review replacement':'Keep this boat',store,true,!crossingName(name.trim()))
      if(replace){
        guard(saveButton)
        button(row,'Cancel',cancel)
      }
    }else{
      tile(panel,status(),'pip-state')
      const row=line(panel)
      button(row,'Play mine',()=>{begin('play');draw()},true)
      button(row,'Change a copy',()=>{begin('copy');draw()})
      button(row,'Pass the puzzle',()=>{begin('guest');draw()})
    }
  }
  return {show,back(){
    if(pending||leaving)cancel()
    else if(trip)trip.back()
    else back()
  }}
}
