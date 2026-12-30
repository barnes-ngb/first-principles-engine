import {expect,it} from 'vitest'
import {morning} from './rules.js'
import {restore} from './store.js'
import {startTrail} from './trail.js'
import {river} from './outing.js'
import {bank,land} from './trailBank.js'
import {testDelivery,crewTurn,relocate} from './trailCrew.js'

const make=()=>({...morning(),river:river(),trail:{...startTrail(),stars:7,lookout:true,beacon:true,
  bank:bank(),crew:{lights:[],plan:{to:land.pier,keep:2,load:2},paused:false}}})
it('shows the same outcome in the test and from an empty pack for every number pair',()=>{
  for(const keep of [1,2,3])for(const load of [1,2,3]){
    const g=make(), t=g.trail
    const p=t.crew.plan={to:land.pier,keep,load}
    expect(testDelivery(p).success).toBe(keep>=load)
    expect(t.bank.wood).toBe(0)
    for(let n=0;n<6;n++)crewTurn(t)
    expect(t.crew.lights).toEqual(keep>=load?[land.pier]:[])
    expect(t.bank.wood).toBe(keep>=load?0:keep)
    expect(g.wood).toBe(0)
  }
})
it('pauses at the last log, reloads and completes once even if the player helps',()=>{
  const g=make()
  crewTurn(g.trail)
  g.trail.crew.paused=true
  expect(crewTurn(g.trail)).toBe('')
  const t=restore(g).trail
  expect(t.bank.wood).toBe(1)
  t.bank.wood++
  t.crew.paused=false
  expect(crewTurn(t)).toMatch(/Delivered/)
  expect(crewTurn(t)).toBe('')
  expect(t.bank.wood).toBe(0)
  expect(t.crew.lights).toEqual([land.pier])
})
it('does not send logs to a removed destination',()=>{
  const g=make(),t=g.trail
  t.crew.plan.to=19
  expect(()=>restore(g)).toThrow()
  relocate(t,19,null)
  expect(crewTurn(t)).toBe('')
  expect(restore(g)).toEqual(g)
})
