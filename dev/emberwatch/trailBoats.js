// Detached practice. Only the cargo, the two shops and a route enter a turn.
export const lights=['Sun','Moon']
export const cargo=['Fish','Mail']
export const other=load=>load==='Fish'?'Mail':'Fish'
export const blank=()=>({Fish:null,Mail:null})
export const market=()=>({sun:'Fish',line:['Fish','Mail','Fish']})
export const start=()=>({home:[],last:null})
export const shopAt=(chart,light)=>light==='Sun'?chart.sun:other(chart.sun)

export function steer(chart,round,light){
  const load=chart.line[round.home.length]
  if(!load||!lights.includes(light))return round
  const ok=load===shopAt(chart,light)
  return {home:ok?[...round.home,light]:round.home,last:{load,light,ok}}
}

export function step(chart,round,rule){
  return steer(chart,round,rule[chart.line[round.home.length]])
}
