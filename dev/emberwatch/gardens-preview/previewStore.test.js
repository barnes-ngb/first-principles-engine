import { beforeEach, describe, expect, it, vi } from 'vitest'
import { applyGarden, starter, undoGarden } from '../gardens'
import { morning } from '../rules'
import { key, openPreview, readPreview } from './previewStore'

beforeEach(()=>localStorage.clear())

describe('standalone tablet preview',()=>{
  it('starts only on explicit open and keeps garden and Undo through reloads',()=>{
    localStorage.setItem('unrelated','private')
    expect(readPreview(localStorage)).toBeNull()
    const first = openPreview(localStorage)
    expect(first.world).toMatchObject({phase:'day',started:false,gate:true,seen:true,bell:'post',courier:'mailbox'})
    first.save(applyGarden(first.world,starter))
    const next = openPreview(localStorage)
    expect(next.world).toMatchObject({garden:starter,undoGarden:null})
    next.save(undoGarden(next.world))
    expect(readPreview(localStorage).world).toStrictEqual(first.world)
    expect(localStorage.getItem('unrelated')).toBe('private')
  })

  it('keeps the previous checkpoint on failure and retries exactly',()=>{
    const storage = {getItem:k=>localStorage.getItem(k),setItem:vi.fn((k,v)=>localStorage.setItem(k,v))}
    const first = openPreview(storage)
    const candidate = applyGarden(first.world,starter)
    storage.setItem.mockImplementationOnce(()=>{throw Error('Quota')})
    expect(()=>first.save(candidate)).toThrow('Quota')
    expect(readPreview(storage).world).toStrictEqual(first.world)
    first.save(candidate)
    expect(readPreview(storage).world).toStrictEqual(candidate)
  })

  it('preserves old bytes on open and rejects stale visits and missing checkpoints',()=>{
    const raw = JSON.stringify({...morning(),schema:1},null,2)
    localStorage.setItem(key,raw)
    const old = openPreview(localStorage)
    old.save(old.world)
    expect(localStorage.getItem(key)).toBe(raw)
    const other = openPreview(localStorage)
    other.save({...other.world,day:2})
    expect(()=>old.save(old.world)).toThrow('stale')
    expect(readPreview(localStorage).world.day).toBe(2)
    localStorage.removeItem(key)
    expect(()=>openPreview(localStorage)).toThrow()
    localStorage.clear()
    expect(()=>openPreview(localStorage,true)).toThrow()
    expect(localStorage.getItem(key)).toBeNull()
  })

  it.each(['bad','null',JSON.stringify({...morning(),schema:3}),JSON.stringify({...morning(),unknown:true})])(
    'never replaces an invalid save %s',raw=>{
      localStorage.setItem(key,raw)
      expect(()=>openPreview(localStorage)).toThrow()
      expect(localStorage.getItem(key)).toBe(raw)
    })
})
