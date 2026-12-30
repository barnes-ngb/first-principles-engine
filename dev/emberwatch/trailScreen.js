import {boatCalls} from './trailBoatScreen.js'
import {rescued} from './outing.js'
import {woods,starCount,explore,startTrail,cols,rows,path} from './trail.js'
import {bank,bankLabel,barriers,land} from './trailBank.js'
import {meadow} from './trailMeadow.js'
import {team} from './trailTeam.js'
import {harbor,quay,water,shore,shoreLabel,shoreTarget} from './trailIsland.js'
import {crewTurn} from './trailCrew.js'
import {workshop} from './trailWorkshop.js'
import {forest,hero,x,y} from './trailArt.js'

// Practice and walks are transient. Village milestones use the river save barrier.
export function openTrail({screen,menu,button,bar,add,read,change,home,draw,speak,status,back,atIsland=false}){
  let island=Boolean(atIsland&&read().trail?.isle)
  let pos=island?quay:woods.home, info='', timer, busy=false, map=false
  let riverside=island, boats=null
  const crew=team({save,draw,speak,back})
  const shop=workshop({save,draw})
  const state=()=>read().trail??startTrail()
  function stop(){
    clearTimeout(timer)
    busy=false
  }
  function go(n,bankSide=false,sea=false){
    island=sea
    crew.reset()
    riverside=bankSide
    shop.reset()
    stop()
    pos=n
    map=false
    info=''
    draw()
  }
  function save(move,after){
    stop()
    let message
    change(g=>{
      g.trail??=startTrail()
      message=move(g.trail,g)
      return message
    },true,()=>{info=message;after?.()})
  }
  function enter(walked){
    if(riverside){
      if(walked&&state().crew?.plan&&!state().crew.paused)save(crewTurn)
      else draw()
      return
    }
    const message=explore({...state()},pos)
    if(message)save(t=>explore(t,pos))
    else {if(pos===woods.home)info='Home again!';draw()}
  }
  function move(target,board){
    if(busy||!board.isConnected)return
    if(shop.draft){shop.pick(target,state().bank,pos);return}
    const route=path(pos,target,island?water:riverside?barriers(state().bank,read().river.bridge):new Set(woods.rocks))
    if(!route){
      info=island?'Stay on the island. Tap a gem or a red tower.':riverside?'Try the stepping stones up north.':'Try the grass beside the trees.'
      draw()
      return
    }
    const walked=route.length>0
    info=''
    busy=true
    // The old location's actions cannot travel with the walker.
    board.nextElementSibling.inert=true
    const step=()=>{
      if(!board.isConnected||document.hidden){stop();return}
      if(!route.length){stop();enter(walked);return}
      pos=route.shift()
      board.querySelector('.walker').style.transform='translate('+x(pos)+'px,'+y(pos)+'px)'
      timer=setTimeout(step,matchMedia('(prefers-reduced-motion: reduce)').matches?0:110)
    }
    step()
  }
  function travel(t,row){
    button(row,'Woods',()=>go(woods.home))
    if(t.lookout)button(row,'Lookout',()=>go(woods.lookout))
    if(t.bank)button(row,'Riverbend',()=>go(land.entrance,true))
    if(t.isle)button(row,'Twinlight',()=>go(quay,true,true))
    button(row,'Walk instead',()=>{map=false;draw()})
  }
  function show(){
    stop()
    if(boats){boats.show();return}
    const t=state()
    const head=screen(island?'Twinlight Island':riverside?'Riverbend':'Whispering Woods')
    button(head,'← Village',home)
    button(head,'River',back)
    button(head,'Fast travel',()=>{crew.reset();shop.reset();map=true;draw()},false,!t.lookout)
    const panel=add('div','','trail')
    const board=document.createElement('div')
    board.className='ground'
    board.innerHTML='<svg aria-hidden="true" viewBox="0 0 400 240" shape-rendering="crispEdges">'+(island?harbor(t):riverside?meadow(t.bank,read().river.bridge,shop.draft,t.crew):forest(t))+hero(pos)+'</svg>'
    panel.append(board)
    const desk=add('div','','trail-tools')
    panel.append(desk)
    const note=(text,css='')=>{
      const el=add('p',text,css)
      desk.append(el)
      return el
    }
    const row=()=>{const r=bar();desk.append(r);return r}
    if(riverside){
      note((island?'🪵 '+t.bank.wood+'  ·  '+(t.isle.glass&1?'☀':'○')+' '+(t.isle.glass&2?'☾':'○'):'Driftwood '+t.bank.wood+' / 5')+' · '+status(),'trail-count')
      if(map)travel(t,row())
      else if(crew.editing)crew.lesson({t,note,row,button})
      else{
        if(island&&t.isle.lit===3)button(row(),'Boat Calls',()=>{
          boats=boatCalls({screen,menu,button,bar,add,draw,speak,find:back,
            canTeach:rescued(read().river),leave:()=>{boats=null;draw()}})
          draw()
        },true)
        if(island)shore({t,pos,note,row,button,save,info,leave:()=>go(land.landing,true),speak})
        else shop.actions({b:t.bank,button,row,note,pos,bridge:read().river.bridge,info})
        if(!shop.draft)crew.jobs({t,pos,row,button,note,river:read().river,island})
        if(!island&&!shop.draft&&t.crew){
          if(pos===land.landing)button(row(),'Sail to Twinlight',()=>{
            if(t.isle)go(quay,true,true)
            else save(t=>{
              t.isle={glass:0,lit:0}
              return 'Island discovered! Follow the two gems.'
            },()=>{pos=quay;island=true})
          },true)
          else if(!t.isle)note('A boat waits at the east flag ⚑.')
        }
        if(!island&&!shop.draft&&pos===land.entrance)button(row(),'Walk to woods',()=>go(woods.lookout))
      }
    }else{
    const clue=t.beacon?'From the lookout, follow the river.':t.stars===7?'Walk to the red lookout in the east.':'Tap a golden spark to walk there.'
    note('✦ '+starCount(t)+' / 3   ·   '+status(),'trail-count')
    note(info||clue,'trail-clue').setAttribute('role','status')
    const actions=row()
    if(map)travel(t,actions)
    else{
      if(pos===woods.lookout&&!t.lookout)button(actions,'Discover lookout',enter,true)
      if(pos===woods.lookout&&t.lookout&&t.stars===7&&!t.beacon)button(actions,'Light lookout',()=>save(t=>{
        t.beacon=true
        return 'A beam sweeps over the water!'
      }),true)
      if(t.beacon&&pos===woods.lookout)button(actions,'Walk to Riverbend',()=>{
        if(t.bank)go(land.entrance,true)
        else save(t=>{
          t.bank=bank()
          return 'Riverbend discovered! Tap the pile of logs.'
        },()=>{riverside=true;pos=land.entrance})
      },true)
      button(actions,'Hear clue',()=>speak(clue))
    }
    }
    for(let n=0;n<cols*rows;n++){
      const i=woods.stars.indexOf(n)
      const label=island?shoreLabel(n):riverside?bankLabel(n,t.bank):n===woods.home?'Cottage':n===woods.lookout?'Walk to lookout':
        i>=0?'Spark '+(i+1):woods.rocks.includes(n)?'Tree '+(n+1):'Step '+(n+1)
      const el=button(board,'',()=>move(island?shoreTarget(n):n,board),false,map||crew.editing)
      const roof=(!riverside&&n===woods.lookout-cols)||(island&&n===38)
      if(roof&&!map&&!crew.editing)el.onclick=e=>{
        if(board.isConnected&&!map)move(e.detail&&e.offsetY>el.clientHeight*.56?n+cols:n,board)
      }
      el.setAttribute('aria-label',label)
      if(pos===n)el.setAttribute('aria-current','location')
    }
    menu.scrollTop=0
  }
  return {show,stop(){stop();boats?.stop()},suspend(){boats?.stop()},back(){
    if(boats){boats.back();return}
    if(busy){stop();draw()}else if(crew.editing){crew.reset();draw()}else if(shop.draft){shop.reset();draw()}else if(map){map=false;draw()}else back()}}
}
