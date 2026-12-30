// The trail is optional on schema 2. Never seed a saved village just by opening it.
export const startTrail = () => ({lookout:false, stars:0, beacon:false})
export const exact = (obj, keys) => !!obj && typeof obj==='object' && !Array.isArray(obj) &&
  Object.keys(obj).length === keys.length && keys.every(k=>Object.hasOwn(obj,k))

export function validTrail(g){
  if(!Object.hasOwn(g,'trail'))return true
  const t=g.trail
  const hasBank=t&&Object.hasOwn(t,'bank')
  const keys=Object.keys(startTrail())
  if(hasBank)keys.push('bank')
  if(t&&Object.hasOwn(t,'isle'))keys.push('isle')
  if(t&&Object.hasOwn(t,'book'))keys.push('book')
  if(t&&Object.hasOwn(t,'crew'))keys.push('crew')
  return g.schema===2 && exact(t,keys) && (!hasBank || (t.beacon && !!g.river)) &&
    typeof t.lookout==='boolean' && typeof t.beacon==='boolean' &&
    Number.isInteger(t.stars) && t.stars>=0 && t.stars<=7 &&
    (!t.beacon || (t.lookout && t.stars===7))
}

export const cols=10, rows=6, count=rows*cols
export const woods={home:41, lookout:18, stars:[11,54,27], rocks:[2,5,7,9,12,15,20,22,25,29,32,36,45,48,51,58]}
export const cell=n=>Number.isInteger(n)&&n>=0&&n<count
export function neighbours(n){
  const m=n%cols
  return [n-cols,n+cols,m? n-1:-1,m<cols-1?n+1:-1].filter(cell)
}
// Walk one square at a time. Only tapping the destination claims a spark.
export function path(from,to,blocked){
  if(!cell(from)||!cell(to)||blocked.has(from)||blocked.has(to))return null
  const queue=[from], parent=new Map([[from,null]])
  for(const at of queue){
    if(at===to){
      const steps=[]
      for(let n=at;n!==from;n=parent.get(n))steps.push(n)
      return steps.reverse()
    }
    for(const n of neighbours(at))if(!blocked.has(n)&&!parent.has(n)){
      queue.push(n)
      parent.set(n,at)
    }
  }
  return null
}
export const starCount=t=>woods.stars.filter((_,i)=>t.stars&(1<<i)).length
export function trailSummary(t,detailed){
  const spots=woods.stars.map((_,i)=>t.stars&(1<<i)?['west','south','east'][i]:'').filter(Boolean)
  return ['Woods · '+starCount(t)+'/3 sparks',detailed&&spots.join(', '),
    t.beacon?'Lookout lit':t.lookout?'Lookout found':'Lookout hidden',
    t.bank&&'Riverbend · '+t.bank.wood+' driftwood',
    t.isle&&'Twinlight · '+['Sun','Moon'].map((label,i)=>label+((t.isle.lit>>i)&1?' lit':(t.isle.glass>>i)&1?' lens found':' dark')).join(', '),
    detailed&&t.bank&&Array.from(t.bank.lots,(v,i)=>v==='.'?'':v+(i+1)).filter(Boolean).join(' ')].filter(Boolean).join(' · ')
}
export function explore(t,n){
  const i=woods.stars.indexOf(n)
  if(i>=0 && !(t.stars&(1<<i))){
    t.stars|=1<<i
    return t.stars===7?'Three sparks! Take them to the lookout.':'You found a spark!'
  }
  if(n===woods.lookout&&!t.lookout){
    t.lookout=true
    return 'Lookout discovered · Fast travel unlocked!'
  }
  return ''
}
