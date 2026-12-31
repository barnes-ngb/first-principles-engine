import { beforeEach, describe, expect, it, vi } from 'vitest'
import { accountRepository, accountStore } from './accountStore'
import { applyPlan, beginNight, finishNight, morning } from './rules'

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
  it.each([null,{stamp:'sun',then:'bridge',else:'tower'}])('preserves garden and Undo %j in non-editor actions and receipts',async undoGarden=>{
    const a = device(), b = device(sessionStorage)
    const original = {...morning(2,3),seen:true,bell:'post',courier:'mailbox',ruleRevision:2,
      garden:{stamp:'moon',then:'tower',else:'tower'},undoGarden}
    const seed = a.open(await a.inspect())
    seed.save(original)
    seed.confirm()
    const first = (await a.inspect('leave')).local
    const receipt = a.accountKey+'/operations/'+first.id
    const visit = b.open(await b.inspect())
    expect(visit.world).toStrictEqual(original)
    expect(await b.inspect()).toStrictEqual({local:first})
    const next = applyPlan(visit.world,{bell:'pine',shine:'pine'})
    beginNight(next)
    finishNight(next,'rang',false)
    visit.save(next)
    visit.confirm()
    fault='lost'
    const pending = await b.inspect('leave')
    fault='none'
    const synced = (await b.inspect('sync',pending)).local
    expect(synced.world).toMatchObject({garden:original.garden,undoGarden,activeBell:'pine'})
    expect(synced.base).toBe(first.id)
    expect(records.get(receipt)).toStrictEqual(first)
    expect(records.get(a.accountKey+'/operations/'+synced.id)).toStrictEqual(synced)
    expect(a.open(await a.inspect()).world).toStrictEqual(next)
    const corrupt = structuredClone(first)
    corrupt.world.garden.then='unknown'
    records.set(receipt,corrupt)
    await expect(a.inspect()).rejects.toThrow()
    expect(records.get(a.accountKey)).toStrictEqual(synced)
  })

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

it('retries an exact paired river milestone after a lost reply and protects newer work',async()=>{
  const {river,assign,takeLog,project}=await import('./outing')
  const a=device(), b=device(sessionStorage)
  const visit=a.open(await a.inspect())
  const g={...morning(),river:river()}
  g.river.tried=1
  assign(g.river,'wood',{target:3,repeat:true})
  takeLog(g)
  takeLog(g)
  takeLog(g)
  project(g,'bridge')
  visit.save(g)
  fault='lost'
  expect(await visit.milestone()).toBe(false)
  const id=records.get(a.accountKey).id
  expect(()=>visit.save(morning())).toThrow()
  fault='none'
  expect(await visit.milestone()).toBe(true)
  expect(records.get(a.accountKey).id).toBe(id)
  const other=b.open(await b.inspect())
  expect(other.world).toEqual(g)
  takeLog(g)
  visit.save(g)
  await visit.milestone()
  other.save({...other.world,river:{...other.world.river,paused:true}})
  await expect(other.milestone()).rejects.toThrow()
  expect((await b.inspect()).conflict).toBe(true)
  expect(records.get(a.accountKey).world).toEqual(g)
})

it('reopens the tested dock forecast after lost sync, isolates children and protects a stale client',async()=>{
  const {river}=await import('./outing')
  const a=device(), b=device(sessionStorage)
  const old={...morning(),river:{...river(),beacon:true,steps:3,route:'fog',mile:5,dock:true}}
  const original=a.open(await a.inspect())
  original.save(old)
  expect(await original.milestone()).toBe(true)
  const stale=b.open(await b.inspect())
  const newer={...old,river:{...old.river,routine:{night:4,below:3,shadow:'watch'},
    previous:{night:1,below:1,shadow:''}}}
  original.save(newer)
  fault='lost'
  expect(await original.milestone()).toBe(false)
  const operation=records.get(a.accountKey)
  fault='none'
  expect(await original.milestone()).toBe(true)
  expect(records.get(a.accountKey)).toStrictEqual(operation)
  const sibling=accountStore({repository:accountRepository({...options,childId:'b'}),
    storage:()=>localStorage,allowed:options.allowed})
  expect((await sibling.inspect()).local).toBeNull()
  stale.save({...old,wood:1,taken:1})
  await expect(stale.milestone()).rejects.toThrow('stale')
  const conflict=await b.inspect()
  expect(conflict.conflict).toBe(true)
  const confirmed=await b.resolve(conflict,false)
  expect(b.open(confirmed).world).toStrictEqual(newer)
})

