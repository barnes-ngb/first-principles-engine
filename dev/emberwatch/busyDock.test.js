import { afterEach, expect, it, vi } from 'vitest'
import { decision, nights } from './busyDock'
import { morning } from './rules'
import { restore } from './store'
import { assign, river } from './outing'
import { openRiver } from './outingScreen'

const lighted=()=>({...morning(),river:{...river(),beacon:true,dock:true,route:'fog',mile:5,steps:3}})
const simple={below:1,shadow:'',night:1}
const own={below:3,shadow:'watch',night:4}

it('has distinct solutions, including a forecast that needs priority',()=>{
  const arrives=(night,below,shadow='')=>{
    let fuel=2
    return [...night].every(sky=>{
      const turn=decision(fuel,sky,{below,shadow})
      fuel=turn.fuel
      return !turn.miss
    })
  }
  expect(nights).toEqual(['SS..','SG..','.S.G','..GS'])
  expect(nights.map(sky=>[1,2,3].filter(below=>arrives(sky,below)))).toEqual([[1],[2],[3],[]])
  expect(arrives(nights[3],3,'watch')).toBe(true)
  expect(arrives(nights[3],3,'fetch')).toBe(false)
  expect(decision(3,'G',own,'fetch')).toMatchObject({filled:4,fuel:2,miss:''})
  expect(decision(1,'S',own)).toMatchObject({branch:'shadow',action:'watch',fuel:0,miss:''})
  expect(decision(0,'S',own)).toMatchObject({fuel:0,miss:'Lamp went out'})
})

it('preserves legacy dock saves and validates both routine slots',()=>{
  const old=lighted()
  expect(restore(old)).toStrictEqual(old)
  const g=lighted()
  Object.assign(g.river,{routine:own,previous:simple,replay:true,mile:1})
  expect(restore(g)).toStrictEqual(g)
  for(const patch of [{dock:false,replay:undefined},{previous:{...simple,night:5}},{previous:null},{routine:{}},{routine:{...simple,night:0}},
    {routine:{...simple,below:4}},{routine:{...own,extra:1}},{previous:{...own,shadow:'always'}}]){
    expect(()=>restore({...g,river:{...g.river,...patch}})).toThrow()
  }
  old.river.previous=simple
  expect(()=>restore(old)).toThrow()
  expect(()=>restore({...morning(),river:{...river(),routine:simple}})).toThrow()
})

let visit
afterEach(()=>{visit?.stop();document.body.replaceChildren();vi.useRealTimers()})
function open(start,busyNight=true){
  const menu=document.createElement('dialog')
  document.body.append(menu)
  let g=restore(start)
  const read=()=>g
  const write=vi.fn(next=>{g=restore(next);return true})
  const milestone=vi.fn(async()=>true)
  const close=vi.fn()
  visit=openRiver({menu,read,write,visit:{milestone},busyNight,close,leave:vi.fn(),blocked:()=>false,speak:vi.fn()})
  function find(label){
    const buttons=[...menu.querySelectorAll('button')]
    const name=el=>el.getAttribute('aria-label')??el.textContent
    return buttons.find(el=>name(el)===label)??buttons.find(el=>name(el).includes(label))
  }
  async function tap(...labels){
    for(const label of labels){
      const el=find(label)
      expect(el?.disabled,label+' in '+menu.textContent).toBe(false)
      el.click()
      await Promise.resolve()
    }
  }
  return {menu,tap,find,read,write,milestone,close}
}
const hand=['Busy Night','Watch','Watch','Fetch','Watch','Teach Pip']
const test=['Test','Next turn','Next turn','Next turn']

it('pauses the real job, explains a miss, replays the same forecast and rejects untested changes',async()=>{
  vi.useFakeTimers()
  const g=lighted()
  g.river.tried=1
  assign(g.river,'wood',{repeat:true,target:3})
  const {menu,tap,find,read,write,milestone}=open(g)
  await tap(...hand,'Pause')
  await vi.advanceTimersByTimeAsync(9000)
  await tap('Resume',...test,'First delay')
  expect(menu.querySelector('.dock-trace').textContent).toContain('Shadow slipped past')
  expect(menu.querySelector('.chosen').textContent).toContain('Fetch')
  expect(find('Apply').disabled).toBe(true)
  await tap('Back one','1',...test)
  expect(find('Apply').disabled).toBe(false)
  await tap('2')
  expect(find('Apply').disabled).toBe(true)
  await tap('Night 2','Test','Take over','Fetch','Watch','Watch')
  expect(find('Apply')).toBeUndefined()
  expect(write).not.toHaveBeenCalled()
  expect(read()).toStrictEqual(g)
  await tap('Back to my rule','Night 1','1',...test,'Apply')
  expect(read()).toStrictEqual({...g,river:{...g.river,routine:simple}})
  expect(milestone).toHaveBeenCalledTimes(1)
  await tap('← River')
  await vi.advanceTimersByTimeAsync(2700)
  expect(read().wood).toBe(1)
})

