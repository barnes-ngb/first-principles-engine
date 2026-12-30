import {land,parts,costs,planBuild} from './trailBank.js'
import {relocate} from './trailCrew.js'
import {cell} from './trail.js'

export function workshop({draw,save}){
  let draft=null, warning=''
  function reset(){
    draft=null
    warning=''
  }
  function choose(value){
    draft=value
    warning=''
    draw()
  }
  function pick(n,b,here){
    warning=''
    if(!draft.piece){
      if(draft.move && parts[b.lots[n]])choose({piece:b.lots[n],from:n,to:null})
      else{
        warning=draft.move?'Tap a piece you built.':'Pick a piece below.'
        draw()
      }
      return
    }
    draft.remove=false
    draft.to=n
    const result=planBuild(b,here,draft)
    if(result.error){
      warning=result.error
      draft.to=null
    }
    draw()
  }
  function paint({b,pos,button,row,note}){
    if(!draft.piece&&!draft.move){
      note(warning||'Choose a piece. The number is its driftwood cost.')
      const r=row()
      for(const [piece,name] of Object.entries(parts)){
        button(r,name+(costs[piece]?' · '+costs[piece]:' · Free'),()=>choose({piece,from:null,to:null}),false,b.wood<costs[piece])
      }
      button(r,'Move',()=>choose({move:true}),false,!/[SWPF]/.test(b.lots))
    }else{
      const {piece,from,to}=draft
      note(warning||(draft.move?'Tap what you want to move.':cell(to)?
        'Place '+parts[piece]+' here?':(from===null?'Place ':'Move ')+parts[piece]+'. Tap an empty spot.'))
      const r=row()
      const result=cell(to)?planBuild(b,pos,draft):null
      if(result?.next)button(r,'Place here',()=>save(t=>{
        relocate(t,from,to)
        t.bank=result.next
        return parts[piece]+(from===null?' built!':' moved!')
      },reset),true)
      if(cell(from)){
        button(r,'Remove…',()=>choose({...draft,to:null,remove:true}),false,draft.remove)
        if(draft.remove)button(r,'Remove '+parts[piece]+' · no refund',()=>save(t=>{
          const bits=t.bank.lots.split('')
          const stopped=t.crew?.plan?.to===from
          relocate(t,from,null)
          bits[from]='.'
          t.bank.lots=bits.join('')
          return parts[piece]+' removed'+(stopped?' · Job stopped. Your logs are safe.':'')
        },reset))
      }
    }
    button(row(),'Cancel build',()=>choose(null))
  }
  function actions({b,button,row,pos,note,bridge,info}){
    if(draft){paint({b,button,row,pos,note});return}
    const clue=pos===land.raft?'The stream brings more driftwood.':
      pos===land.pier?(bridge?'Bridge ready! Cross to the yellow flag.':'Repair for two logs or use the stones upstream.'):
      pos===land.landing&&!b.wood?'Find driftwood in the pile west of the river.':
      pos===land.landing?'You made it! Try building a riverside shed.':
      b.wood<2?'Tap the logs beside the water.':bridge?'Try a shed or mark a garden path.':'Follow the path to the hammer.'
    note(info||clue,'trail-clue').setAttribute('role','status')
    const r=row()
    if(pos===land.raft)button(r,'Gather driftwood',()=>save(t=>{
      t.bank.wood++
      return t.bank.wood===5?'Pack full!':'One more log for your projects.'
    }),true,b.wood>=5)
    if(pos===land.pier&&!bridge)button(r,'Repair bridge · 2',()=>save((t,g)=>{
      t.bank.wood-=2
      g.river.bridge=true
      return 'Bridge repaired! Cross to the flag.'
    }),true,b.wood<2)
    button(r,'Build here',()=>choose({}),b.wood>=2 && pos!==land.raft)
  }
  return {actions,reset,get draft(){return draft},pick}
}
