import { afterEach, expect, it, vi } from 'vitest'
import { decision, nights } from './busyDock'
import { crossings, playTurn } from './practiceTrip'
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
  const speak=vi.fn()
  visit=openRiver({menu,read,write,visit:{milestone},busyNight,close,leave:vi.fn(),blocked:()=>false,speak})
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
  return {menu,tap,find,read,write,milestone,close,speak}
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

it('needs different fuel settings to get everyone home on the three practice routes',()=>{
  const winners=crossings.map(({sky,goal})=>{
    const thresholds=new Set()
    for(const below of [1,2,3])for(const shadow of ['','watch','fetch'])for(let mask=0;mask<16;mask++){
      let state
      for(let i=0;i<4;i++){
        state=playTurn(state,sky[i],{below,shadow},Boolean(mask&(1<<i)),goal)
        if(state.blocked||state.pip.miss)break
      }
      if(state.moves===4&&state.guided===goal)thresholds.add(below)
    }
    return [...thresholds]
  })
  expect(winners).toEqual([[1],[2],[3]])
})

const guide='Guide someone', fuel='Bring fuel', enter='Help them cross'
it('shows the tradeoff, replays a copy and keeps a real job paused on a legacy dock',async()=>{
  vi.useFakeTimers()
  const g=lighted()
  g.river.tried=1
  assign(g.river,'wood',{repeat:true,target:3})
  const {tap,menu,read,find,speak,write,milestone}=open(g)
  await tap(...hand.slice(0,-1),enter,'Hear clue','Show me')
  expect(speak).toHaveBeenCalledWith(expect.stringContaining('You go first'))
  expect(menu.textContent).toContain('Shadow first → Watch')
  await tap('My turn',guide,guide,guide)
  expect(menu.textContent).toContain('Pip needs a can')
  expect(menu.textContent).toContain('Boat 2 / 4')
  await tap('Back one',fuel,fuel)
  expect(menu.textContent).toContain('Boat home · 1 waiting')
  expect(menu.textContent).toContain('Could Pip fetch less often?')
  expect(find('Edit copy').className).toBe('gold')
  await tap('Turn 3')
  expect(find('Edit copy').className).not.toBe('gold')
  expect(find('Back to trip').className).toBe('gold')
  expect(menu.textContent).toContain('Turn 3 · Bring fuel · 0 < 3 → Fetch')
  await tap('Back to trip','Edit copy','1','Try copy',guide,guide,fuel,guide)
  expect(menu.querySelector('.branches').textContent).toContain('Before · 3 · Watch · 2 cans used · Boat home · 1 waiting')
  expect(menu.querySelector('.branches').textContent).toContain('Now · 1 · Watch · 1 can used · Everyone home!')
  expect(menu.querySelectorAll('.welcome')).toHaveLength(3)
  await tap('Fog',guide,fuel)
  expect(menu.textContent).toContain('Lamp went out')
  await tap('Edit copy','2','Try copy',guide,fuel,fuel,guide)
  expect(menu.textContent).toContain('Everyone home!')
  await tap('Late shadow','Edit copy','3','Try copy',fuel,guide,fuel,guide)
  expect(menu.textContent).toContain('Everyone home!')
  await vi.advanceTimersByTimeAsync(10000)
  await tap('Back to night')
  expect(find('Apply')).toBeUndefined()
  expect(read()).toStrictEqual(g)
  expect(write).not.toHaveBeenCalled()
  expect(milestone).not.toHaveBeenCalled()
})

it('keeps an eligible unsaved test on system back, including after shelf errors and editing',async()=>{
  const g=lighted()
  const {tap,menu,read,find}=open(g)
  await tap(...hand,'1',...test,enter)
  expect(menu.textContent).toContain('My test copy')
  await tap('Skip',fuel,fuel)
  expect(menu.textContent).toContain('Shelf full. Only one can fits.')
  await tap('Back one')
  expect(menu.textContent).toContain('Shelf full · 1 can')
  await tap('Back one')
  expect(menu.textContent).toContain('Shelf empty')
  await tap('Edit copy','3','Fetch','Cancel',guide)
  expect(menu.textContent).toContain('2 ≥ 1 → Watch')
  await tap('Edit copy','2','Try copy','Fog',guide,fuel,fuel,guide)
  expect(find('Apply')).toBeUndefined()
  visit.back()
  expect(find('Apply').disabled).toBe(false)
  expect(read()).toStrictEqual(g)
  await tap('Apply')
  expect(read().river.routine).toEqual(simple)
})

it('keeps a Take over draft separate from the saved copy and never qualifies it by practice',async()=>{
  const g=lighted()
  Object.assign(g.river,{routine:own,previous:simple})
  const {tap,menu,read,find}=open(g)
  await tap('Busy Night','Replay Pip','2','Take over','Night 1','Watch','Watch','Fetch','Watch',enter)
  expect(menu.textContent).toContain('Saved rule copy · Shadow first → Watch · Below 3')
  await tap('Skip','Edit copy','1','Try copy',guide,guide,fuel,guide)
  expect(menu.textContent).toContain('Everyone home!')
  await tap('Back to night','Back to my rule')
  expect(find('Apply').disabled).toBe(true)
  expect(menu.querySelector('.nights [aria-pressed=true]').textContent).toBe('4')
  expect(menu.querySelector('.dock-tools .bar [aria-pressed=true]').textContent).toBe('2')
  await tap(...test,enter,'Skip','Retry trip','Back to night')
  expect(find('Apply').disabled).toBe(true)
  expect(read()).toStrictEqual(g)
})

it('points to an unused can instead of changing the winning late-shadow rule',async()=>{
  const {tap,menu,find,speak}=open(lighted())
  await tap(...hand.slice(0,-1),enter,'Skip','Late shadow',fuel,fuel,guide,fuel,'Hear clue')
  expect(menu.textContent).toContain('Boat home · 1 waiting')
  expect(menu.textContent).toContain('One can is left on the shelf')
  expect(speak).toHaveBeenCalledWith(expect.stringContaining('Try guiding someone'))
  expect(find('Back one').className).toBe('gold')
  expect(find('Edit copy').className).not.toBe('gold')
  await tap('Turn 4')
  expect(find('Back one').className).not.toBe('gold')
  expect(find('Back to trip').className).toBe('gold')
  await tap('Back to trip','Retry trip')
  expect(menu.querySelector('.branches').textContent).toContain('Before · 3 · Watch · 2 cans used')
  await tap(fuel,fuel,guide,fuel,'Back one',guide)
  expect(menu.textContent).toContain('Everyone home!')
})
