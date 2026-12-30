import { fox, traveler } from './riverScene.js'
import { portrait } from './tripPicture.js'

const icon=art=>`<svg aria-hidden="true" viewBox="-21 -31 40 34">${art}</svg>`
export const courierIcon=icon(traveler(0,0))
const cues=[
  ['fetch','Pip fetches',icon(fox)],
  ['empty','Shelf empty',icon('<path fill="#673f40" stroke="#ffca73" stroke-width="3" d="M-16 0v-27h32V0z"/><path stroke="#ffca73" stroke-width="2" d="M-8-12h16"/>')],
]
const conditions=card=>cues.filter(([id])=>card[id])
const action=bring=>bring?'Bring fuel':'Guide someone'

// Read the shelf BEFORE either helper acts. Keep the whole decision on
// the turn so later edits, handoffs and inspection can't rewrite history.
export function planCourier(card,pip,shelf,waiting){
  const signals={fetch:pip.action==='fetch',empty:!shelf}
  const match=conditions(card).every(([id])=>signals[id])
  const bring=match?card.bring:!card.bring
  return {card,signals,match,bring,ride:!bring&&!waiting}
}

export function explainCard(card){
  if(!conditions(card).length)return card.bring==null?'Pick one or both pictures. Then choose a job.':'Pick one or both pictures.'
  if(card.bring==null)return 'Now choose a job.'
  return 'If '+conditions(card).map(([,name])=>name).join(' and ')+', '+action(card.bring)+'. Otherwise, '+action(!card.bring)+'.'
}
// A run can include handoffs and edits. Summarize only the cards that ran.
export function courierSummary(frames){
  const rules=new Set(frames.filter(t=>t.courier).map(({courier:{card}})=>{
    const cue=card.fetch&&card.empty?'Fetch & empty':card.fetch?'Pip fetches':'Shelf empty'
    return cue+' → '+(card.bring?'Bring':'Guide')
  }))
  if(!rules.size)return frames.length?'By hand':'No moves'
  const hand=frames.some(t=>!t.courier)
  if(rules.size>1)return hand?'Hand + new rules':'Rule changed'
  return hand?'Hand + courier':[...rules][0]
}

export function explainPlan(plan){
  const {signals,bring,ride}=plan
  return explainCard(plan.card)+' Pip '+(signals.fetch?'fetches':'watches')+
    '. The shelf starts '+(signals.empty?'empty':'full')+'. Courier, '+(ride?'ride along':action(bring))+'.'
}

export function showPlan({line,tile},panel,plan,label){
  const row=line(panel,'crew')
  row.setAttribute('role','status')
  const {card,signals,bring,ride}=plan
  tile(row,label).insertAdjacentHTML('afterbegin',courierIcon)
  for(const [id,name,picture] of conditions(card)){
    tile(row,(signals[id]?'✓ ':'× ')+name,signals[id]?'yes':'no').insertAdjacentHTML('afterbegin',picture)
  }
  tile(row,'→ '+(ride?'Ride along':bring?'Bring':'Guide'),'job').insertAdjacentHTML('afterbegin',portrait(bring,ride))
}

export function courierEditor({line,tile,button},panel,card,{update,cancel,use,example,done,switchButton}){
  const title=tile(panel,'Teach the Courier','dock-caption')
  title.insertAdjacentHTML('afterbegin',courierIcon)
  const top=line(panel)
  if(example)switchButton(top,'Example',example,true)
  button(top,'Blank card',()=>update({}))
  tile(panel,'If… pick one or both','pip-state')
  const row=line(panel,'bar cue')
  function choose(row,name,picture,selected,click){
    const b=button(row,name,click,selected)
    b.setAttribute('aria-pressed',String(selected))
    b.insertAdjacentHTML('afterbegin',picture)
  }
  for(const [id,name,picture] of cues){
    if(id==='empty')tile(row,'AND',card.fetch&&card.empty?'joined':'')
    choose(row,name,picture,!!card[id],()=>update({...card,[id]:!card[id]}))
  }
  tile(panel,'Then…','pip-state')
  const jobs=line(panel,'bar cue')
  for(const bring of [true,false]){
    choose(jobs,action(bring),portrait(bring),card.bring===bring,()=>update({...card,bring}))
  }
  tile(panel,card.bring==null?'Pick a job':'Otherwise → '+action(!card.bring))
  const controls=line(panel)
  switchButton(controls,'Use rule',use,true,!conditions(card).length||card.bring==null)
  switchButton(controls,'Cancel',cancel)
  tile(panel,done?'Use rule starts a new try.':'Use rule keeps your place.','pip-state')
}
