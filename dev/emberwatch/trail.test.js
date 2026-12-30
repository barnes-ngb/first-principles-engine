import {describe,it,expect} from 'vitest'
import {morning} from './rules.js'
import {restore} from './store.js'
import {trailSummary,woods,path,startTrail,explore} from './trail.js'

describe('Whispering Woods',()=>{
  it('keeps the original village intact and only records reached discoveries',()=>{
    const g=morning()
    expect(restore(g)).toEqual(g)
    const t=g.trail=startTrail()
    expect(t.lookout).toBe(false)
    expect(trailSummary({...t,stars:1},true)).not.toBe(trailSummary({...t,stars:2},true))
    for(let n=0;n<60;n++)if(!woods.rocks.includes(n))expect(path(woods.home,n,new Set(woods.rocks))).not.toBeNull()
    let pos=woods.home
    for(const n of [...woods.stars,woods.lookout]){
      expect(path(pos,n,new Set(woods.rocks)).at(-1)).toBe(n)
      pos=n
      expect(explore(t,n)).toBeTruthy()
      expect(explore(t,n)).toBe('')
      expect(restore(g)).toEqual(g)
    }
    expect(t.stars).toBe(7)
    expect(t.lookout).toBe(true)
    t.beacon=true
    expect(restore(g)).toEqual(g)
  })
  it('rejects malformed saves, missing discoveries and blocked paths',()=>{
    for(const trail of [null,[],{...startTrail(),stars:-1},{...startTrail(),stars:8},
      {...startTrail(),beacon:true},{...startTrail(),lookout:1},{...startTrail(),fake:1}]){
      expect(()=>restore({...morning(),trail})).toThrow()
    }
    expect(path(0,9,new Set([1,10]))).toBeNull()
    expect(path(9,10,new Set())).toHaveLength(10)
  })
})
