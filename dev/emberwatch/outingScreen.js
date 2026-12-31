import { buildClue, repairExample, onShore, stockStatus, suppliesHint } from './pipMove.js'
import { openTrail } from './trailScreen.js'
import { morning } from './rules.js'
import { assign, crossings, defaults, distance, finished, finishStock, guide, lights, navigate,
  lampHint, lamps, riddles, switches, pipReady, project, rescued, rings, river, runPip, shouldRing, signal, takeLog, tried, watch } from './outing.js'
import { scene } from './riverScene.js'
import { busyDock } from './busyDock.js'

export function openRiver({menu,read,write,leave,close,visit,speak,blocked,busyNight,trails,explore:walkIn,atIsland,keepCrossing,openKept}) {
  let site='wood', notice='', teacher=null, timer, busy=false, stopped=false
  let saved='On this tablet', night=null
  function pausePip(){
    clearTimeout(timer)
    timer=undefined
  }
  const hidden=()=>{pausePip();night?.suspend?.();if(!document.hidden&&!busy&&!stopped)draw()}
  document.addEventListener('visibilitychange',hidden)
  function stop() {
    night?.stop?.()
    stopped=true
    pausePip()
    document.removeEventListener('visibilitychange',hidden)
    menu.classList.remove('outing')
  }
  function home() {
    stop()
    close()
  }
  function screen(title) {
    if(busy||teacher||night)pausePip()
    menu.classList.add('outing')
    menu.innerHTML='<div class="bar"></div><h2 id="heading"></h2>'
    menu.querySelector('h2').textContent=title
    return menu.firstChild
  }
  function add(tag,text,css='') {
    const el=document.createElement(tag)
    el.className=css
    el.textContent=text
    menu.append(el)
    return el
  }
  const bar=()=>add('div','','bar')
  function button(row,label,action,gold=false,disabled=false) {
    const el=document.createElement('button')
    el.textContent=label
    el.disabled=disabled
    el.className=gold?'gold':''
    el.onclick=()=>{if(!blocked()&&!stopped&&el.isConnected)action()}
    row.append(el)
    return el
  }
  async function sync(){
    busy=true
    screen('Saving the river…')
    try {
      if(await visit.milestone()){
        if(stopped||blocked())return
        busy=false
        saved='Saved to account'
        draw()
        return
      }
    } catch(error) {
      if(stopped||blocked())return
      if(error.message==='stale'){
        screen('Another device saved a village')
        add('p','Return to Studio to check the latest copy.')
        button(bar(),'Back to Studio',()=>{stop();leave()},true)
        return
      }
    }
    if(stopped||blocked())return
    screen('Saved on this tablet · Sync pending')
    const row=bar()
    button(row,'Retry',sync,true)
    button(row,'Back to Studio',()=>{stop();leave()})
  }
  function change(action,milestone=false,onSaved) {
    const next=structuredClone(read())
    next.river??=river()
    const message=action(next,next.river)
    if(!write(next)){
      if(blocked()){stop();return}
      busy=true
      const row=screen('Change not saved')
      button(row,'Retry',()=>{busy=false;change(action,milestone,onSaved)},true)
      button(row,'Cancel',()=>{busy=false;draw()})
      return
    }
    onSaved?.()
    notice=message
    saved='On this tablet'
    if(typeof milestone==='function'?milestone(next,next.river):milestone)sync()
    else draw()
  }
  function teach(){
    const rule=read().river.plans[site]??defaults[site]
    teacher={rule:{...rule},tested:null}
    draw()
  }
  function lesson() {
    const {rule,tested}=teacher
    const head=screen('Teach Pip · Practice copy')
    button(head,'← River',()=>{teacher=null;draw()})
    button(head,'Example',()=>{teacher={rule:{...defaults[site]},tested:null};draw()})
    if(site==='wood')head.classList.add('pack-tools')
    const g=read()
    const total=g.wood+onShore(g)
    const when=g.phase==='dawn'?'Choose New day.':'Start night, then New day.'
    const forecast=total<rule.target?'Short on logs. '+when:
      rule.repeat&&total<rule.target+2?'Need more after spending two? '+when:''
    const stock='Your village · '+g.wood+' in pack · '+onShore(g)+' on shore'+(forecast?' · '+forecast:'')
    let comparison=''
    const clue={
      wood:'Fill to '+rule.target+'. Spend two on the bridge. What will Pip do next?',
      guide:'A broken bridge! Which flash leads the courier around it?',
      watch:'Check a friend and a shadow. When should Pip ring the bell?',
    }[site]
    button(head,'Hear clue',()=>speak(site==='wood'?clue+' '+comparison+' '+stock:clue))
    add('p',clue)
    function edit(key,value) {
      teacher.undo={...rule}
      rule[key]=value
      teacher.tested=null
      draw()
    }
    const row=bar()
    const copy={...morning(),river:river()}, q=copy.river
    assign(q,site,rule)
    let trace=[]
    if(site==='wood'){
      button(row,'🪵 Fill to '+rule.target,()=>edit('target',rule.target===5?2:rule.target+1))
      button(row,'Do once',()=>edit('repeat',false),!rule.repeat)
      button(row,'Keep stocked',()=>edit('repeat',true),rule.repeat)
      if(tested){
        const once=repairExample({...rule,repeat:false})
        const repeat=repairExample({...rule,repeat:true})
        const result=rule.repeat?repeat:once
        Object.assign(copy,result.copy)
        trace=[rule.target+' logs','Repair −2',result.left+' left',rule.repeat?'Pip gathers '+result.added:'Pip rests',copy.wood+(copy.wood===1?' log':' logs')]
        if(rule.repeat&&copy.wood<rule.target)trace.push('Shore empty')
        comparison='Do once → '+once.copy.wood+' left · Keep stocked → '+repeat.copy.wood+' in pack'
      }else while(pipReady(copy))runPip(copy)
    }else if(site==='guide'){
      for(const first of ['bridge','tower'])button(row,lights[first]+' first',()=>edit('first',first),rule.first===first)
      if(tested){
        trace=[lights[rule.first],runPip(copy)]
        if(pipReady(copy))trace.push('Flash home',runPip(copy))
      }
    }else{
      for(const [when,label] of Object.entries(rings))button(row,'🔔 '+label,()=>edit('when',when),rule.when===when)
      if(tested){
        for(const visitor of [0,1]){
          q.revealed=true
          q.visitor=visitor
          const ring=shouldRing(rule,visitor)
          trace.push((visitor?'Shadow':'Friend')+(ring?' → Ring':' → Welcome'),watch(q,ring))
        }
      }
    }
    if(teacher.undo)button(row,'Undo',()=>{teacher={rule:teacher.undo,tested:null};draw()})
    menu.insertAdjacentHTML('beforeend',scene(copy,site,true))
    if(tested){
      const cards=bar()
      cards.setAttribute('role','status')
      trace.forEach((text,i)=>{
        const card=document.createElement('span')
        card.className='step'
        card.style.animationDelay=(i*.48)+'s'
        card.textContent=text
        cards.append(card)
      })
    }
    if(site==='wood'){
      if(comparison)add('p',comparison,'pip-state')
      add('p',stock)
    }
    const actions=bar()
    button(actions,site==='wood'?'Test repair':site==='watch'?'Test visitors':'Test flashes',()=>{teacher.tested={...rule};draw()},!tested)
    button(actions,'Apply to village',()=>{
      teacher=null
      change((g,q)=>{
        assign(q,site,tested)
        finished(g)
        g.ruleRevision++
        return q.done?'Plan saved · Job already done':'Pip learned your rule!'
      },true)
    },true,!tested)
  }
  function supplies(row,g,q){
    button(row,'🪵 Gather a log',()=>change((g,q)=>{
      if(!takeLog(g))return 'The shore is empty. Come back after New day.'
      q.tried|=1
      finishStock(g)
      return '+1 log · Try Teach Pip'
    },(g,q)=>q.active==='wood'&&!q.paused&&(g.wood===q.plans.wood.target||g.taken===31)),g.wood<2&&onShore(g)>0,!onShore(g))
    for(const [key,label] of [['bridge','Footbridge'],['post','Watch post']]){
      button(row,label+(q[key]?' ✓':' · 2 logs'),()=>change(g=>{
        project(g,key)
        return label+' built · '+g.wood+' left'
      },true),g.wood>=2&&!q[key],q[key]||g.wood<2)
    }
  }
  function rescue(row,q){
    if(q.steps<3)for(const [place,label] of Object.entries(lights)){
      button(row,'Flash '+label,()=>change((g,q)=>{
        q.tried|=2
        return guide(q,place)
      },q.steps===2&&place==='home'&&q.beacon))
    }
    if(!q.beacon)button(row,'🔥 Light beacon',()=>change((g,q)=>{
      q.beacon=true
      return rescued(q)?'The courier unfolds a map!':'Beacon ready · Guide the courier'
    },q.steps===3),q.steps===3)
    if(rescued(q))button(row,'🗺 Open the map',()=>go('map'),true)
  }
  function guard(row,q){
    if(q.broken)button(row,'Fix lantern · Free',()=>change((g,q)=>{
      q.broken=false
      return 'Lantern fixed! Ring for the shadow.'
    }),true)
    else if(q.visitor===2)button(row,'Another watch',()=>change((g,q)=>{
      q.visitor=0
      return 'A visitor approaches'
    }))
    else if(!q.revealed)button(row,'🔦 Check visitor',()=>change((g,q)=>{
      q.revealed=true
      q.tried|=4
      return q.visitor?'Purple claws!':'A satchel!'
    }),true)
    else for(const ring of [false,true])button(row,ring?'🔔 Ring':'👋 Welcome',()=>change((g,q)=>{
      q.tried|=4
      return watch(q,ring)
    },q.visitor===1))
  }
  function go(key){
    site=key
    notice=''
    draw()
  }
  function lanterns(row,q){
    const n=lamps(q)
    if(n===15){
      button(row,'🔥 Light the dock',()=>change((g,q)=>{
        q.dock=true
        delete q.replay
        delete q.lamps
        return 'A new light! Look downstream from the cottage.'
      },true),true)
      return
    }
    for(const [i,bits] of switches.entries()){
      const lit=Boolean(n&(1<<i))
      const el=button(row,'',()=>change((g,q)=>{
        q.lamps=n^bits
        return q.lamps===15?'All four lanterns glow!':'Each switch also flips the lamps next door.'
      }),lit)
      el.setAttribute('aria-label','Switch '+(i+1)+(lit?' on':' off'))
      el.classList.add('switch')
      el.innerHTML='<strong>'+(lit?'☀':'○')+'</strong>'+(i?'← ':'')+(i+1)+(i<3?' →':'')
    }
    button(row,'Hint',()=>{
      notice='Try switch '+lampHint(n)
      speak(notice)
      draw()
    })
  }
  function explore(q){
    const chart=menu.querySelector('.chart')
    const key=crossings[q.route][q.mile]
    const clue=riddles[key][q.mile%riddles[key].length]
    const locations={tower:[12,30],bridge:[50,43],home:[87,26]}
    const letter=button(chart,'✉',()=>{notice=clue;speak(clue);draw()})
    letter.setAttribute('aria-label','Read letter')
    letter.style.left=[32,50,61,74,89][q.mile]+'%'
    letter.style.top=[21,80,19,41,70][q.mile]+'%'
    for(const [place,[x,y]] of Object.entries(locations)){
      const sign=button(chart,lights[place].split(' ')[0],()=>change((g,q)=>{
        const text=navigate(q,place)
        if(q.mile===distance(q)){
          q.steps=0
          q.visitor=0
          q.revealed=false
          q.broken=false
          return 'One last crossing! Guide the traveler and guard the dock.'
        }
        return text
      },q.mile===distance(q)-1&&place===key))
      sign.style.left=x+'%'
      sign.style.top=y+'%'
      sign.setAttribute('aria-label',lights[place])
    }
    add('div','✉ '+(q.mile+1)+' / '+distance(q)+' · '+clue,'pip-state')
  }
  function landing(row,q){
    if(!rescued(q)){
      button(row,'Find the courier',()=>go('guide'),true)
      return
    }
    if(!q.route||q.dock&&!q.replay){
      for(const route of ['short','fog']){
        const short=route==='short'
        button(row,short?'🌉 Short path · Bridge':'🌫 Fog path · Free',()=>change((g,q)=>{
          if(q.dock)q.replay=true
          q.route=route
          q.mile=0
          return 'Follow the letter trail. A traveler waits on the far bank.'
        },true),false,short&&!q.bridge)
      }
      if(!q.bridge)button(row,'Repair crossing',()=>go('wood'))
      if(!q.route || q.mile===distance(q))return
    }
    const path=crossings[q.route]
    if(q.mile===path.length){
      if(q.steps<3)button(row,'Guide the traveler',()=>go('guide'),true)
      if(q.visitor<2)button(row,'Check the landing',()=>go('watch'),true)
      if(q.steps===3&&q.visitor===2)lanterns(row,q)
      return
    }
    explore(q)
  }
  function walk(startAtIsland=false){
    night=openTrail({atIsland:startAtIsland,screen,menu,button,bar,add,read,change,home,draw,speak,status:()=>saved,back:toRiver})
    draw()
  }
  function draw(){
    if(stopped||blocked())return
    if(night){night.show();return}
    if(teacher){lesson();return}
    const g=read(), q=g.river??river()
    const working=g.river&&pipReady(g)
    const ready=working
    const next=rescued(q)?'map':'guide'
    const head=screen(q.dock?'The lighted dock':q.route?'Second landing':rescued(q)?'The courier’s map':'The Lost Courier')
    if(site==='wood')head.classList.add('pack-tools')
    const low=site==='wood'&&Boolean(suppliesHint(g))
    button(head,'← Village',home,low)
    if(trails)button(head,'Explore woods',walk)
    if(busyNight&&q.dock){
      const openDock=entry=>{
        night=busyDock({screen,menu,button,bar,add,read,change,home,draw,speak,status:()=>saved,back:toRiver},entry)
        draw()
      }
      button(head,'⛵ Pip’s Busy Night',()=>openDock('night'),!low)
      button(head,'Make a crossing',()=>keepCrossing?openBook(false):openDock('maker'),!low)
      if(keepCrossing&&q.crossing)button(head,'⛵ My crossing',()=>openBook(true))
      button(head,'Welcome Feast',()=>openDock('feast'),!low)
    }
    const clues={
      wood:buildClue(g,q,trails),
      guide:q.steps===3?q.beacon?'Home safe! Open the map.':'Light the beacon!':'Flash '+lights[signal(q)]+' · '+(q.beacon?'Beacon ready':'Light the beacon before your friend arrives.'),
      watch:q.broken?'Fix the lantern for free.':q.visitor===2?'Watch complete. Follow the map.':!q.revealed?'Shine a light on the visitor.':q.visitor?'A shadow! Ring the warning.':'A friend! Welcome the traveler.',
      map:!rescued(q)?'The courier has a map. Guide the courier home.':!q.route?'Pick a path to the second landing.':q.mile<distance(q)?'Find the next sign · '+lights[crossings[q.route][q.mile]]:q.steps<3||q.visitor<2?'Guide the traveler and protect the landing. Try a saved plan!':q.dock?'Dock lit! Take another path or return to the village.':'Light the dock to show the way home.',
    }[site]
    const clue=site==='guide'&&q.steps<3?
      ['Which flash gets a friend across?', 'Find the watchman’s roof.', 'Which flash leads home?'][q.steps]:
      site==='watch'&&q.revealed&&!q.broken?'Who’s in the light?':
      site==='map'&&q.route&&q.mile<distance(q)?'Match the letter to a sign. Tap the envelope to listen.':
      site==='map'&&q.route&&(!q.dock||q.replay)&&q.steps===3&&q.visitor===2?
        'Light all four lamps. Each tap flips its neighbors too.':clues
    button(head,'Hear clue',()=>{
      notice=site==='wood'?'':clues
      speak(site==='wood'&&q.active==='wood'?clue+' '+stockStatus(g):clues)
      draw()
    })
    const count=document.createElement('b')
    count.textContent='🪵 '+g.wood+(g.wood===1?' log':' logs')+' · '+saved
    head.append(count)
    add('div','','chart').innerHTML=scene({...g,river:q},site,working)
    const nav=bar()
    for(const [key,label] of Object.entries({wood:'🪵 Build',guide:'✦ Guide',watch:'🔔 Watch',map:'🗺 Map'})){
      button(nav,label+(key===next&&key!==site?' →':''),()=>go(key),key===site)
    }
    add('p',clue)
    const row=bar()
    if(site==='wood')supplies(row,g,q)
    if(site==='guide')rescue(row,q)
    if(site==='watch')guard(row,q)
    if(site==='map')landing(row,q)
    if(notice)add('div',notice,'result').setAttribute('role','status')
    const rules=bar()
    if(site!=='map'){
      button(rules,'Teach Pip',teach,false,!tried(q,site))
      if(q.plans[site]&&(site!==q.active||q.done)){
        button(rules,'Use saved plan',()=>change((g,q)=>{
          assign(q,site,q.plans[site])
          finished(g)
          return 'Pip · '+site
        },true))
      }
    }
    if(q.active){
      const plan=q.plans[q.active]
      const job=q.active==='wood'?'Fill to '+plan.target+' · '+(plan.repeat?'Keep stocked':'Do once'):
        q.active==='guide'?'Flash '+lights[plan.first]+' first':'Ring · '+rings[plan.when]
      const state=q.active==='wood'?stockStatus(g):q.done?'Done':q.paused?'Paused':ready?'Working':'Waiting'
      if(!q.done)button(rules,q.paused?'Resume Pip':'Take over',()=>change((g,q)=>{
        q.paused=!q.paused
        finished(g)
        return q.paused?'Pip paused':'Pip is ready'
      },true))
      add('div','Pip · '+job+' · '+state,'pip-state')
    }
    // A job owns one timer across walks, clues and manual actions.
    // Switching plans and taking over both pass through the sync pause.
    if(!ready||document.hidden)pausePip()
    else if(timer===undefined){
      timer=setTimeout(()=>{
        timer=undefined
        if(!document.hidden&&!blocked()&&!stopped&&!teacher&&!night&&!busy&&pipReady(read()))
          change(runPip,(g,q)=>q.done||q.paused||!pipReady(g))
      },2600)
    }
  }
  function openBook(kept){
    night=busyDock({screen,menu,button,bar,add,draw,speak,back:toRiver,read,change,status:()=>saved},kept?'kept':'create')
    draw()
  }
  if(keepCrossing&&openKept&&read().river?.crossing)openBook(true)
  else if(trails&&walkIn)walk(atIsland)
  else draw()
  function toRiver(){
    night?.stop?.()
    teacher=night=null
    notice=''
    draw()
  }
  return {stop,back(){if(busy)return;if(night)night.back();else if(teacher)toRiver();else home()}}
}
