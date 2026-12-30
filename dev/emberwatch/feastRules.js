// Zero means the job is already safe. Positive counters are turns left,
// including this one. Two urgent jobs would take two helpers.
export function canHost({steps,embers}){
  return [steps,embers].every(n=>[0,1,2].includes(n)) && !(steps===1 && embers===1)
}

// Keep every match for the child to see, even though only the first runs.
// A child may deliberately give a last-step rule the wood action, or vice versa.
export function planFeast({steps,embers},{woodFirst=false,first}={}){
  const matched={step:steps===1,ember:embers===1,shadow:steps>0,fire:embers>0}
  const rules=[{when:'shadow',action:'ring'},{when:'fire',action:'wood'}]
  if(woodFirst)rules.reverse()
  if(first)rules.unshift(first)
  const cards=rules.map(rule=>({...rule,match:matched[rule.when]}))
  return {cards,action:cards.find(card=>card.match)?.action??null}
}

export function playFeast({steps,embers},action){
  if(!canHost({steps,embers}))throw new RangeError('Choose a solo supper')
  if(action!=='ring' && action!=='wood')throw new RangeError('Choose a job')
  const ring=action==='ring'
  return {
    steps:ring?0:Math.max(0,steps-1),
    embers:ring?Math.max(0,embers-1):0,
    miss:!ring&&steps===1?'shadow':ring&&embers===1?'fire':null,
  }
}
