import {expect,it} from 'vitest'
import {morning} from './rules.js'
import {restore} from './store.js'
import {path} from './trail.js'
import {river} from './outing.js'
import {bank} from './trailBank.js'
import {sites,relocate,crewTurn} from './trailCrew.js'
import {posts,water,quay,logs} from './trailIsland.js'

it('walks to both towers, both lenses and the beach logs from the ferry and back',()=>{
  for(const n of [logs,...posts.flatMap(p=>[p.n,p.lens])]){
    expect(path(quay,n,water).length).toBeGreaterThan(0)
    expect(path(n,quay,water).length).toBeGreaterThan(0)
  }
})
it('keeps seaside deliveries after mainland moves and requires supplies and the right lens',()=>{
  const g={...morning(),river:river(),trail:{lookout:true,beacon:true,stars:7,
    bank:bank(),crew:{plan:null,lights:[],paused:false}}}
  const t=g.trail
  expect(sites(t)).toEqual([33])
  t.crew.plan={to:60,keep:2,load:1}
  expect(()=>restore(g)).toThrow()
  t.isle={glass:0,lit:0}
  expect(restore(g)).toEqual(g)
  for(const p of posts){
    t.crew.plan={to:p.id,keep:2,load:1}
    t.isle.lit|=p.bit
    expect(()=>restore(g)).toThrow()
    crewTurn(t)
    crewTurn(t)
    expect(()=>restore(g)).toThrow()
    t.isle.glass|=p.bit
    relocate(t,1,null)
    expect(restore(g)).toEqual(g)
  }
  expect(t.crew.lights).toEqual([60,61])
  expect(t.bank.wood).toBe(0)
})
