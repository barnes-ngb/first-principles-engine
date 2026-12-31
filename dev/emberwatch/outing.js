import { validCrossing } from './crossing.js'

// The river is an optional extension. Absence on an older save is meaningful.
export const jobs = ['wood','guide','watch']
export const defaults = {
  wood:{target:3,repeat:false}, guide:{first:'bridge'}, watch:{when:'always'},
}
export const river = () => ({
  tried:0, bridge:false, post:false, beacon:false, steps:0, visitor:0,
  revealed:false, broken:false, route:'', mile:0, dock:false,
  plans:{}, active:'', paused:false, done:false,
})
const number = (n,max) => Number.isInteger(n) && n>=0 && n<=max
const record = obj => Boolean(obj && typeof obj==='object' && !Array.isArray(obj))
const shape = (obj,model) => record(obj) && Object.keys(obj).length===Object.keys(model).length &&
  Object.keys(model).every(k=>Object.hasOwn(obj,k) && typeof obj[k]===typeof model[k])
export const tried = (q,job) => Boolean(q.tried & (1<<jobs.indexOf(job)))
export const rescued = q => q.beacon && (q.steps===3 || Boolean(q.route))
export const distance = q => q.route==='short'?2:5
export function validRiver(g) {
  if (!Object.hasOwn(g,'river')) return true
  const q = g.river
  if (!record(q)) return false
  const model=river()
  if(Object.hasOwn(q,'crossing')){
    if(!q.dock||!validCrossing(q.crossing))return false
    model.crossing=q.crossing
  }
  if(q.replay)model.replay=true
  // Only an explicit Apply adds the routine. An older world stays byte-compatible.
  if(Object.hasOwn(q,'routine')){
    const valid=rule=>shape(rule,{below:2,shadow:'',night:1}) && [1,2,3,4].includes(rule.night) &&
      [1,2,3].includes(rule.below) &&
      ['','watch','fetch'].includes(rule.shadow)
    if(!q.dock || !valid(q.routine))return false
    model.routine=q.routine
    if(Object.hasOwn(q,'previous')){
      if(!valid(q.previous))return false
      model.previous=q.previous
    }
  }
  if(Object.hasOwn(q,'lamps')){
    if(!number(q.lamps,15) || !q.route || q.mile!==distance(q) || (q.dock&&!q.replay))return false
    model.lamps=0
  }
  if (g.schema!==2 || !shape(q,model) || (q.replay && !q.dock) || !record(q.plans) ||
      !number(q.tried,7) || !number(q.steps,3) || !number(q.visitor,2) ||
      !['','short','fog'].includes(q.route) || !number(q.mile,distance(q)) ||
      (q.route && (!rescued(q) || (q.route==='short' && !q.bridge))) ||
      (!q.route && (q.mile || q.dock)) || (q.dock && !q.replay && (q.mile!==distance(q)||q.steps!==3)) ||
      (q.broken && (!q.revealed || q.visitor!==1)) || (q.visitor===2 && q.revealed) ||
      (q.active ? !Object.hasOwn(q.plans,q.active) : q.done || q.paused)) return false
  return Object.entries(q.plans).every(([k,p])=>jobs.includes(k) && tried(q,k) && shape(p,defaults[k]) &&
    (k==='wood' ? [2,3,4,5].includes(p.target) : k==='guide' ? ['bridge','tower'].includes(p.first)
      : ['always','threat','friend'].includes(p.when)))
}

// Use exactly the five logs from the village shore. They wash up again at dawn.
export function takeLog(g) {
  for (let i=0;i<5;i++) {
    if (!(g.taken & (1<<i))) {
      g.taken |= 1<<i
      g.wood++
      return true
    }
  }
  return false
}
export function project(g,site) {
  if (g.wood<2 || !['post','bridge'].includes(site) || g.river[site]) return false
  g.wood-=2
  g.river[site]=true
  return true
}
export function finishStock(g) {
  const q=g.river
  if (q?.active==='wood' && !q.paused && !q.plans.wood.repeat && g.wood>=q.plans.wood.target) q.done=true
}
export function assign(q,job,rule) {
  q.plans[job]={...rule}
  q.active=job
  q.paused=q.done=false
}
export function gather(g) {
  const q=g.river
  const {target}=q.plans.wood
  if (q.done || q.paused || q.active!=='wood') return ''
  if (g.wood<target && !takeLog(g)) return ''
  finishStock(g)
  return q.done?'Pack full · Pip rests':'Pip gathered a log'
}