it('keeps two named programs and a single transfer across devices, lost reply and stale pre-trail save',async()=>{
  const {river}=await import('./outing')
  const {bank}=await import('./trailBank')
  const {crewTurn}=await import('./trailCrew')
  const a=device(), b=device(sessionStorage)
  const old={...morning(),river:river()}
  const original=a.open(await a.inspect())
  original.save(old)
  expect(await original.milestone()).toBe(true)
  const stale=b.open(await b.inspect())
  const book=[{name:'Camp',rule:{to:33,keep:3,load:2}},{name:'Store',rule:{to:18,keep:3,load:2}}]
  const trail={lookout:true,beacon:true,stars:7,book,
    bank:{lots:bank().lots.replace(/^(.{18})./,'$1S'),wood:2},
    crew:{plan:{...book[1].rule},lights:[],paused:false}}
  original.save({...old,trail})
  expect(await original.milestone()).toBe(true)
  crewTurn(trail)
  const next={...old,trail}
  original.save(next)
  fault='lost'
  expect(await original.milestone()).toBe(false)
  const operation=records.get(a.accountKey)
  fault='none'
  expect(await original.milestone()).toBe(true)
  expect(records.get(a.accountKey)).toStrictEqual(operation)
  expect(operation.world.trail.bank.wood).toBe(0)
  const sibling=accountStore({repository:accountRepository({...options,childId:'b'}),
    storage:()=>localStorage,allowed:options.allowed})
  expect((await sibling.inspect()).local).toBeNull()
  stale.save({...old,wood:1,taken:1})
  await expect(stale.milestone()).rejects.toThrow('stale')
  const conflict=await b.inspect()
  expect(conflict.conflict).toBe(true)
  const confirmed=await b.resolve(conflict,false)
  expect(b.open(confirmed).world).toStrictEqual(next)
})

it('keeps a single crossing across lost replies, two devices, stale edits and a sibling',async()=>{
  const {river}=await import('./outing')
  const {crossing}=await import('./crossing')
  const a=device(),b=device(sessionStorage)
  const old={...morning(),river:{...river(),beacon:true,steps:3,route:'fog',mile:5,dock:true,
    routine:{night:3,below:1,shadow:'watch'},previous:{night:1,below:2,shadow:''}}}
  const visit=a.open(await a.inspect())
  visit.save(old)
  expect(await visit.milestone()).toBe(true)
  const before=records.get(a.accountKey)
  const boat=crossing('Sun','S.G.',{below:2,shadow:'watch',fog:'fetch'},{fetch:true,bring:true})
  const next={...old,river:{...old.river,crossing:boat}}
  visit.save(next)
  fault='lost'
  expect(await visit.milestone()).toBe(false)
  const accepted=records.get(a.accountKey)
  const size=records.size
  fault='none'
  expect(await visit.milestone()).toBe(true)
  expect(records.size).toBe(size)
  expect(records.get(a.accountKey)).toStrictEqual(accepted)
  expect(records.get(a.accountKey+'/operations/'+before.id).world).toStrictEqual(old)
  const second=b.open(await b.inspect())
  expect(second.world).toStrictEqual(next)
  const replacement={...next,river:{...next.river,crossing:{...boat,sky:'GS..',courier:null}}}
  second.save(replacement)
  expect(await second.milestone()).toBe(true)
  visit.save({...next,wood:1,taken:1})
  await expect(visit.milestone()).rejects.toThrow('stale')
  expect(records.get(a.accountKey+'/operations/'+accepted.id).world).toStrictEqual(next)
  const conflict=await a.inspect()
  expect(conflict.conflict).toBe(true)
  expect(a.open(await a.resolve(conflict,false)).world).toStrictEqual(replacement)
  const sibling=accountStore({repository:accountRepository({...options,childId:'b'}),
    storage:()=>localStorage,allowed:options.allowed})
  expect((await sibling.inspect()).local).toBeNull()
})

it('retires a river visit when another device advances after a lost milestone reply',async()=>{
  const a=device(),b=device(sessionStorage)
  const one=a.open(await a.inspect())
  fault='lost'
  expect(await one.milestone()).toBe(false)
  fault='none'
  const two=b.open(await b.inspect())
  two.save({...two.world,wood:1,taken:1})
  expect(await two.milestone()).toBe(true)
  await expect(one.milestone()).rejects.toThrow('stale')
  await expect(one.milestone()).rejects.toThrow('stale')
  expect(()=>one.save(morning())).toThrow('stale')
  expect((await a.inspect()).local.world.wood).toBe(1)
})
