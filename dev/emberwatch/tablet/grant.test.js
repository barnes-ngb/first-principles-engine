import { createHash, webcrypto } from 'node:crypto'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { deviceKey, normalize, unlock } from './grant'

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
      update:(ref,patch)=>writes.set(ref.path,{...records.get(ref.path),...patch}),
      set:(ref,value)=>writes.set(ref.path,structuredClone(value)),
    })
    for (const [key,value] of writes) records.set(key,value)
    return result
  },
}))

const db = {app:{options:{projectId:'barneshome-3dfbb'}}}
const grant = 'families/f/settings/emberwatchTrial'
const opt = 'families/f/settings/buildStudio_a'
const code = 'ABCDEFGHJKLMNPQRSTUVWXYZ23'
const hash = value=>createHash('sha256').update(value).digest('hex')
const open = (value,uid='f')=>unlock(db,uid,()=>true,value)
const patch = changes=>records.set(grant,{...records.get(grant),...changes})

beforeEach(()=>{
  vi.useFakeTimers()
  vi.stubGlobal('crypto',webcrypto)
  vi.stubGlobal('navigator',{locks:{request:(_,fn)=>fn()}})
  localStorage.clear()
  records.clear()
  records.set(grant,{
    schema:1,familyId:'f',childId:'a',enabled:true,
    expiresAtMs:Date.now()+60000,codeHash:hash(code),deviceHash:null,
  })
  records.set(opt,{enabled:true,childId:'a'})
})
afterEach(()=>{
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

it('normalizes the printed alphabet and rejects ambiguous characters',()=>{
  expect(normalize('  abc-def ghjklmnpqrstuvwxyz23 ')).toBe(code)
  for (const value of [code+'2',code.slice(1),'O'+code.slice(1),'1'+code.slice(1)])
    expect(()=>normalize(value)).toThrow()
})

it('requires a new code and a matching family, burns the code and reopens only with the secret',async()=>{
  expect(await open()).toBeNull()
  await expect(open(code,'other')).rejects.toThrow()
  await expect(open('Z'+code.slice(1))).rejects.toThrow()
  expect(records.get(grant).codeHash).toBe(hash(code))
  const first = await open(code)
  const secret = localStorage.getItem(deviceKey('f'))
  expect(records.get(grant)).toMatchObject({codeHash:null,deviceHash:hash(secret)})
  expect((await open()).scope).toEqual({familyId:'f',childId:'a'})
  localStorage.clear()
  expect(first.allowed()).toBe(false)
  await expect(open(code)).rejects.toThrow()
  expect(await open()).toBeNull()
  localStorage.setItem(deviceKey('f'),secret)
  expect((await open()).allowed()).toBe(true)
})

it.each([
  {enabled:false},{childId:'b'},{childId:'../x'},{familyId:'g'},{expiresAtMs:0},
  {expiresAtMs:'later'},{schema:2},{extra:true},{deviceHash:'already used'},
])('refuses malformed or closed grant %o before pairing',async change=>{
  patch(change)
  await expect(open(code)).rejects.toThrow()
  expect(records.get(grant).codeHash).toBe(hash(code))
})

it.each(['revoke','sibling','device','expiry','opt-out','opt-mismatch','reissue'])(
  'revalidates before saving and preserves the last received snapshot on %s',async reason=>{
    const {store} = await open(code)
    const first = store.open(await store.inspect())
    first.confirm()
    const saved = await store.inspect('leave')
    const next = store.open(saved)
    next.save({...next.world,wood:1,taken:1})
    next.confirm()
    if (reason==='revoke') patch({enabled:false})
    if (reason==='sibling') patch({childId:'b'})
    if (reason==='device') patch({deviceHash:hash('some other tablet')})
    if (reason==='expiry') vi.advanceTimersByTime(60000)
    if (reason==='opt-out') records.delete(opt)
    if (reason==='opt-mismatch') records.set(opt,{enabled:true,childId:'b'})
    if (reason==='reissue') patch({expiresAtMs:Date.now()+61000})
    await expect(store.inspect('leave')).rejects.toThrow()
    expect(records.get(store.accountKey)).toEqual(saved.local)
    expect(JSON.parse(localStorage.getItem(store.key)).pending).toBe(true)
  },
)
