// The account fixture itself verifies its loopback origin and demo emulators.
export const gardensEnabled = import.meta.env?.DEV &&
  (import.meta.env.VITE_EMBERWATCH_ACCOUNT === true || import.meta.env.MODE === 'test')

export const stamps = ['moon', 'sun']
export const beds = ['bridge', 'tower']
export const starter = {stamp:'moon', then:'bridge', else:'tower'}

export function deliver(rule, stamp) {
  const branch = stamp === rule.stamp ? 'then' : 'else'
  return {stamp, branch, bed:rule[branch]}
}

export function plantings(rule, order = stamps) {
  const plots = {bridge:[], tower:[]}
  for (const stamp of order) {
    const plot = plots[deliver(rule, stamp).bed]
    if (!plot.includes(stamp)) plot.push(stamp)
  }
  for (const bed of beds) plots[bed].sort()
  return plots
}

const valid = rule => rule && Object.keys(rule).length === 3 &&
  stamps.includes(rule.stamp) && beds.includes(rule.then) && beds.includes(rule.else)
const same = (a,b) => a && a.stamp === b.stamp && a.then === b.then && a.else === b.else

export function validGarden(world) {
  const undo = Object.hasOwn(world,'undoGarden')
  if (!Object.hasOwn(world,'garden')) return !undo
  return gardensEnabled && world.schema === 2 && world.courier === 'mailbox' &&
    valid(world.garden) && (!undo || world.undoGarden === null ||
      (valid(world.undoGarden) && !same(world.undoGarden, world.garden)))
}

export function applyGarden(world, tested) {
  if (same(world.garden,tested)) return world
  return {...world, garden:{...tested}, undoGarden:world.garden ?? null}
}

export function undoGarden(world) {
  if (!Object.hasOwn(world,'undoGarden')) return world
  const next = {...world}
  if (world.undoGarden) next.garden = world.undoGarden
  else delete next.garden
  delete next.undoGarden
  return next
}
