import { DAY, NIGHT, morning, marks } from './rules.js'
import { validIsland } from './trailIsland.js'
import { validCrew, validBook } from './trailCrew.js'
import { validBank } from './trailBank.js'
import { validTrail } from './trail.js'
import { validRiver } from './outing.js'
import { validGarden } from './gardens.js'

function requireValid(ok) {
  if (!ok) throw new Error('Cannot verify this village')
}

export function restore(source) {
  const g = structuredClone(source)
  requireValid(g && validGarden(g) && validRiver(g) && validTrail(g))
  if (g.trail && Object.hasOwn(g.trail,'bank')) requireValid(validBank(g.trail.bank))
  requireValid(validCrew(g.trail) && validBook(g.trail) && validIsland(g.trail))
  if (g?.schema === 1) {
    g.schema = 2
    g.ruleRevision ??= 0
    g.invested ??= 0
    if (g.seen) g.bell ??= 'post'
  }
  const natural = n => Number.isSafeInteger(n) && n >= 0
  const bell = value => g.seen && ['pine', 'post'].includes(value)
  requireValid(g?.schema === 2 && natural(g.day) && g.day > 0 && natural(g.ruleRevision) &&
    [2,3].includes(g.price) && [0,2,3].includes(g.invested) && (!g.invested || g.gate) &&
    natural(g.wood) && g.wood + g.invested <= g.day * 5 && natural(g.taken) && g.taken <= 31 &&
    ['day','night','dawn'].includes(g.phase) && Number.isFinite(g.clock) && g.clock >= 0 &&
    g.clock <= (g.phase === 'night' ? NIGHT : DAY) &&
    ['gate','lit','damage','started','seen'].every(k => typeof g[k] === 'boolean') &&
    g.damage !== g.lit && !(g.damage && g.gate) &&
    Object.keys(g.hero ?? {}).length === 2 && Number.isFinite(g.hero?.x) && Number.isFinite(g.hero.y) &&
    g.hero.x >= 0 && g.hero.x <= 480 && g.hero.y >= 0 && g.hero.y <= 270 &&
    (g.phase !== 'dawn' || g.clock === 0) &&
    (g.phase !== 'day' || (g.activeBell === undefined && (g.started || g.clock === 0))) &&
    (g.phase === 'dawn' ? ['held','out','chased','rang'].includes(g.outcome) : g.outcome === '') &&
    (g.seen ? bell(g.bell) : g.bell === undefined) &&
    [g.activeBell, g.undoBell].every(value => value === undefined || bell(value)) &&
    [g.shine, g.activeShine, g.undoShine].every(value => value === undefined || bell(value)) &&
    (!g.activeShine || g.activeBell !== undefined) && (!g.undoShine || g.undoBell !== undefined) &&
    (g.chaseAt === undefined || (g.phase === 'dawn' && g.outcome === 'chased' &&
      Number.isFinite(g.chaseAt) && g.chaseAt >= 0 && g.chaseAt < marks[g.activeBell])) &&
    (g.courier === undefined || (g.seen && ['clue','mailbox'].includes(g.courier))) &&
    Object.keys(g).every(k => Object.hasOwn(morning(), k) ||
      ['activeBell','bell','undoBell','activeShine','shine','undoShine','chaseAt','courier','garden','undoGarden','river','trail'].includes(k)))
  return g
}

const same = (a,b) => JSON.stringify(a) === JSON.stringify(b)
const id = () => crypto.randomUUID()

// One atomic local write includes progress, predecessor and pending operation.
// Only the synthetic account moves at synchronization points (card/exit).
export function createVillageStore({ owner, device, allowed, fault, storage }) {
  const accountKey = 'emberwatch:fixture:' + owner
  const key = accountKey + ':device:' + device

  function guard() {
    if (!allowed()) throw new Error('Retired visit')
    if (fault() === 'read') throw new Error('Read failed')
  }
  function read(path) {
    guard()
    const raw = storage().getItem(path)
    if (raw === null) return null
    requireValid(raw.length < 16384)
    const row = JSON.parse(raw)
    requireValid(row?.owner === owner && typeof row.id === 'string' && row.id &&
      (row.base === null || typeof row.base === 'string') && typeof row.pending === 'boolean')
    requireValid(typeof row.visit === 'string' && row.visit.length > 0)
    return {...row, world: restore(row.world)}
  }
  function put(path, row) {
    guard()
    if (fault() === 'write') throw new Error('Write failed')
    storage().setItem(path, JSON.stringify(row))
  }
  function compare(path, expected, next) {
    if (!same(read(path), expected)) throw new Error('stale')
    put(path, next)
  }
  function pending(world, base, visit) {
    return { owner, id:id(), visit, base, world:restore(world), pending:true }
  }
  // Before advancing the account, retain its exact last accepted operation.
  // A retry after a lost response can recognize acceptance even after another
  // device moved ahead. No receipt is ever issued before acceptance.
  const receipt = operation => accountKey + ':accepted:' + operation
  function inspect() {
    const local = read(key)
    if (fault() === 'offline' || !navigator.onLine) {
      requireValid(local)
      return {local, offline:true}
    }
    const remote = read(accountKey)
    if (remote) requireValid(!remote.pending)
    if (local && local.id === remote?.id) {
      requireValid(same({...local,pending:false}, remote))
      if (local.pending) compare(key, local, remote)
      return {local:remote}
    }
    if (local?.pending) {
      requireValid(remote || local.base === null)
      const accepted = {...local, pending:false}
      const prior = read(receipt(local.id))
      if (prior) {
        requireValid(remote && same(prior, accepted))
        compare(key, local, remote)
        return {local:remote}
      }
      if (local.base !== (remote?.id ?? null)) return {local, remote, conflict:true}
      if (remote) put(receipt(remote.id),remote)
      // Record exactly what was sent so continued offline play can be rebased
      // on it, even when the acknowledgement never reached this device.
      compare(accountKey, remote, accepted)
      put(key + ':sent',accepted)
      if (fault() === 'lost') return {local}
      compare(key, local, accepted)
      return {local:accepted}
    }
    requireValid(remote || !local)
    if (remote) compare(key, local, remote)
    return {local:remote}
  }
  function resolve(view, useLocal) {
    requireValid(fault() !== 'offline' && navigator.onLine && view.remote && view.conflict && same(view.remote,read(accountKey)) && same(view.local,read(key)))
    const keep = useLocal ? view.remote : view.local
    if (keep) put(key + ':archive:' + id(), keep)
    const next = useLocal ? pending(view.local.world, view.remote?.id ?? null, id()) : view.remote
    requireValid(next)
    compare(key, view.local, next)
    return inspect()
  }
  function open(view) {
    requireValid(!view.conflict)
    const visit = id()
    let row = view.local
    const world = row?.world ?? morning()
    function save(candidate) {
      if (!same(row,read(key))) throw new Error('stale')
      if (row && row.world.schema === 2 && same(row.world,candidate)) return
      const sent = row?.pending ? read(key + ':sent') : null
      if (sent?.id === row?.id && row) requireValid(same(sent,{...row,pending:false}))
      const base = row?.pending && sent?.id !== row.id ? row.base : row?.id ?? null
      const next = pending(candidate, base, visit)
      compare(key,row,next)
      row = next
    }
    save(world)
    return {world, save, visit}
  }
  return {key, accountKey, inspect, resolve, open}
}
