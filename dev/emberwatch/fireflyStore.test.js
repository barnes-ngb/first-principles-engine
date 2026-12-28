import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { example, traceTrail } from './firefly'
import { fireflySlot } from './fireflyStore'
import { starter } from './gardens'

const scope={familyId:'demo',childId:'child'}
const owner='demo/child'
const key='emberwatch:firefly:v1:'+owner
const garden={stamp:'sun',then:'tower',else:'tower'}
const edited=['moon','flash','flash','home']
const slot=()=>fireflySlot(scope,()=>true)
const lock=vi.fn()

beforeEach(()=>{
  localStorage.clear()
  lock.mockReset().mockImplementation(async (_key,_options,work)=>work({}))
  vi.stubGlobal('navigator',{locks:{request:lock}})
})
afterEach(()=>{
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('one Firefly game per browser and profile',()=>{
  it('reads without writing, freezes tested inputs and recomputes the answer with the saved layout',async()=>{
    const a=slot()
    expect(a.load()).toBeNull()
    expect(localStorage.length).toBe(0)
    const draft=[...example], layout={...garden}
    const pending=a.keep(draft,layout)
    draft.pop()
    layout.else='bridge'
    const row=await pending
    expect(row).toEqual({owner,schema:1,revision:expect.any(String),program:example,garden})
    expect(lock).toHaveBeenCalledWith(key,{ifAvailable:true},expect.any(Function))
    expect(localStorage.length).toBe(1)
    const reloaded=slot().load()
    expect(reloaded).toStrictEqual(row)
    expect(traceTrail(reloaded.program,reloaded.garden).flashes).toEqual(['tower','home'])
    expect(traceTrail(reloaded.program,starter).flashes).toEqual(['bridge','home'])
  })

  it('leaves sibling and family slots separate and rejects a copied record',async()=>{
    const a=slot()
    a.load()
    await a.keep(example,starter)
    const original=localStorage.getItem(key)
    for(const other of [{...scope,familyId:'elsewhere'},{...scope,childId:'sibling'}]){
      const b=fireflySlot(other,()=>true)
      expect(b.load()).toBeNull()
      await b.keep(edited,garden)
      expect(localStorage.getItem(key)).toBe(original)
      localStorage.setItem(key,JSON.stringify(b.load()))
      expect(()=>slot().load()).toThrow()
      localStorage.setItem(key,original)
    }
  })

  it('never replaces unknown, corrupt or unplayable data',async()=>{
    const row={schema:1,owner,revision:crypto.randomUUID(),program:example,garden}
    for(const bad of ['{','null',' '.repeat(2100),...[
      {schema:2},{revision:'old'},{answer:['home']},{garden:null},{garden:{...garden,color:'red'}},
      {garden:{...garden,then:'home'}},{program:['moon']},{program:[]},{program:[...example,'flash']},
      {program:['jump','flash']},{program:'flash'},{program:['flash',null]},
    ].map(patch=>JSON.stringify({...row,...patch}))]) {
      const a=slot()
      localStorage.setItem(key,bad)
      expect(()=>a.load()).toThrow()
      await expect(a.keep(example,starter)).rejects.toThrow()
      expect(localStorage.getItem(key)).toBe(bad)
    }
  })

  it('protects a game when a tab is stale, including a change back to the same program',async()=>{
    const a=slot(), b=slot()
    a.load()
    b.load()
    await a.keep(example,starter)
    await expect(b.keep(edited,garden)).rejects.toThrow('stale')
    const earlier=b.load()
    await a.keep(edited,garden)
    const latest=await a.keep(example,starter)
    expect(latest.revision).not.toBe(earlier.revision)
    await expect(b.keep(edited,starter)).rejects.toThrow('stale')
    expect(b.load()).toEqual(latest)
    localStorage.removeItem(key)
    await expect(b.keep(example,starter)).rejects.toThrow('stale')
    expect(localStorage.getItem(key)).toBeNull()
  })

  it('retries lock and write failures, preserves the original and never assumes a dropped write worked',async()=>{
    const a=slot()
    a.load()
    const original=await a.keep(example,starter)
    lock.mockImplementationOnce(async (_key,_options,work)=>work(null))
    await expect(a.keep(edited,garden)).rejects.toThrow('Busy')
    const put=vi.spyOn(Storage.prototype,'setItem')
    put.mockImplementationOnce(()=>{throw Error('Full')})
    await expect(a.keep(edited,garden)).rejects.toThrow('Full')
    put.mockImplementationOnce(()=>{})
    await expect(a.keep(edited,garden)).rejects.toThrow('Write failed')
    expect(slot().load()).toEqual(original)
    await a.keep(edited,garden)
    expect(slot().load()).toMatchObject({program:edited,garden})
  })

  it('rechecks authorization under the lock and after a blocked read',async()=>{
    let active=true
    const a=fireflySlot(scope,()=>active)
    vi.spyOn(Storage.prototype,'getItem').mockImplementationOnce(()=>{throw Error('Denied')})
    expect(()=>a.load()).toThrow('Denied')
    expect(a.load()).toBeNull()
    lock.mockImplementationOnce(async (_key,_options,work)=>{
      active=false
      return work({})
    })
    await expect(a.keep(example,starter)).rejects.toThrow('Closed visit')
    expect(()=>a.load()).toThrow('Closed visit')
    expect(localStorage.length).toBe(0)
  })
})