export const lights = {bridge:'🌉 Bridge',tower:'🏰 Tower',home:'🏠 Cottage'}
export const rings = {always:'Every visitor',threat:'Threat only',friend:'Friend only'}
export function signal(q) {
  if (q.steps===0) return q.bridge?'bridge':'tower'
  return q.steps===1?'tower':'home'
}
export function guide(q,place) {
  if(q.steps===3)return 'Waiting for the beacon'
  if(q.steps===0 && place==='bridge' && !q.bridge)return 'Broken bridge! Switch the first flash to Tower.'
  if(place!==signal(q) && !(q.steps===0&&place==='tower'))return 'Look for the next landmark · '+lights[signal(q)]
  q.steps+=q.steps===0 && place==='tower'?2:1
  if(q.steps===3 && q.active==='guide')q.done=true
  return q.steps===3 ? q.beacon?'A friend is home! Open the map.':'Light the beacon to welcome the courier.'
    :'Flash seen! Look for the next sign.'
}
export function watch(q,ring) {
  if(!q.revealed||q.broken||q.visitor===2)return ''
  if(q.visitor===0&&ring)return 'A friend! Let the traveler in. Ring only for threats.'
  if(q.visitor===1&&!ring){
    q.broken=true
    return 'A shadow cracked the lantern. Fix it for free, then ring!'
  }
  q.visitor++
  q.revealed=false
  if(q.visitor===2 && q.active==='watch')q.done=true
  return q.visitor===1?'Friend safe · Another visitor is coming!':'Bell rang! The shadow fled.'
}
export const shouldRing=(rule,visitor)=>rule.when==='always'||rule.when===(visitor?'threat':'friend')
export function finished(g) {
  const q=g.river
  if(q.active==='wood')finishStock(g)
  if((q.active==='guide' && q.steps===3)||(q.active==='watch' && q.visitor===2))q.done=true
}
export function pipReady(g) {
  const q=g.river
  if(!q.active || q.done || q.paused)return false
  if(q.active==='wood')return g.wood<q.plans.wood.target && g.taken!==31
  return q.active==='guide' ? q.steps<3 : !q.broken && q.visitor<2
}
export function runPip(g) {
  if(!pipReady(g))return ''
  const q=g.river
  if(q.active==='wood')return gather(g)
  if(q.active==='guide'){
    const before=q.steps
    const text=guide(q,q.steps===0?q.plans.guide.first:signal(q))
    if(before===q.steps)q.paused=true
    return text
  }
  if(!q.revealed){
    q.revealed=true
    return q.visitor?'Pip sees a shadow':'Pip sees a friend'
  }
  const before=q.visitor
  const text=watch(q,shouldRing(q.plans.watch,q.visitor))
  if(before===q.visitor)q.paused=true
  return text
}
export const crossings = {
  short:['bridge','home'],
  fog:['tower','home','tower','bridge','tower'],
}
export function navigate(q,place) {
  if(!q.route || q.mile>=distance(q))return ''
  const landmark=crossings[q.route][q.mile]
  if(place!==landmark)return 'Mist! Look for the matching sign. Tap Hear clue for help.'
  q.mile++
  return q.mile===distance(q)?'You reached the landing! Light the dock.':'A letter points ahead.'
}

// Four linked dock lights. Each tap flips one lamp and its neighbours.
// Each switch is reversible and pressing it twice cancels, so testing the
// sixteen subsets gives a hint from every state without persisting a solution.
export const switches=[3,7,14,12]
export const lamps=q=>q.lamps??(q.dock?6:q.route==='short'?0:10)
export function lampHint(value){
  for(let mask=1;mask<16;mask++){
    const result=switches.reduce((n,bits,i)=>mask&(1<<i)?n^bits:n,value)
    if(result===15)return switches.findIndex((_,i)=>mask&(1<<i))+1
  }
  return 0
}
export const riddles={
  bridge:['Two banks, one path. What crosses the water?','I have planks but no sail.'],
  tower:['Where does the guard keep watch?','Find a stone crown above the trees.','I stand tall beside the warning bell.'],
  home:['Where does smoke curl from a chimney?','Where does the fire burn at bedtime?'],
}
