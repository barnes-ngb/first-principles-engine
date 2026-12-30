import {notebook} from './trailNotebook.js'
import {capacity,crewTurn,sites,title,testDelivery} from './trailCrew.js'
import {land} from './trailBank.js'
import {rescued} from './outing.js'

export function team({save,draw,speak,back}){
  let draft=null, test=null
  const book=notebook({save,draw,reset,edit})
  let browsing=false
  function reset(){draft=null;test=null;browsing=false;book.clear()}
  function edit(plan){reset();draft={...plan};test=null;draw()}
  function lesson({t,note,row,button}){
    if(browsing||book.naming)return book.show({t,note,row,button},draft)
    const stops=sites(t)
    const cycle=row()
    button(cycle,'📍 '+title(draft.to)+' ›',()=>{
      edit({...draft,to:stops[(stops.indexOf(draft.to)+1)%stops.length]})
    },false,stops.length===1&&draft.to!==null)
    function pick(label,key){
      const options=row()
      const who=document.createElement('b')
      who.textContent=label
      options.append(who)
      for(const n of [1,2,3]){
        const choice=button(options,String(n),()=>edit({...draft,[key]:n}))
        choice.style.minWidth='48px'
        choice.setAttribute('aria-label',label+' '+n)
        choice.setAttribute('aria-pressed',draft[key]===n)
      }
    }
    pick('Pip stops at','keep')
    pick('Send when','load')
    const feedback=test?(test.success?test.steps+' · Delivered!':test.steps+' · Stuck! Pip stopped too soon.'):draft.to===null?'This shed is gone. Choose a new stop.':'Try from an empty pack. No real logs used.'
    note(feedback)
    const r=row()
    button(r,'Test',()=>{test=testDelivery(draft);draw()},!test,draft.to===null)
    if(test?.success){
      if((t.book?.length??0)<capacity)button(r,'Keep card',()=>book.name(t,draft))
      else note('Notebook full. Remove a card to make room.')
    }
    const stocked=draft.to>=60&&t.crew.lights.includes(draft.to)
    if(stocked)note('This post already has a log. Choose another stop to deliver.')
    button(r,'Apply',()=>save(t=>{
      t.crew.plan={...draft}
      t.crew.paused=false
      return 'Helpers ready! Walk or tap Step.'
    },reset),!stocked,!test?.success||stocked)
    button(r,'Cancel',()=>{reset();draw()})
    button(r,'Hear',()=>speak('Pip gathers one log per step, up to '+draft.keep+'. As soon as there are '+draft.load+', the courier carries them to '+title(draft.to)+' and stops.'))
  }
  function jobs({t,pos,row,button,note,river,island}){
    const c=t.crew
    if(!c){
      if(pos===land.landing){
        button(row(),'Light east camp · 1',()=>save(t=>{
          t.bank.wood--
          t.crew={lights:[],plan:null,paused:false}
          return 'First delivery! Now teach your helpers.'
        }),true,!t.bank.wood)
      }else note('Take one log to ⚑ across the river.')
      return
    }
    if(!rescued(river)){
      note('Guide the courier home at the river to meet your crew.')
      button(row(),'Find the courier',back)
      return
    }
    const r=row()
    if(c.plan){
      const {to,load,keep}=c.plan
      note((c.paused?'Paused':'Pip stops at '+keep)+' · 📦 '+load+' → '+title(to))
      if(to>=60&&c.lights.includes(to))note('Already stocked. This job will still use logs. Stop job to keep them.')
      button(r,'Step',()=>save(crewTurn),true,c.paused)
      button(r,c.paused?'Resume':'Pause crew',()=>save(t=>{
        t.crew.paused=!t.crew.paused
        return t.crew.paused?'Helpers paused':'Helpers ready'
      }))
      button(r,'Stop job',()=>save(t=>{
        t.crew.plan=null
        t.crew.paused=false
        return 'Stopped. Your logs are still here.'
      }))
    }else{
      if(t.book)button(r,'📖 Notebook',()=>{browsing=true;book.browse(0)})
      button(r,'Teach a delivery',()=>edit({to:land.pier,keep:2,load:2}),!island||t.isle.lit!==3)
    }
  }
  return {lesson,jobs,reset,get editing(){return !!draft||browsing}}
}
