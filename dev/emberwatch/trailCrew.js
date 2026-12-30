// A delivery is a single atomic transfer. Tick only on a foreground walk or
// an explicit Step, never for time away, travel menus or practice.
import {cell,exact} from './trail.js'
import {land} from './trailBank.js'

export const capacity=12
export function validName(s){
  return typeof s==='string'&&s.trim()===s&&s.length>0&&s.length<=24&&
    !/[\p{Cc}\p{Cs}\u2028-\u202e\u2066-\u2069]/u.test(s) && /[^\s\p{Cf}]/u.test(s)
}
export function validBook(t){
  if(!t||!Object.hasOwn(t,'book'))return true
  if(!t.crew||!Array.isArray(t.book)||!t.book.length||t.book.length>capacity)return false
  const available=sites(t)
  return t.book.every(c=>exact(c,['name','rule'])&&validName(c.name)&&
    exact(c.rule,['to','keep','load'])&&validPlan({...c.rule,to:land.pier})&&
    c.rule.keep>=c.rule.load&&(c.rule.to===null||available.includes(c.rule.to)))&&
    new Set(t.book.map(c=>c.name)).size===t.book.length
}
export const sites=t=>[land.pier,...(t.isle?[60,61]:[]),...Array.from(t.bank.lots,(piece,n)=>piece==='S'?n:null).filter(cell)]
export const title=n=>n===60?'Sun post':n===61?'Moon post':n===null?'Choose a stop':n===land.pier?'Bridge camp':'Shed '+(n+1)
export const validPlan=p=>exact(p,['to','keep','load']) && (cell(p.to)||p.to===60||p.to===61) &&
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
  for(const card of t.book??[])if(card.rule.to===from)card.rule.to=to
  c.lights=c.lights.map(n=>n===from?to:n).filter(n=>n!==null)
  if(c.plan?.to===from){
    if(cell(to))c.plan.to=to
    else{c.plan=null;c.paused=false}
  }
}
export function light(t,to){
  t.crew.lights=t.crew.lights.filter(n=>n!==to)
  t.crew.lights.push(to)
}
export function crewTurn(t){
  const c=t.crew
  if(!c?.plan||c.paused)return ''
  const {to,keep,load}=c.plan
  if(t.bank.wood>=load){
    t.bank.wood-=load
    light(t,to)
    c.plan=null
    const lit=to>=60&&(t.isle?.lit&(to===60?1:2))
    const message=to<60?'Look for the glow.':lit?'The light is shining.':'Fit the lens at the post.'
    return 'Delivered '+load+' to '+title(to)+'! '+message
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
  const book=(t.book??[]).map(({name,rule})=>name+' → '+title(rule.to)+' × '+rule.load+' · Pip '+rule.keep)
  return ['East camp lit',...book,...lights.map(n=>title(n)+(n>=60?' supplied':' lit')),plan&&
    (paused?'Paused':'Working')+' · '+title(plan.to)+' × '+plan.load+' · Pip '+plan.keep].filter(Boolean).join(', ')
}