it('waits for a child-selected action, applies only the tested override and restores the previous plan',async()=>{
  const g=lighted()
  g.river.routine=simple
  const {tap,find,read,menu,close}=open(g)
  await tap('Busy Night','Replay Pip')
  expect(menu.querySelector('[aria-label="Night 4"]')).toBeNull()
  await tap('I have an idea','Shadow','2')
  expect(find('Test').disabled).toBe(true)
  await tap('Fetch','3','Night 4',...test)
  expect(find('Apply').disabled).toBe(true)
  await tap('Watch',...test)
  expect(menu.querySelector('.dock-trace').textContent).toContain('Shadow first')
  expect(read()).toStrictEqual(g)
  await tap('Apply')
  expect(read().river).toStrictEqual({...g.river,routine:own,previous:simple})
  await tap('Remove')
  expect(menu.querySelector('[aria-label="Night 4"]').getAttribute('aria-pressed')).toBe('true')
  expect(find('Apply').disabled).toBe(true)
  await tap('Restore previous')
  expect(menu.querySelector('[aria-label="Night 1"]').getAttribute('aria-pressed')).toBe('true')
  expect(find('Apply').disabled).toBe(true)
  expect(read()).toStrictEqual(g)
  await tap('Restore previous')
  expect(menu.textContent).toContain('Hand play restored · Saved to account')
  await tap('Watch')
  expect(menu.textContent).not.toContain('Hand play restored')
  await tap('Village')
  expect(read()).toStrictEqual(lighted())
  expect(close).toHaveBeenCalledOnce()
})

it.each([false,true])('returns from hand play to an untested draft and its own forecast · saved %s',async saved=>{
  const g=lighted()
  if(saved)g.river.routine=simple
  const {tap,find,read,menu}=open(g)
  if(saved)await tap('Busy Night','Replay Pip','I have an idea','Shadow','Watch','Night 4')
  else await tap(...hand,'Night 3')
  await tap('3','Test','Take over','Night 1','Watch','Watch','Fetch','Watch')
  expect(find('Apply')).toBeUndefined()
  await tap('Back to my rule')
  expect(menu.querySelector('.nights [aria-pressed=true]').textContent).toBe(saved?'4':'3')
  expect(menu.querySelector('.dock-tools .bar [aria-pressed=true]').textContent).toBe('3')
  expect(find('Apply').disabled).toBe(true)
  await tap(...test)
  expect(find('Apply').disabled).toBe(false)
  await tap('Take over','Back to my rule')
  expect(find('Apply').disabled).toBe(true)
  expect(read()).toStrictEqual(g)
})

it('keeps the tested edit through local failure and retries pending sync without a second edit',async()=>{
  const g=lighted()
  const {tap,write,milestone,read}=open(g)
  write.mockReturnValueOnce(false)
  milestone.mockResolvedValueOnce(false)
  await tap(...hand,'1',...test,'Apply')
  expect(read()).toStrictEqual(g)
  await tap('Retry')
  expect(write.mock.calls[0][0]).toStrictEqual(write.mock.calls[1][0])
  expect(read().river.routine).toEqual(simple)
  await tap('Retry')
  expect(write).toHaveBeenCalledTimes(2)
  expect(milestone).toHaveBeenCalledTimes(2)
})

it('reopens the exact forecast and tested routine even when a different night was selected by hand',async()=>{
  const g=lighted()
  Object.assign(g.river,{routine:own,previous:simple})
  const {tap,menu,find}=open(g)
  await tap('Busy Night','Night 1','Replay Pip',...test)
  expect(menu.querySelector('[aria-label="Night 4"]').getAttribute('aria-pressed')).toBe('true')
  expect(menu.querySelector('.dock-trace').textContent).toContain('Boat home!')
  expect(find('Apply').disabled).toBe(true)
})

it('keeps the reader usable with the writer off',async()=>{
  const g=lighted()
  Object.assign(g.river,{routine:own,previous:simple})
  const {tap,find,read}=open(g,false)
  expect(find('Busy Night')).toBeUndefined()
  await tap('Gather')
  expect(read().river).toMatchObject({routine:own,previous:simple})
})
