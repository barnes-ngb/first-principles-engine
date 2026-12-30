import {afterEach,expect,it,vi} from 'vitest'
import {assign,river,project,runPip} from './outing'
import {openRiver} from './outingScreen'
import {buildClue,nextMove,onShore,repairExample,stockStatus} from './pipMove'
import {morning} from './rules'
import {restore} from './store'

const village=patch=>({...morning(),river:river(),...patch})
let session
afterEach(()=>{session?.stop();document.body.replaceChildren();vi.useRealTimers()})

it.each([2,3,4,5])('compares both choices on a fresh five-log practice copy at %i',target=>{
  const once=repairExample({target,repeat:false})
  const repeat=repairExample({target,repeat:true})
  expect(once.copy.wood).toBe(target-2)
  expect(repeat.copy.wood).toBe(Math.min(target,3))
  expect(onShore(repeat.copy)+repeat.copy.wood).toBe(3)
})

it('shows the real shortage, retains the exact job through retry and restocks only on return',async()=>{
  vi.useFakeTimers()
  const menu=document.createElement('dialog')
  document.body.append(menu)
  let g={...morning(),gate:true,invested:2,taken:3}
  const speak=vi.fn(),milestone=vi.fn(async()=>true),write=vi.fn(next=>{g=restore(next);return true})
  const enter=()=>openRiver({read:()=>g,menu,write,speak,visit:{milestone},blocked:()=>false,close:vi.fn(),leave:vi.fn(),trails:true})
  session=enter()
  const find=name=>[...menu.querySelectorAll('button')].find(b=>b.textContent.includes(name))
  async function tap(...names){
    for(const name of names){
      const b=find(name)
      expect(b?.disabled,name).toBe(false)
      b.click()
      await Promise.resolve()
    }
  }
  await tap('Gather','Teach','Test repair')
  expect(menu.textContent).toContain('Do once → 1 left · Keep stocked → 3')
  expect(menu.textContent).toContain('1 in pack · 2 on shore')
  await tap('Keep stocked')
  expect(find('Apply').disabled).toBe(true)
  await tap('Test repair','Hear clue')
  expect(speak.mock.calls.at(-1)[0]).toContain('2 on shore')
  expect(write).toHaveBeenCalledTimes(1)
  await tap('Apply')
  await vi.advanceTimersByTimeAsync(5500)
  milestone.mockResolvedValueOnce(false)
  await tap('Footbridge')
  expect(menu.textContent).toContain('Sync pending')
  const writes=write.mock.calls.length
  await tap('Retry','Hear clue')
  expect(find('Gather').disabled).toBe(true)
  expect(find('Village').classList.contains('gold')).toBe(true)
  expect(speak.mock.calls.at(-1)[0]).toContain('start night')
  expect(menu.textContent).toContain('needs 2 logs')
  expect(menu.textContent).not.toContain('build a watch post')
  await vi.advanceTimersByTimeAsync(12000)
  expect(write).toHaveBeenCalledTimes(writes)
  expect(g.wood).toBe(1)
  expect(nextMove(g,true).home).toBe(true)
  expect(nextMove({...g,phase:'dawn'},true).title).toMatch(/New day/)
  session.stop()
  g=restore({...g,taken:0,day:2})
  expect(nextMove(g,true).title).toMatch(/Follow Pip/)
  session=enter()
  await vi.advanceTimersByTimeAsync(5600)
  expect(g).toMatchObject({wood:3,taken:3,river:{bridge:true,active:'wood'}})
})

it.each([false,true])('transfers the idea to the post and respects takeover, repeat %s',repeat=>{
  const g=village({wood:1,day:2})
  Object.assign(g.river,{bridge:true,tried:1})
  assign(g.river,'wood',{target:2,repeat})
  g.river.paused=true
  expect(stockStatus(g)).toBe('Paused')
  expect(nextMove(g,true).title).toContain('Guide')
  expect(runPip(g)).toBe('')
  g.river.paused=false
  runPip(g)
  expect(project(g,'post')).toBe(true)
  const resumed=restore(g)
  for(let i=0;i<5;i++)runPip(resumed)
  expect(resumed.wood).toBe(repeat?2:0)
  expect(stockStatus(resumed)).toContain(repeat?'watching':'Done')
})

it('suggests only discovered travel and never writes to an existing world',()=>{
  expect(nextMove(morning(),true)).toBeNull()
  const g=village({wood:1,taken:31})
  const q=g.river
  Object.assign(q,{bridge:true,post:true,steps:1})
  expect(nextMove(g,true).title).toContain('Guide')
  q.steps=3
  expect(nextMove(g,true).title).toContain('beacon')
  Object.assign(q,{beacon:true,route:'fog',mile:5,visitor:2,dock:true})
  expect(nextMove(g,true).explore).toBe(true)
  for(const [lit,goal] of [[0,'Sun or Moon'],[1,'Moon'],[2,'Sun'],[3,'three boats']]){
    g.trail={isle:{lit,glass:lit},crew:{lights:[]}}
    const original=structuredClone(g)
    expect(nextMove(g,true).clue).toContain(goal)
    expect(buildClue(g,q,true)).toContain('Fast travel')
    expect(buildClue(g,q,true)).not.toMatch(/watch post/i)
    expect(nextMove(g,false)).toBeNull()
    expect(nextMove({...g,phase:'night'},true)).toBeNull()
    expect(nextMove({...g,damage:true},true)).toBeNull()
    expect(g).toEqual(original)
  }
  g.trail.isle={lit:1,glass:3}
  expect(nextMove(g,true).clue).toContain('Bring a log')
  g.trail.crew.plan={to:61}
  expect(nextMove(g,true).clue).toContain('delivery')
  g.trail.crew.lights=[61]
  expect(nextMove(g,true).clue).toContain('Light the Moon post')
})
