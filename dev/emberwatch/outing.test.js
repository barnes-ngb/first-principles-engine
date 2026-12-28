import {afterEach,expect,it,vi} from 'vitest'
import {restore} from './store'
import {morning} from './rules'
import {assign, crossings, finishStock, gather, lampHint, lamps, lights, project, river, runPip, switches, takeLog} from './outing'
import {openRiver} from './outingScreen'

const world=()=>({...morning(),river:river()})
it('keeps both older formats free of river fields and refuses unknown plans',()=>{
  for(const schema of [1,2])expect(restore({...morning(),schema})).toEqual(morning())
  const old={...morning(),seen:true,courier:'mailbox',bell:'pine',shine:'post'}
  const next={...old,river:river()}
  expect(restore(next)).toEqual(next)
  expect(restore(old)).toEqual(old)
  for(const patch of [{steps:4},{active:'wood'},{dock:true},{plans:{other:{}}},{tried:1,plans:{wood:{target:9,repeat:true}}},{future:1}]){
    expect(()=>restore({...next,river:{...next.river,...patch}})).toThrow()
  }
})

it.each([true,false])('spends only real logs and checks the current stock · repeat %s',repeat=>{
  const g=world()
  g.river.tried=1
  assign(g.river,'wood',{target:3,repeat})
  gather(g)
  gather(g)
  takeLog(g)
  finishStock(g)
  expect(g.wood).toBe(3)
  expect(project(g,'bridge')).toBe(true)
  expect(g.wood).toBe(1)
  const back=restore(g)
  takeLog(back)
  for(let i=0;i<6;i++)runPip(back)
  expect(back.wood).toBe(repeat?3:2)
  expect(back.taken).toBe(repeat?31:15)
  expect(back.river.done).toBe(!repeat)
})

it('offers a solving hint from every linked lamp position',()=>{
  for(let n=0;n<16;n++){
    let state=n
    for(let step=0;step<4&&state!==15;step++){
      const index=lampHint(state)-1
      expect(index).toBeGreaterThanOrEqual(0)
      state^=switches[index]
    }
    expect(state).toBe(15)
  }
})

let visit
afterEach(()=>{visit?.stop();document.body.replaceChildren();vi.useRealTimers()})
function open(start) {
  const menu=document.createElement('dialog')
  document.body.append(menu)
  let g=start
  const read=()=>g
  const milestone=vi.fn(async()=>true)
  visit=openRiver({read,menu,write:next=>{g=restore(next);return true},
    speak:vi.fn(),visit:{milestone},blocked:()=>false,close:vi.fn(),leave:vi.fn()})
  function find(label){
    const button=[...menu.querySelectorAll('button')].find(b=>(b.getAttribute('aria-label')??b.textContent).includes(label))
    expect(button,label+' in '+menu.textContent).toBeDefined()
    return button
  }
  async function tap(...labels){
    for(const label of labels){
      const btn=find(label)
      expect(btn.disabled,label).toBe(false)
      btn.click()
      await Promise.resolve()
    }
  }
  return {read,tap,find,milestone}
}

it('keeps one gathering timer while walking, checking a visitor and asking for clues',async()=>{
  vi.useFakeTimers()
  const {tap,read,milestone}=open(morning())
  await tap('Gather','Teach','Keep stocked','Test repair','Apply')
  for(let second=1;second<=7;second++){
    await vi.advanceTimersByTimeAsync(1000)
    await tap(second%2?'Watch':'Guide','Hear clue')
    if(second===1)await tap('Check visitor')
    expect(read().wood).toBe(second<3?1:second<6?2:3)
  }
  await vi.advanceTimersByTimeAsync(500)
  expect(read().river.revealed).toBe(true)
  expect(read().wood).toBe(3)
  expect(milestone).toHaveBeenCalledTimes(2)
})

it('pauses during teaching, invalidates a test on edit and saves the last refill',async()=>{
  vi.useFakeTimers()
  const {tap,read,find,milestone}=open(morning())
  await tap('Gather','Teach','Test repair','Keep stocked')
  expect(find('Apply').disabled).toBe(true)
  await tap('Test repair','Apply','Teach')
  await vi.advanceTimersByTimeAsync(9000)
  expect(read().wood).toBe(1)
  await tap('← River')
  await vi.advanceTimersByTimeAsync(5200)
  expect(milestone).toHaveBeenCalledTimes(2)
  await tap('Footbridge','Take over')
  await vi.advanceTimersByTimeAsync(9000)
  expect(read().wood).toBe(1)
  await tap('Resume Pip','Gather')
  await vi.advanceTimersByTimeAsync(2600)
  expect(read().wood).toBe(3)
  expect(read().river.plans.wood.repeat).toBe(true)
})

it.each(['short','fog'])('plays the %s route by hand, including a free repair and replay',async route=>{
  const {tap,read}=open(route==='short'?morning():{...morning(),taken:31})
  if(route==='short')await tap('Gather','Gather','Footbridge')
  await tap('Guide','Tower','Cottage','Light beacon','Open the map',route==='short'?'Short path':'Fog path')
  for(const sign of crossings[route])await tap(lights[sign])
  await tap('Guide the traveler','Tower','Cottage','Watch','Check visitor','Welcome','Check visitor','Welcome')
  expect(read().river.broken).toBe(true)
  await tap('Fix lantern','Ring','Map')
  while(lamps(read().river)!==15)await tap('Switch '+lampHint(lamps(read().river)))
  await tap('Light the dock')
  expect(read().river.dock).toBe(true)
  expect(read().wood).toBe(0)
  await tap('Fog path')
  expect(read().river.dock).toBe(true)
})

it('handles an unsafe signal and a missed warning without changing the old bell',()=>{
  const g=world(),q=g.river
  Object.assign(g,{seen:true,bell:'post',shine:'pine'})
  q.tried=6
  assign(q,'guide',{first:'bridge'})
  runPip(g)
  expect(q.paused).toBe(true)
  assign(q,'guide',{first:'tower'})
  runPip(g)
  runPip(g)
  expect(q.steps).toBe(3)
  assign(q,'watch',{when:'threat'})
  for(let i=0;i<4;i++)runPip(g)
  expect(restore(g)).toMatchObject({bell:'post',shine:'pine',river:{visitor:2,broken:false,done:true}})
})
