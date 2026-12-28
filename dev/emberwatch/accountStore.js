import { doc, runTransaction } from 'firebase/firestore'
import { morning } from './rules'
import { restore } from './store'

function check(ok) {
  if (!ok) throw Error('Unverified village')
}
const id = () => crypto.randomUUID()
const uuid = s => typeof s === 'string' && /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(s)
// Firestore returns map keys in a different order from local JSON.
const exact = (a,b) => a === b || Boolean(a && b && typeof a === 'object' &&
  typeof b === 'object' && Array.isArray(a) === Array.isArray(b) &&
  Object.keys(a).length === Object.keys(b).length &&
  Object.keys(a).every(k => Object.hasOwn(b,k) && exact(a[k],b[k])))

export function validateRow(row,owner,remote=false) {
  check(row?.schema === 1 && row.owner === owner && uuid(row.id) && uuid(row.visit) &&
    (row.base === null || (uuid(row.base) && row.base !== row.id)) &&
    typeof row.pending === 'boolean' && typeof row.confirmed === 'boolean' &&
    (row.pending ? !remote : row.confirmed) && Object.keys(row).length === 8 &&
    row.world?.schema === 2 && !Array.isArray(row.world.hero))
  restore(row.world)
  return row
}

// Access is read in the same transaction as the world. Every accepted operation
// is retained under its own immutable id, including the previous good snapshot.
export function accountRepository(options) {
  check(options.db.app.options.projectId === 'demo-emberwatch')
  return repository(options)
}

export function tabletRepository(options) {
  check(options.db.app.options.projectId === 'barneshome-3dfbb')
  return repository(options)
}

function repository({db, familyId, childId, enrollment, capability, authorize, allowed}) {
  check([familyId,childId].every(value => typeof value === 'string' && /^[\w-]+$/.test(value)))
  const owner = familyId+'/'+childId+'/valley'
  const head = doc(db,'families',familyId,'emberwatchWorlds',childId)
  const operation = op => doc(head,'operations',op)
  async function exchange(local, sync) {
    if (local) validateRow(local,owner)
    if (sync) check(local?.pending && local.confirmed)
    return runTransaction(db,async tx => {
      check(allowed())
      const opt = (await tx.get(enrollment)).data()
      const access = (await tx.get(capability)).data()
      check(allowed() && authorize(opt,access))
      const snapshot = await tx.get(head)
      const remote = snapshot.exists() ? validateRow(snapshot.data(),owner,true) : null
      if (remote) {
        check(exact((await tx.get(operation(remote.id))).data(),remote))
        if (remote.base) {
          const previous = validateRow((await tx.get(operation(remote.base))).data(),owner,true)
          check(previous.id === remote.base && previous.base !== remote.id)
        }
      }
      check(remote || !local || (local.pending && local.base === null))
      if (!local) return {remote}
      const prior = (await tx.get(operation(local.id))).data()
      const accepted = {...local,pending:false,confirmed:true}
      if (prior) {
        check(remote && exact(prior,accepted) && local.confirmed)
        return {remote,accepted:true}
      }
      check(local.pending && local.id !== remote?.id)
      if (local.base) {
        const base = validateRow((await tx.get(operation(local.base))).data(),owner,true)
        check(base.id === local.base)
      }
      if (!sync || local.base !== (remote?.id ?? null)) return {remote}
      check(allowed())
      tx.set(operation(local.id),accepted)
      tx.set(head,accepted)
      return {remote:accepted,accepted:true}
    },{maxAttempts:3})
  }
  return {owner,accountKey:head.path,exchange}
}

export function accountStore({repository,allowed,storage,fault=()=>null}) {
  const {owner,accountKey,exchange} = repository
  const key = 'emberwatch:account:' + owner
  function read() {
    check(allowed() && fault() !== 'read')
    const raw = storage().getItem(key)
    if (raw === null) return null
    check(raw.length < 16384)
    return validateRow(JSON.parse(raw),owner)
  }
  function replace(before,next) {
    if (!exact(read(),before)) throw Error('stale')
    check(fault() !== 'write')
    storage().setItem(key,JSON.stringify(validateRow(next,owner)))
    return next
  }
  function pending(world,visit,base) {
    return {schema:1,owner,id:id(),visit,base,world:restore(world),pending:true,confirmed:false}
  }
  async function inspect(action,view) {
    let local = read()
    const sync = action === 'sync' || action === 'leave'
    if (action === 'sync') {
      check(local?.pending && exact(local,view.local))
      if (!local.confirmed) local = replace(local,{...local,confirmed:true})
    }
    const send = sync && local?.pending && local.confirmed
    let result
    try {
      if (fault() === 'offline') throw Object.assign(Error('Offline'),{code:'unavailable'})
      result = await exchange(local,Boolean(send))
    } catch (err) {
      const transient = ['unavailable','deadline-exceeded','aborted'].includes(err.code)
      if (transient && send && allowed() && exact(local,read())) return {local,offline:true}
      throw err
    }
    check(allowed() && exact(local,read()))
    if (send && fault() === 'lost') return {local,offline:true}
    if (local?.pending && !result?.accepted) {
      const remote = result?.remote
      return {local,remote,conflict:local.base !== (remote?.id ?? null)}
    }
    const remote = result.remote
    if (remote && !exact(local,remote)) replace(local,remote)
    return {local:remote}
  }
  async function resolve(view,useLocal) {
    const observed = await inspect()
    check(observed.conflict && exact(view,observed) && view.remote)
    const {local,remote} = observed
    storage().setItem(key+':archive:'+id(),JSON.stringify(useLocal ? remote : local))
    if (!useLocal) return {local:replace(local,remote)}
    const copy = replace(local,pending(local.world,id(),remote.id))
    return inspect('sync',{local:copy})
  }
  function open(view) {
    check(!view.conflict && !view.offline && !(view.local?.confirmed && view.local.pending))
    const visit = id()
    let row = view.local, retired=false
    const world = row?.world ?? morning()
    function save(candidate) {
      if (retired || !exact(row,read())) throw Error('stale')
      if (row && exact(row.world,candidate)) return
      check(!row?.pending || !row.confirmed)
      row = replace(row,pending(candidate,visit,row?.pending ? row.base : row?.id ?? null))
    }
    save(world)
    // The outing freezes input and the valley clock across this exchange.
    // A lost reply leaves the exact confirmed operation available for Retry.
    async function milestone() {
      if(retired)throw Error('stale')
      const sent = row
      if (!sent.pending) return true
      if(!sent.confirmed)row=replace(sent,{...sent,confirmed:true})
      const result = await inspect('sync',{local:row})
      if (result.conflict || result.local?.id!==sent.id) {
        retired=true
        throw Error('stale')
      }
      row = result.local
      return !row.pending
    }
    return {world,save,visit,milestone,confirm(){
      if (row.pending) row = replace(row,{...row,confirmed:true})
    }}
  }
  return {key,accountKey,account:true,inspect,resolve,open}
}
