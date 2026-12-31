import {expect,it} from 'vitest'
import {morning} from './rules.js'
import {restore} from './store.js'
import {river} from './outing.js'
import {crossing,validCrossing} from './crossing.js'
import {rehearsal} from './crossingDock.js'
import {orders,playTurn} from './practiceTrip.js'
import {planCourier} from './courier.js'
import {decision} from './dockRules.js'

const pip={below:2,shadow:'watch',fog:'fetch'}
const rule={fetch:true,empty:true,bring:true}
const boat=crossing('Foggy Finish','.S.G',pip,rule)
const world={...morning(),river:{...river(),steps:3,beacon:true,route:'fog',mile:5,dock:true}}
const withBoat=c=>({...world,river:{...world.river,crossing:c}})
it('keeps old villages unchanged and rejects malformed, incomplete or misplaced cards',()=>{
  expect(restore(world)).toStrictEqual(world)
  expect(restore(withBoat(boat))).toStrictEqual(withBoat(boat))
  for(const patch of [{name:''},{name:'  A'},{name:'x'.repeat(25)},{name:'\u202e'},{name:'\u200b'},
    {sky:'S..S'},{sky:'G.S'},{sky:1},{pip:{...pip,below:4}},{pip:{...pip,night:1}},
    {pip:{...pip,shadow:'bring'}},{courier:{}},{courier:{...rule,bring:2}},
    {courier:{...rule,empty:false,fetch:false}},{frames:[]}]){
    const invalid={...boat,...patch}
    expect(validCrossing(invalid)).toBe(false)
    expect(()=>restore(withBoat(invalid))).toThrow()
  }
  expect(()=>restore({...morning(),river:{...river(),crossing:boat}})).toThrow()
})
it('plays hand and unfinished creations, detaches both programs and skips the live night',()=>{
  const p={...pip,night:2}, c={...rule}
  const mine=crossing(boat.name,boat.sky,p,c)
  p.fog='watch'
  c.bring=false
  expect(mine).toEqual(boat)
  expect(rehearsal(mine)).toMatch(/Both/)
  expect(rehearsal({...mine,pip:{...pip,fog:'watch'}})).toMatch(/Turn 4 · Lamp went out/)
  const hand=crossing('Mine','G.S.',pip,null)
  expect(rehearsal(restore(withBoat(hand)).river.crossing)).toMatch(/By hand/)
  const stuck=crossing('Try','G.S.',pip,{fetch:true,bring:false})
  expect(rehearsal(restore(withBoat(stuck)).river.crossing)).toMatch(/Turn 1 · Pip needs/)
})
it('replays every weather order and all six courier choices without touching the village',()=>{
  expect(new Set(orders).size).toBe(12)
  let wins=0
  for(const sky of orders)for(const mask of [1,2,3])for(const bring of [true,false]){
    const x=crossing('Mine',sky,pip,{fetch:!!(mask&1),empty:!!(mask&2),bring})
    const g=withBoat(x)
    const previous=structuredClone(g)
    const result=rehearsal(restore(g).river.crossing)
    if(result.startsWith('Both'))wins++
    expect(result).toBe(rehearsal(x))
    expect(g).toStrictEqual(previous)
  }
  expect(wins).toBeGreaterThan(0)
  expect(wins).toBeLessThan(72)
})
it('a final hand rescue does not prove the recorded instructions work',()=>{
  const x=crossing('Try','S.G.',pip,{empty:true,bring:true})
  let s={fuel:2,shelf:false,guided:0,moves:0}
  for(const sky of x.sky){
    const job=planCourier(x.courier,decision(s.fuel,sky,pip),s.shelf,2-s.guided)
    s=playTurn(s,sky,pip,s.moves===3?false:job.bring,2)
  }
  expect(s.guided).toBe(2)
  expect(rehearsal(x)).toMatch(/1 still waiting/)
  expect(rehearsal({...x,courier:{...x.courier,empty:false,fetch:true}})).toMatch(/Both/)
})
