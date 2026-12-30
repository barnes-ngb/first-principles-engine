// A delivery is a single atomic transfer. Tick only on a foreground walk or
// an explicit Step, never for time away, travel menus or practice.
import {cell,exact} from './trail.js'
import {land} from './trailBank.js'

export const sites=t=>[land.pier,...Array.from(t.bank.lots,(piece,n)=>piece==='S'?n:null).filter(cell)]
export const title=n=>n===land.pier?'Bridge camp':'Shed '+(n+1)
export const validPlan=p=>exact(p,['to','keep','load']) && cell(p.to) &&
  [1,2,3].includes(p.keep) && [1,2,3].includes(p.load)
export function validCrew(t){
  if(!t||!Object.hasOwn(t,'crew'))return true
  const c=t.crew
  if(!t.bank||!exact(c,['lights','plan','paused'])||typeof c.paused!=='boolean'||
    !Array.isArray(c.lights)||new Set(c.lights).size!==c.lights.length)return false
  const available=sites(t)
  return c.lights.every(n=>available.includes(n)) &&
    (c.plan===null?!c.paused:validPlan(c.plan)&&c.plan.keep>=c.plan.load&&available.includes(c.plan.to))
}
export function relocate(t,from,to){
  if(!t.crew||!cell(from))return
  const c=t.crew
  c.lights=c.lights.map(n=>n===from?to:n).filter(cell)
  if(c.plan?.to===from){
    if(cell(to))c.plan.to=to
    else{c.plan=null;c.paused=false}
  }
}
export function light(t,to){
  if(!t.crew.lights.includes(to))t.crew.lights.push(to)
}
export function crewTurn(t){
  const c=t.crew
  if(!c?.plan||c.paused)return ''
  const {to,keep,load}=c.plan
  if(t.bank.wood>=load){
    t.bank.wood-=load
    light(t,to)
    c.plan=null
    return 'Delivered '+load+' to '+title(to)+'! Look for the glow.'
  }
  if(t.bank.wood<keep){
    t.bank.wood++
    return 'Pip gathered one · '+t.bank.wood+' of '+load+' ready.'
  }
  return ''
}
export function testDelivery(p){
  // Test on an empty pack. Use the very same foreground turn as real play.
  const t={crew:{lights:[],plan:p,paused:false},bank:{wood:0}}
  const steps=[]
  for(let i=0;i<4&&t.crew.plan;i++){
    if(!crewTurn(t))break
    steps.push(t.crew.plan?'🪵':'📦')
  }
  return {steps:steps.join(' → '),success:!t.crew.plan}
}
export function crewSummary(t){
  if(!t.crew)return ''
  const {lights,plan,paused}=t.crew
  return ['East camp lit',...lights.map(n=>title(n)+' lit'),plan&&
    (paused?'Paused':'Working')+' · '+title(plan.to)+' × '+plan.load+' · Pip '+plan.keep].filter(Boolean).join(', ')
}
