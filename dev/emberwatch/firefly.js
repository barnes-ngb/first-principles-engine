import { deliver, starter } from './gardens.js'

export const example = ['moon','flash','home','flash']
export const commands = ['moon','sun','home','flash']

// Take one read-only snapshot per game. Pending local work cannot change the
// puzzle mid-round. We never select a winner in a village conflict.
export function confirmedGarden(view) {
  const row = view.local?.pending ? view.remote : view.local
  return row?.confirmed && !row.pending && row.world.garden ? {...row.world.garden} : null
}

export function traceTrail(program,rule=starter) {
  if (program.length>4) throw Error('Only four steps fit')
  let place = 'home'
  const flashes = []
  const steps = program.map(command=>{
    if (!commands.includes(command)) throw Error('Unknown instruction')
    const from = place
    if (command==='flash') flashes.push(place)
    else place = command==='home' ? 'home' : deliver(rule,command).bed
    return {command,from,to:place}
  })
  return {steps,flashes}
}
