import { beforeEach, describe, expect, it, vi } from 'vitest'
import { accountRepository, accountStore } from './accountStore'
import { morning } from './rules'

// Deterministic transaction double to test crash points. Access-control rules
// and the real SDK are checked separately in the two-browser emulator trial.
const records = vi.hoisted(()=>new Map())
vi.mock('firebase/firestore',()=>({
  doc:(db,...segments)=>({path:[db.path,...segments].filter(Boolean).join('/')}),
  async runTransaction(_,work) {
    const writes = new Map()
    const result = await work({
      get:async ref => ({
        data:()=>structuredClone(records.get(ref.path)),
        exists:()=>records.has(ref.path),
      }),
      set:(ref,value)=>writes.set(ref.path,structuredClone(value)),
    })
    for (const [key,value] of writes) records.set(key,value)
    return result
  },
}))

let fault, active
const options = {
  familyId:'family',childId:'a',db:{app:{options:{projectId:'demo-emberwatch'}}},
  enrollment:{path:'enrolled'},capability:{path:'enabled'},
  allowed:()=>active,authorize:(opt,access)=>opt === true && access === true,
}
function device(storage=localStorage) {
  return accountStore({
    repository:accountRepository(options),storage:()=>storage,
    fault:()=>fault,allowed:options.allowed,
  })
}
beforeEach(()=>{
  localStorage.clear()
  sessionStorage.clear()
  records.clear()
  records.set('enabled',true)
  records.set('enrolled',true)
  active=true
  fault='none'
})
async function play(store,wood=1) {
  const visit = store.open(await store.inspect())
  visit.save({...morning(),wood,taken:2**wood-1})
  visit.confirm()
}
describe('account continuity',()=>{
  it('keeps a schema 2 bell receipt untouched, then syncs a new plan through an exact retry',async()=>{
    const a=device()
    const visit=a.open(await a.inspect())
    const old={...morning(),seen:true,bell:'post',undoBell:'pine'}
    visit.save(old)
    visit.confirm()
    const before=await a.inspect('leave')
    const receipt=a.accountKey+'/operations/'+before.local.id

    const b=device(sessionStorage)
    const reopened=b.open(await b.inspect())
    expect(reopened.world).toStrictEqual(old)
    expect(await b.inspect()).toStrictEqual(before)

    const next={...old,bell:'pine',shine:'post',undoBell:'post',ruleRevision:1}
    fault='write'
    expect(()=>reopened.save(next)).toThrow()
    fault='none'
    expect(await b.inspect()).toStrictEqual(before)
    reopened.save(next)
    expect(records.get(a.accountKey)).toStrictEqual(before.local)
    reopened.confirm()
    fault='lost'
    const pending=await b.inspect('leave')
    expect(pending.local.pending).toBe(true)
    expect(pending.local.base).toBe(before.local.id)
    fault='none'
    const after=await b.inspect('sync',pending)
    expect(after.local).toStrictEqual({...pending.local,pending:false})
    expect(after.local.world).toStrictEqual(next)
    expect(records.get(receipt)).toStrictEqual(before.local)
    expect(await a.inspect()).toStrictEqual(after)
  })
  it('never sends a crash checkpoint without confirmation',async()=>{
    const a = device()
    a.open(await a.inspect())
    const saved = await device().inspect()
    expect(saved.local.confirmed).toBe(false)
    expect(records.has(a.accountKey)).toBe(false)
    await device().inspect('sync',saved)
    expect(records.get(a.accountKey).world).toEqual(morning())
  })
  it('reconciles a lost reply after another device has advanced',async()=>{
    const a = device(), b = device(sessionStorage)
    await play(a)
    fault='lost'
    const pending = await a.inspect('leave')
    expect(pending.local.pending).toBe(true)
    fault='none'
    await play(b,2)
    const newer = await b.inspect('leave')
    expect(newer.local.base).toBe(pending.local.id)
    expect(await device().inspect('sync',pending)).toEqual(newer)
    expect(records.size).toBe(5)
  })
  it('refuses a changed payload with an accepted id',async()=>{
    const a = device()
    await play(a)
    fault='lost'
    const {local} = await a.inspect('leave')
    local.world.hero.x++
    localStorage.setItem(a.key,JSON.stringify(local))
    fault='none'
    await expect(device().inspect()).rejects.toThrow()
    expect(records.get(a.accountKey).world.hero.x).toBe(morning().hero.x)
  })
  it.each([true,false])('retains both competing copies, choose device = %s',async useLocal=>{
    const a = device(), b = device(sessionStorage)
    await play(a)
    await play(b,2)
    await b.inspect('leave')
    const conflict = await a.inspect('leave')
    expect(conflict.conflict).toBe(true)
    const {local} = await a.resolve(conflict,useLocal)
    expect(local.world.wood).toBe(useLocal ? 1 : 2)
    const archive = Object.keys(localStorage).find(k=>k.includes(':archive:'))
    expect(JSON.parse(localStorage.getItem(archive)).world.wood).toBe(useLocal ? 2 : 1)
    expect((await b.inspect()).local).toEqual(local)
  })
  it.each(['enabled','enrolled'])('rejects revoked %s before writing and preserves an exact retry',async key=>{
    const a = device()
    await play(a)
    records.set(key,false)
    await expect(a.inspect('leave')).rejects.toThrow()
    const pending = {local:JSON.parse(localStorage.getItem(a.key))}
    expect(records.has(a.accountKey)).toBe(false)
    await expect(a.inspect()).rejects.toThrow()
    records.set(key,true)
    const saved = await device().inspect('sync',pending)
    expect(saved.local.id).toBe(pending.local.id)
    active=false
    await expect(a.inspect()).rejects.toThrow()
  })
  it('rejects foreign saves, missing heads and future versions',async()=>{
    const a=device()
    await play(a)
    const {local} = await a.inspect('leave')
    records.delete(a.accountKey)
    await expect(a.inspect()).rejects.toThrow()
    for (const patch of [{owner:'family/b/valley'},{schema:2},{world:{...morning(),schema:3}}]) {
      records.set(a.accountKey,{...local,...patch})
      await expect(device(sessionStorage).inspect()).rejects.toThrow()
    }
    expect(JSON.parse(localStorage.getItem(a.key))).toEqual(local)
  })
  it('keeps the confirmed operation through temporary unavailability',async()=>{
    const a = device()
    await play(a)
    fault='offline'
    const pending = await a.inspect('leave')
    expect(pending.offline).toBe(true)
    fault='none'
    expect((await device().inspect('sync',pending)).local.id).toBe(pending.local.id)
  })
  it('refuses a non-demo project',()=>{
    expect(()=>accountRepository({...options,db:{app:{options:{projectId:'other'}}}})).toThrow()
  })
})
