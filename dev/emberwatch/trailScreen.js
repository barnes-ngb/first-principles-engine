import {woods,starCount,explore,startTrail,cols,rows,path} from './trail.js'
import {forest,hero,x,y} from './trailArt.js'

// The river owns the dialog and the save barrier. Only the current walk is
// transient. Every milestone goes through the village's original operation id.
export function openTrail({screen,menu,button,bar,add,read,change,home,draw,speak,status,back}){
  let pos=woods.home, info='', timer, busy=false, map=false
  const state=()=>read().trail??startTrail()
  function stop(){
    clearTimeout(timer)
    busy=false
  }
  function go(n){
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
  function enter(){
    const message=explore({...state()},pos)
    if(message)save(t=>explore(t,pos))
    else {if(pos===woods.home)info='Home again!';draw()}
  }
  function move(target,board){
    if(busy||!board.isConnected)return
    const route=path(pos,target,new Set(woods.rocks))
    if(!route){
      info='Try the grass beside the trees.'
      draw()
      return
    }
    info=''
    busy=true
    const step=()=>{
      if(!board.isConnected||document.hidden){stop();return}
      if(!route.length){stop();enter();return}
      pos=route.shift()
      board.querySelector('.walker').style.transform='translate('+x(pos)+'px,'+y(pos)+'px)'
      timer=setTimeout(step,matchMedia('(prefers-reduced-motion: reduce)').matches?0:110)
    }
    step()
  }
  function travel(t,row){
    button(row,'Woods',()=>go(woods.home))
    if(t.lookout)button(row,'Lookout',()=>go(woods.lookout))
    button(row,'Walk instead',()=>{map=false;draw()})
  }
  function show(){
    stop()
    const t=state()
    const head=screen('Whispering Woods')
    button(head,'← Village',home)
    button(head,'River',back)
    button(head,'Fast travel',()=>{map=true;draw()},false,!t.lookout)
    const panel=add('div','','trail')
    const board=document.createElement('div')
    board.className='ground'
    board.innerHTML='<svg aria-hidden="true" viewBox="0 0 400 240" shape-rendering="crispEdges">'+forest(t)+hero(pos)+'</svg>'
    panel.append(board)
    const desk=add('div','','trail-tools')
    panel.append(desk)
    const note=(text,css='')=>{
      const el=add('p',text,css)
      desk.append(el)
      return el
    }
    const row=()=>{const r=bar();desk.append(r);return r}
    const clue=t.beacon?'The lookout shines! Find your way home.':t.stars===7?'Walk to the red lookout in the east.':'Tap a golden spark to walk there.'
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
      button(actions,'Hear clue',()=>speak(clue))
    }
    for(let n=0;n<cols*rows;n++){
      const i=woods.stars.indexOf(n)
      const label=n===woods.home?'Cottage':n===woods.lookout?'Walk to lookout':
        i>=0?'Spark '+(i+1):woods.rocks.includes(n)?'Tree '+(n+1):'Step '+(n+1)
      const el=button(board,'',()=>move(n,board),false,map)
      el.setAttribute('aria-label',label)
      if(pos===n)el.setAttribute('aria-current','location')
    }
    menu.scrollTop=0
  }
  return {show,stop,back(){if(busy){stop();draw()}else if(map){map=false;draw()}else back()}}
}
