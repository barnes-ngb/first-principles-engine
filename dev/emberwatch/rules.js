export const DAY=80, NIGHT=17, RETREAT=1.4
export const marks={pine:3,post:8}
export function crossed(rule,before,after){return before<marks[rule]&&marks[rule]<=after}
export function morning(price=2,day=1){
 return {schema:2,ruleRevision:0,day,price,wood:0,taken:0,invested:0,gate:false,lit:true,damage:false,phase:'day',clock:0,started:false,
  hero:{x:175,y:138},outcome:'',seen:false}
}

// Both accelerated practice and a resumed ordinary attack use the same
// threshold, including the frame at which the actor starts turning back.
export function encounter(world, before) {
  const {activeBell, clock, gate} = world
  if (clock >= marks[activeBell]) {
    return {
      retreat: true,
      ring: crossed(activeBell,before,clock),
      outcome: clock >= marks[activeBell] + RETREAT ? 'rang' : null,
    }
  }
  return {
    hit: gate && before < 9 && clock >= 9,
    outcome: clock >= NIGHT ? (gate ? 'held' : 'out') : null,
  }
}
