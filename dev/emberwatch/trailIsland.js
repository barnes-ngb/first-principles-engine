import {exact} from './trail.js'
import {light,title} from './trailCrew.js'
import {at,ground,marker,cabin,road} from './trailArt.js'
import {character,colors,hood} from './valleySprites.js'

export const quay=31, logs=42
export const posts=[
  {id:60,n:16,lens:47,stone:'Sun',color:'#ffba46',bit:1},
  {id:61,n:48,lens:12,stone:'Moon',color:'#a0f7ff',bit:2}
]
export const water=new Set([0,1,2,3,6,7,8,9,10,19,20,25,29,30,35,39,40,49,50,51,52,55,56,57,58,59])
export function validIsland(t){
  if(!t||!Object.hasOwn(t,'isle'))return true
  if(!t.crew||!exact(t.isle,['glass','lit']))return false
  const {glass,lit}=t.isle
  return [0,1,2,3].includes(glass)&&[0,1,2,3].includes(lit)&&
    posts.every(p=>!(lit&p.bit)||((glass&p.bit)&&t.crew.lights.includes(p.id)))
}
// The ferry and Sun roof extend over otherwise impassable water.
export function shoreTarget(n){
  return n===30?quay:n===6?16:n
}
export function shoreLabel(n){
  if(n===30)return 'Ferry boat'
  if(n===6)return 'Sun roof'
  const post=posts.find(p=>p.n===n)
  const lens=posts.find(p=>p.lens===n)
  return post?title(post.id):lens?lens.stone+' glass':n===quay?'Ferry':n===logs?'Beach logs':
    (water.has(n)?'Sea ':'Sand ')+(n+1)
}
export function shore({t,pos,note,row,button,save,info,leave,speak}){
  const {glass,lit}=t.isle
  const post=posts.find(p=>p.n===pos)
  const lens=posts.find(p=>p.lens===pos)
  const r=row()
  const stockedBoth=posts.every(p=>t.crew.lights.includes(p.id))
  let clue=lit===3?'Both lights shine! Try Boat Calls to guide the next three boats.':
    stockedBoth?'Both posts have logs. Fit the matching gems to light them.':
    'The fishers lost their way! Find the gems and bring logs to the red towers.'
  if(pos===quay)button(r,'Sail back',leave)
  if(pos===logs){
    if(!stockedBoth)clue='Carry a log to an empty tower, or teach a delivery.'
    button(r,'Take beach log',()=>save(t=>{
      t.bank.wood++
      return stockedBoth?'Log packed for Riverbend!':'Log packed! Walk to an empty tower.'
    }),!stockedBoth,t.bank.wood>=5)
  }
  if(lens&&!(glass&lens.bit)){
    clue='This lens fits the '+title(lens.id)+'.'
    button(r,'Take '+lens.stone+' glass',()=>save(t=>{
      t.isle.glass|=lens.bit
      return lens.stone+' glass packed for the '+title(lens.id)+'.'
    }),true)
  }
  if(post&&!(lit&post.bit)){
    const stocked=t.crew.lights.includes(post.id)
    const ready=!!(glass&post.bit)
    clue=title(post.id)+' needs '+(!ready?post.stone+' glass from the '+(post.bit===1?'south':'north')+' beach':'a log from the pile or courier')+'.'
    if(!stocked){
      const inbound=t.crew.plan?.to===post.id
      if(inbound)clue='Your crew has this delivery. Step to help or stop the job to carry it yourself.'
      else button(r,'Leave one log',()=>save(t=>{
        t.bank.wood--
        light(t,post.id)
        return title(post.id)+' stocked!'
      }),true,!t.bank.wood)
    }else if(ready){
      clue='Turn the lens to guide a boat home!'
      button(r,'Light '+title(post.id),()=>save(t=>{
        t.isle.lit|=post.bit
        return t.isle.lit===3?'Both crews made it home!':'One boat home. Can you light the other post?'
      }),true)
    }
  }
  note(info||clue,'trail-clue').setAttribute('role','status')
  button(r,'Hear clue',()=>speak(clue))
}

const boat='<path fill="#612e36" d="M-18 -8h35l-6 10h-21Z"/><path fill="#ff8d4f" d="M-15 -7h29l-5 6H-9Z"/><path stroke="#6b3236" stroke-width="2" d="M-2 -8v-27"/><path fill="#fffacc" d="M0 -34v23h16ZM-5 -26v15h-9Z"/>'
export function harbor(t){
  let art=ground(18)+road('M60 140H140V60H260 M140 140V180H340 M260 60H340V180')
  for(const n of water)art+=at(n,'<path fill="#177e96" d="M-20 -30h40v40h-40Z"/><path fill="#269eae" d="M-20 -25h40v6h-40Zm0 18h40v4h-40Z"/><path fill="#88eed4" d="M-14 -22h9v2h-9ZM2 -6h12v2H2Z"/>')
  art+=at(30,boat)+marker(quay,'←')+at(logs,'<path fill="#98563b" stroke="#512a33" stroke-width="2" d="M-16 -20h32v20h-32Z"/><path fill="#ffd785" d="M-13 -16h26v5h-26ZM-12 -8h24v5h-24Z"/>')
  for(const n of [23,27,43])art+=at(n,cabin(false,!!t.isle.lit))
  for(const p of posts){
    const lit=t.isle.lit&p.bit
    if(!lit)art+=at(p.bit===1?28:44,character(hood,{...colors,r:'#733869',o:p.color},0,0))
    else art+=at(p.bit===1?19:49,boat)
    art+=at(p.n,cabin(true,lit)+'<circle cy="-24" r="7" stroke="#462636" fill="'+p.color+'"/>')
    if(t.crew.lights.includes(p.id))art+=at(p.n,'<path fill="#f1b853" stroke="#703838" d="M6 -9h12V2H6Z"/>')
    if(t.crew.plan?.to===p.id)art+=marker(p.n,'↓')
    if(!(t.isle.glass&p.bit))art+=at(p.lens,'<g class="twinkle"><circle cy="-12" r="21" fill="url(#glow)"/><path fill="'+p.color+'" stroke="#335069" stroke-width="2" d="M0 -29l13 13L0 0l-13 -16Z"/><path stroke="white" stroke-width="3" d="M-6 -15l6 -7"/></g>')
  }
  return art
}
