import {beforeEach, describe, expect, it} from 'vitest'
import {encounter, morning} from './rules'
import {createVillageStore, restore} from './store'

let allowed, fault
const fixture = (device='1',owner='a') => createVillageStore({
  owner, device, allowed:()=>allowed, fault:()=>fault, storage:()=>localStorage,
})
beforeEach(()=>{
  localStorage.clear()
  allowed=true
  fault='none'
})

describe('the same night in practice and ordinary play',()=>{
  it('fires once, using the active setting through retreat',()=>{
    const g={...morning(),phase:'night',seen:true,bell:'post',activeBell:'pine',clock:3}
    expect(encounter(g,2.9).ring).toBe(true)
    expect(encounter(restore({...g,clock:3.6}),3).ring).toBe(false)
    expect(encounter({...g,clock:4.5},4.3).outcome).toBe('rang')
    expect(encounter({...g,activeBell:'post',clock:8},7.95).ring).toBe(true)
  })
  it('preserves older nights already underway and rejects unknown choices',()=>{
    const old={...morning(),schema:1,seen:true,phase:'night',clock:16}
    delete old.invested
    const migrated=restore(old)
    expect(migrated.bell).toBe('post')
    expect(old.bell).toBeUndefined()
    expect(encounter({...migrated,clock:17},16).outcome).toBe('out')
    expect(encounter({...migrated,gate:true,clock:17},16).outcome).toBe('held')
    for (const invalid of [{schema:3},{price:4},{wood:-1},{activeBell:'remote'},{hero:{x:30,y:800}}]) {
      expect(()=>restore({...old,...invalid})).toThrow()
    }
  })
})

describe('synthetic account and local progress',()=>{
  it('keeps failed Apply out of the saved world, accepts retry only for the exact visit',()=>{
    const store=fixture()
    const first=store.open(store.inspect())
    const before=localStorage.getItem(store.key)
    const change={...first.world,price:3}
    fault='write'
    expect(()=>first.save(change)).toThrow()
    expect(localStorage.getItem(store.key)).toBe(before)
    fault='none'
    first.save(change)
    const second=store.open(store.inspect())
    expect(second.visit).not.toBe(first.visit)
    expect(second.world.price).toBe(3)
    expect(()=>first.save(first.world)).toThrow('stale')
    allowed=false
    expect(()=>second.save(change)).toThrow('Retired')
  })
  it('refuses malformed, future, missing account and foreign records without replacement',()=>{
    const store=fixture()
    store.open(store.inspect())
    const saved=store.inspect().local
    for(const row of ['{',JSON.stringify({...saved,owner:'b'}),JSON.stringify({...saved,world:{...saved.world,schema:99}})]) {
      localStorage.setItem(store.key,row)
      expect(()=>store.inspect()).toThrow()
      expect(localStorage.getItem(store.key)).toBe(row)
    }
    localStorage.setItem(store.key,JSON.stringify(saved))
    store.open(store.inspect()).save({...morning(),wood:1})
    localStorage.removeItem(store.accountKey)
    expect(()=>store.inspect()).toThrow()
    expect(localStorage.getItem(store.accountKey)).toBeNull()
    expect(fixture('1','b').inspect().local).toBeNull()
  })
  it('recognizes accepted data after another device advanced and rejects altered retries',()=>{
    const a=fixture(), b=fixture('2')
    a.open(a.inspect())
    fault='lost'
    const lost=a.inspect().local
    expect(lost.pending).toBe(true)
    fault='none'
    b.open(b.inspect()).save({...morning(),day:2})
    b.inspect()
    localStorage.setItem(a.key,JSON.stringify({...lost,world:{...lost.world,wood:7}}))
    expect(()=>a.inspect()).toThrow()
    localStorage.setItem(a.key,JSON.stringify(lost))
    expect(a.inspect().local.world.day).toBe(2)
  })
  it('continues offline after a lost reply with no additional spend',()=>{
    const a=fixture()
    a.open(a.inspect()).save({...morning(),gate:true,invested:2})
    fault='lost'
    a.inspect()
    fault='offline'
    const resumed=a.open(a.inspect())
    resumed.save({...resumed.world,price:3})
    fault='none'
    expect(a.inspect().local.world).toMatchObject({gate:true,invested:2,price:3,wood:0})
  })
  it.each([true,false])('retains both divergent copies until explicit choice %s',useLocal=>{
    const a=fixture(),b=fixture('2')
    a.open(a.inspect())
    a.inspect()
    const second=b.open(b.inspect())
    const first=a.open(a.inspect())
    second.save({...morning(),price:3})
    b.inspect()
    first.save({...morning(),day:2})
    const conflict=a.inspect()
    expect(conflict.conflict).toBe(true)
    expect(a.resolve(conflict,useLocal).local.world.day).toBe(useLocal?2:1)
    const archived=Object.keys(localStorage).find(k=>k.startsWith(a.key+':archive:'))
    expect(JSON.parse(localStorage.getItem(archived)).world.day).toBe(useLocal?1:2)
    expect(()=>a.resolve(conflict,useLocal)).toThrow()
  })
})
