import {blank,cargo,lights,market,other,shopAt,start,steer,step} from './trailBoats.js'
import {port} from './trailPort.js'

const shop=load=>load==='Fish'?'fish stall':'mailbox'
const sample=()=>({Fish:'Sun',Mail:'Sun'})

// No village or save callback. A guest gets the board and a fresh rule only.
export function boatCalls({screen,menu,button,bar,add,draw,speak,leave,find,canTeach}){
  let chart=market(), round=start(), rule=sample(), mode='hand'
  let lastPier=null, landedAt=0
  let owner=null, running=false, timer, clue='', painted=null
  function stop(){
    clearTimeout(timer)
    running=false
  }
  function reset(next=mode){
    stop()
    lastPier=null
    mode=next
    round=start()
    clue=''
    draw()
  }
  function back(){
    stop()
    if(!owner){leave();return}
    rule=owner
    owner=null
    reset('build')
  }
  function test(all){
    stop()
    clue=''
    if(all)round=start()
    running=all
    testNext()
  }
  function testNext(){
    round=step(chart,round,rule)
    running=running&&round.last.ok&&round.home.length<3
    draw()
  }
  function show(){
    clearTimeout(timer)
    const head=screen((owner?'Guest turn':'Boat Calls')+' · Practice')
    button(head,owner?'Give it back':'← Island',back)
    const panel=add('div','','trail boat-calls')
    const scene=add('div','','port')
    scene.innerHTML=port(chart,round)
    if(painted!==round)scene.classList.add('sailing')
    painted=round
    const desk=add('div','','trail-tools')
    panel.append(scene,desk)
    const row=()=>{const r=bar();desk.append(r);return r}
    function note(text,css=''){
      const p=add('p',text,css)
      desk.append(p)
      return p
    }
    let extras
    const {home,last}=round
    const load=chart.line[home.length]
    const building=mode==='build', teaching=mode==='teach'
    const trace=last?last.load+' went to '+last.light+'. ':''
    const message=building?'Tap a boat to change its cargo.':
      !load?'All three home! The market is open.':
      last&&!last.ok?trace+'Look for the '+shop(load)+'.':
      teaching?(last?trace+'Next up: '+load+'.':'Where should the courier send each boat?'):
      'Steer '+load+' to the '+shop(load)+'.'
    const queue=chart.line.map((c,i)=>i<home.length?'✓ '+c:i===home.length?'▶ '+c:c).join('   ·   ')
    note(queue,'trail-count')
    note(message,'trail-clue').setAttribute('role','status')
    for(const light of lights){
      const label=(light==='Sun'?'☀ Sun':'☾ Moon')+' · '+shopAt(chart,light)
      if(!teaching&&!building&&load){
        const dock=button(scene,label,()=>{
          // A second tap on the same pier can land on the next boat.
          const now=performance.now()
          if(light===lastPier&&now-landedAt<300)return
          round=steer(chart,round,light)
          if(round.last.ok){lastPier=light;landedAt=now}
          draw()
        })
        dock.classList.add('pier',light)
      }else{
        const sign=add('b',label,'pier '+light)
        scene.append(sign)
      }
    }
    const edit=(c,dest)=>{rule={...rule,[c]:dest};reset('teach')}
    const explain=()=>lights.map(l=>l+' has the '+shop(shopAt(chart,l))).join('. ')+'. '
    button(head,'Hear',()=>speak(explain()+message+' '+clue))
    function hand(r){
      if(load&&last){
        button(r,'Steer by hand',()=>{stop();mode='hand';clue='';draw()})
      }else button(r,'Play by hand',()=>reset('hand'))
    }
    if(building){
      const line=row()
      chart.line.forEach((c,i)=>{
        const b=button(line,(i+1)+' · '+c,()=>{
          chart.line[i]=other(c)
          draw()
        })
        b.setAttribute('aria-label','Boat '+(i+1)+' '+c)
      })
      button(row(),'Swap shops',()=>{chart.sun=other(chart.sun);draw()})
      const r=row()
      button(r,'Try by hand',()=>reset('hand'))
      if(canTeach)button(r,'Try my rule',()=>reset('teach'),true)
      button(r,'Pass the tablet',()=>{
        owner=rule
        rule=blank()
        reset('hand')
      })
    }else if(teaching){
      for(const c of cargo){
        const r=row()
        r.classList.add('branch')
        if(last?.load===c)r.classList.add('fired')
        const label=document.createElement('b')
        label.textContent=(c==='Fish'?'If Fish':'Else (Mail)')+' →'
        r.append(label)
        for(const light of lights){
          const b=button(r,light,()=>edit(c,light),false,running)
          b.setAttribute('aria-label',c+' to '+light)
          b.setAttribute('aria-pressed',rule[c]===light)
        }
      }
      const r=row()
      const incomplete=!rule.Fish||!rule.Mail
      if(running)button(r,'Pause',()=>{stop();draw()},true)
      else{
        button(r,last?'Test again':'Test',()=>test(true),true,incomplete)
        button(r,'Step',()=>test(false),false,incomplete||!load||last?.ok===false)
        button(r,'Clear rule',()=>{rule=blank();reset()},false,!rule.Mail&&!rule.Fish)
      }
      hand(r)
      if(!running&&load){
        // Start with a blank arrow, then the next route that actually needs work.
        const target=cargo.find(c=>!rule[c])??chart.line.slice(home.length).find(c=>shopAt(chart,rule[c])!==c)
        const hint=row()
        extras=hint
        button(hint,'Hint',()=>{
          clue=target?'Which light has the '+shop(target)+'? Tap it in the '+target+' row.':
            'Predict where '+load+' will go. Tap Step to check.'
          draw()
        })
        if(clue&&target)button(hint,'Show me',()=>edit(target,chart.sun===target?'Sun':'Moon'))
        if(clue)note(clue,'pip-state')
      }
    }else{
      const r=row()
      if(!load)button(r,'Play again',()=>reset(),true)
      if(home.length||owner){
        if(canTeach)button(r,'Teach my courier',()=>reset('teach'),!!load)
        else if(!owner){
          note('Guide the courier home at the river to teach a rule.')
          button(r,'Find the courier',find)
        }
      }
    }
    if(!owner&&!building&&!running&&(home.length||teaching)){
      button(extras??row(),'My turn to build',()=>reset('build'),!load)
    }
    note(owner?'Your own turn. Give it back to finish.':'Practice only · Nothing here is saved.','practice-note')
    menu.scrollTop=0
    if(running)timer=setTimeout(()=>{
      if(!running||!scene.isConnected||document.hidden){stop();return}
      testNext()
    },1450)
  }
  return {show,stop,back}
}
