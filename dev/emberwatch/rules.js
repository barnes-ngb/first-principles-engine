export const DAY=80, NIGHT=17, RETREAT=1.4
export const marks={pine:3,post:8}
export function crossed(rule,before,after){return before<marks[rule]&&marks[rule]<=after}
export function morning(price=2,day=1){
 return {schema:2,ruleRevision:0,day,price,wood:0,taken:0,invested:0,gate:false,lit:true,damage:false,phase:'day',clock:0,started:false,
  hero:{x:175,y:138},outcome:'',seen:false}
}

// Absent light = Off. Never normalize older snapshots on read. The live
// pair, the pair used last night, and the Undo pair have separate lifetimes.
function setLight(target, field, value) {
  if (value) target[field] = value
  else delete target[field]
}
export function applyPlan(world, {bell, shine}) {
  if (world.bell === bell && world.shine === shine) return world
  const next = {...world, bell, undoBell: world.bell}
  setLight(next, 'shine', shine)
  setLight(next, 'undoShine', world.shine)
  return next
}
export function undoPlan(world) {
  const next = {...world, bell: world.undoBell}
  setLight(next, 'shine', world.undoShine)
  delete next.undoBell
  delete next.undoShine
  return next
}
export function beginNight(g) {
  g.started = true
  g.clock = 0
  g.phase = 'night'
  g.outcome = ''
  delete g.chaseAt
  if (g.seen) {
    g.activeBell = g.bell
    setLight(g, 'activeShine', g.shine)
  }
}

// Only the inbound path can trigger a rule. On a tie we illuminate at
// the turning point. Progress also reconstructs the beam after a reload.
export function trace(g) {
  const stop = marks[g.activeBell]
  const rang = g.phase === 'night' ? g.clock >= stop : g.outcome === 'rang'
  const end = rang ? stop : g.phase === 'night' ? g.clock : g.chaseAt ?? 0
  return {end, rang, revealed: end >= marks[g.activeShine]}
}
export function finishNight(g, outcome, practice) {
  if (outcome === 'chased' && g.activeBell) g.chaseAt = g.clock
  g.outcome = outcome
  g.phase = 'dawn'
  g.clock = 0
  if (outcome === 'out') {
    g.damage = true
    g.lit = false
    g.gate = false
  }
  if (!practice && !g.courier && trace(g).revealed) g.courier = 'clue'
}

export function encounter(world, before) {
  const {activeBell, clock, gate} = world
  const {end, rang} = trace(world)
  const shine = crossed(world.activeShine, before, end)
  if (rang) {
    return {
      shine,
      retreat: true,
      ring: crossed(activeBell,before,clock),
      outcome: clock >= marks[activeBell] + RETREAT ? 'rang' : null,
    }
  }
  return {
    shine,
    hit: gate && before < 9 && clock >= 9,
    outcome: clock >= NIGHT ? (gate ? 'held' : 'out') : null,
  }
}
