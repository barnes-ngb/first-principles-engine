import {it,expect} from 'vitest'
import {morning} from './rules.js'
import {river} from './outing.js'
import {restore} from './store.js'
import {startTrail,trailSummary,path} from './trail.js'
import {bank,land,barriers,planBuild,validBank,parts} from './trailBank.js'

const empty=bank()
const world=()=>({...morning(),river:river(),trail:{...startTrail(),stars:7,beacon:true,lookout:true,bank:bank()}})
const build=(b,piece,to,from=null)=>planBuild(b,40,{piece,to,from})
it('preserves a free detour, access and valid placement',()=>{
  const g=world()
  expect(restore(g)).toEqual(g)
  expect(path(40,38,barriers(empty,false))).toContain(land.stones)
  expect(path(40,38,barriers(empty,true))).toContain(land.bridge)
  for(const piece of Object.keys(parts)){
    const b={...empty,wood:5}
    for(const n of [14,34,23,38,-1,60])expect(build(b,piece,n).error).toBeTruthy()
    const {next}=build(b,piece,15)
    if(piece==='W'||piece==='S'){expect(next).toBeUndefined();continue}
    expect(next.wood).toBe(5)
  }
  const b={...empty,wood:3}
  const withShed=build(b,'S',18).next
  const moved=build(withShed,'S',27,18).next
  expect(moved.wood).toBe(1)
  expect(moved.lots[18]).toBe('.')
  expect(build(moved,'S',10).error).toBeTruthy()
  expect(build(moved,'W',27).error).toBeTruthy()
  expect(build(moved,'W',40).error).toBeTruthy()
  expect(validBank(moved)).toBe(true)
  expect(trailSummary({...g.trail,bank:withShed},true)).not.toBe(trailSummary({...g.trail,bank:moved},true))
})
it('keeps an open neighbour for each wall, including in corners',()=>{
  const first=build({...empty,wood:5},'W',0).next
  const pair=build(first,'W',1).next
  expect(build(pair,'W',10).error).toBeTruthy()
  expect(validBank({...pair,lots:'.'+pair.lots.slice(1)})).toBe(true)
})
it('never admits a corrupted meadow',()=>{
  const g=world()
  for(const b of [null,[],{...empty,wood:6},{...empty,wood:-1},{...empty,lots:'W'.repeat(60)},{...empty,lots:'...'},{...empty,x:1}]){
    g.trail.bank=b
    expect(()=>restore(g)).toThrow()
  }
})
