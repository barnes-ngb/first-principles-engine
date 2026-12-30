import { afterEach, expect, it, vi } from 'vitest'
import { decision, nights } from './busyDock'
import { crossings, orders, playTurn } from './practiceTrip'
import { planCourier } from './courier'
import { morning } from './rules'
import { restore } from './store'
import { assign, river } from './outing'
import { openRiver } from './outingScreen'
import { canHost, planFeast, playFeast } from './feastRules'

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
  expect(find('Make a crossing')).toBeUndefined()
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

const make='Make a crossing', startTrip='Try crossing', pass='Pass the puzzle'
const fogFirst=['Card 1 Shadow','Card 2 Fog']
const program=['Teach Pip','2','If fog Fetch','If shadow Watch','Try copy']
const solve=[fuel,guide,fuel,guide]

const teachCourier='Teach the Courier'
const fourSteps=['Step','Step','Step','Step']

it('keeps the worked trip separate, then lets the player break and mend the same example',async()=>{
  const {tap,menu,find,speak,read,write}=open(lighted())
  await tap(make,...fogFirst,...program,...solve,'Hear clue')
  expect(speak).toHaveBeenLastCalledWith(expect.stringContaining('next boat'))
  await tap('Undo last move',teachCourier,'Pip fetches')
  const draft=menu.innerHTML
  await tap('Example','Hear clue')
  expect(speak).toHaveBeenLastCalledWith(expect.stringContaining('Shelf empty'))
  await tap(...fourSteps)
  expect(menu.textContent).toContain('Everyone home!')
  await tap('Welcome them','Back to crossing','Edit weather','Card 1 Clear','Card 4 Fog',startTrip,...fourSteps)
  expect(menu.textContent).toContain('1 waiting')
  expect(menu.textContent).toContain('One can is left')
  expect(find(teachCourier).className).toBe('gold')
  expect(find('Undo last move').className).not.toBe('gold')
  await tap('Turn 2')
  expect(menu.querySelector('.crew').textContent).toContain('Bring')
  await tap('Back to trip',teachCourier,'Blank card')
  expect(find('Use rule').disabled).toBe(true)
  await tap('Pip fetches','Hear clue')
  expect(speak).toHaveBeenLastCalledWith(expect.stringMatching(/^Now choose a job\./))
  await tap('Pip fetches',fuel,'Hear clue')
  expect(speak).toHaveBeenLastCalledWith(expect.stringMatching(/^Pick one or both pictures\. Use rule/))
  await tap('Blank card','Pip fetches')
  expect(find('Use rule').disabled).toBe(true)
  await tap(fuel,'Use rule',...fourSteps)
  expect(menu.querySelector('.branches').textContent).toContain('1 waiting')
  expect([...menu.querySelectorAll('.crew-rule')].map(el=>el.textContent.trim())).toEqual(['Shelf empty → Bring','Pip fetches → Bring'])
  expect(menu.textContent).toContain('Everyone home!')
  await tap('Back to my trip')
  expect(menu.innerHTML).toBe(draft)
  await tap('Cancel',guide)
  expect(menu.textContent).toContain('Everyone home!')
  expect(write).not.toHaveBeenCalled()
  expect(read()).toStrictEqual(lighted())
})

it('reads the shared shelf before Pip fetches, fixes a blocked handoff and keeps each turn’s own card',async()=>{
  const {tap,menu,find,speak,write,milestone}=open(lighted())
  await tap(make,teachCourier,'Example',teachCourier,'Shelf empty','Pip fetches','Use rule','By hand',
    fuel,guide,'Hand back','Step','Hear clue')
  expect(speak).toHaveBeenLastCalledWith(expect.stringContaining('Shelf full'))
  expect(menu.textContent).toContain('Boat 2 / 4')
  expect(find('Step')).toBeUndefined()
  await tap(teachCourier,'Shelf empty','Use rule','Hear clue')
  expect(speak).toHaveBeenLastCalledWith(expect.stringContaining('Pip fetches and Shelf empty'))
  expect(menu.querySelector('.crew .no').textContent).toContain('Shelf empty')
  await tap('Step',teachCourier,'Shelf empty','Use rule','Turn 3')
  expect(menu.querySelector('.crew .no').textContent).toContain('Shelf empty')
  expect(menu.textContent).toContain('Courier · Guide')
  await tap('Back to trip','Step')
  const author=menu.innerHTML
  await tap(pass)
  expect(find(teachCourier)).toBeUndefined()
  expect(find('Hand back')).toBeUndefined()
  expect(find('Step')).toBeUndefined()
  expect(menu.querySelector('.crew')).toBeNull()
  await tap('Back to my crossing')
  expect(menu.innerHTML).toBe(author)
  await tap('Undo last move',teachCourier,guide,'Use rule','Step')
  expect(menu.querySelector('.crew-rule').textContent.trim()).toBe('Hand + new rules')
  expect(menu.querySelector('.moves').getAttribute('aria-label')).toContain('Pip fetches and Shelf empty')
  expect(menu.textContent).toContain('Pip needs a can')
  await tap('By hand',fuel)
  expect(menu.textContent).toContain('Everyone home!')
  expect(write).not.toHaveBeenCalled()
  expect(milestone).not.toHaveBeenCalled()
})

it('guards a single retap across courier handoffs and nested examples while allowing keyboard and new taps',async()=>{
  const {tap,find}=open(lighted())
  await tap(make)
  function click(label,x=100,detail=1){
    find(label).dispatchEvent(new MouseEvent('click',{bubbles:true,clientX:x,clientY:90,detail}))
  }
  click(teachCourier)
  click('Cancel')
  click('Example')
  click('By hand')
  expect(find('Step')).toBeTruthy()
  click('By hand')
  click('Hand back')
  expect(find(fuel)).toBeTruthy()
  click('Hand back')
  click('By hand')
  expect(find('Step')).toBeTruthy()
  click('Back to my trip')
  click('Cancel')
  await tap('Pip fetches',fuel)
  click('Use rule')
  click('Edit weather')
  expect(find('Step')).toBeTruthy()
  click('By hand')
  click('Hand back',150)
  click('Step',150,0)
  expect(find('Turn 1')).toBeTruthy()
})

it('allows consecutive steps but guards a repeated tap after the last step',async()=>{
  const {tap,find,menu}=open(lighted())
  await tap(make,teachCourier,'Example')
  for(const label of [...fourSteps,'Retry trip']){
    find(label).dispatchEvent(new MouseEvent('click',{bubbles:true,clientX:80,clientY:100,detail:1}))
  }
  expect(menu.textContent).toContain('Everyone home!')
  await tap('Retry trip')
  expect(menu.textContent).toContain('Boat 0 / 4')
})

it('solves every weather order and every still-winnable handoff when both signals are required',()=>{
  const pip={below:2,fog:'fetch',shadow:'watch'}
  const cards=[{empty:true},{fetch:true},{empty:true,fetch:true}]
  const scores=cards.map(()=>[0,0])
  for(const sky of orders){
    const seen=new Set()
    for(let mask=0;mask<16;mask++){
      let state
      const path=[]
      for(let i=0;i<4;i++){
        path.push(state)
        state=playTurn(state,sky[i],pip,!!(mask&(1<<i)),2)
        if(state.blocked||state.pip.miss)break
      }
      if(state.moves!==4||state.guided!==2)continue
      for(const [n,start] of path.entries()){
        const key=n+'-'+(mask%2**n)
        if(seen.has(key))continue
        seen.add(key)
        cards.forEach((card,index)=>{
          let turn=start
          for(let i=n;i<4;i++){
            const next=decision(turn?.fuel??2,sky[i],pip)
            const choice=planCourier({...card,bring:true},next,!!turn?.shelf,2-(turn?.guided??0))
            turn=playTurn(turn,sky[i],pip,choice.bring,2)
            if(turn.blocked||turn.pip.miss)return
          }
          if(turn.guided===2)scores[index][n?1:0]++
        })
      }
    }
  }
  expect(scores).toEqual([[6,46],[12,56],[12,80]])
})

it('lets both travelers cross every distinct order and keeps the old threshold behavior when fog is off',()=>{
  const forecasts=['GS..','G.S.','G..S','SG..','.GS.','.G.S','S.G.','.SG.','..GS','S..G','.S.G','..SG']
  expect([...orders].sort()).toStrictEqual(forecasts.sort())
  function wins(sky,rule,moves){
    let state
    for(let i=0;i<4;i++){
      state=playTurn(state,sky[i],rule,moves[i]===fuel,2)
      if(state.blocked||state.pip.miss)return false
    }
    return state.moves===4&&state.guided===2
  }
  const moves=Array.from({length:16},(_,mask)=>[0,1,2,3].map(i=>mask&(1<<i)?fuel:guide))
  const rule={below:2,shadow:'watch',fog:'fetch'}
  for(const sky of forecasts){
    expect(moves.some(hand=>wins(sky,rule,hand)),sky).toBe(true)
    const withoutFog=[1,2,3].some(below=>['watch','fetch',''].some(shadow=>
      moves.some(hand=>wins(sky,{below,shadow},hand))))
    expect(withoutFog,sky).toBe(sky!=='GS..')
    for(const hand of moves)expect(wins(sky,own,hand)).toBe(wins(sky,{...own,fog:''},hand))
  }
  expect(wins('GS..',rule,solve)).toBe(true)
  expect(wins('GS..',{...rule,fog:''},solve)).toBe(false)
  expect(wins('.SG.',rule,solve)).toBe(false)
  expect(wins('.SG.',rule,[fuel,guide,guide,fuel])).toBe(true)
  expect(decision(0,'G',{...rule,fog:'watch'})).toMatchObject({branch:'fog',action:'watch',miss:'Lamp went out'})
  expect(decision(0,'G',rule,'watch')).toMatchObject({branch:'hand',action:'watch'})
})

it('swaps by touch, explains the failed shadow turn, and compares only matching crossings',async()=>{
  const g=lighted()
  const {tap,menu,find,speak,read,write}=open(g)
  await tap(make,'Shuffle')
  expect(Boolean(find('Card 1 Shadow')&&find('Card 2 Fog'))).toBe(false)
  await tap('Fog trip',...fogFirst,'Show me','Hear clue','My turn')
  expect(speak).toHaveBeenLastCalledWith(expect.stringContaining('one can'))
  expect(find('Card 1 Fog')).toBeTruthy()
  expect(menu.querySelector('.program').textContent).toContain('Fog · Off')
  await tap(startTrip,fuel,guide,'Hear clue')
  expect(speak).toHaveBeenLastCalledWith(expect.stringContaining('gets foggy'))
  expect(menu.textContent).toContain('Lamp went out')
  await tap('Turn 1','Hear clue')
  expect(speak).toHaveBeenLastCalledWith(expect.stringContaining('0 fuel left'))
  expect(menu.textContent).toContain('2 − 2 = 0')
  expect(find('Undo last move')).toBeUndefined()
  await tap('Turn 2','Back to trip',...program,guide,'Hear clue')
  expect(speak).toHaveBeenLastCalledWith(expect.stringContaining('Pip needs a can'))
  expect(find('Try again').className).toBe('gold')
  expect(find(teachCourier).className).not.toBe('gold')
  expect(menu.textContent).toContain('Boat 0 / 4')
  expect(find('Undo last move')).toBeUndefined()
  await tap('Try again',fuel)
  expect(menu.querySelector('.chosen').textContent).toContain('Fog')
  expect(menu.textContent).toContain('Fog first → Fetch')
  expect(menu.textContent).toContain('Used 1 can · 2 + 2 − 2 = 2')
  await tap('Undo last move',...solve)
  expect(menu.querySelector('.branches').textContent).toContain('Lamp went out')
  expect(menu.querySelector('.branches').textContent).toContain('Everyone home!')
  expect(menu.querySelectorAll('.welcome')).toHaveLength(2)
  await tap('Edit weather','Card 1 Fog','Card 3 Clear',startTrip,fuel,guide,fuel)
  expect(menu.textContent).toContain('Shelf full. Only one can fits.')
  expect(menu.querySelector('.branches')).toBeNull()
  await tap('Try again',guide,fuel)
  expect(menu.textContent).toContain('Everyone home!')
  await tap('Retry trip','Teach Pip','If fog Off','If shadow Fetch','Try copy',fuel,guide,'Hear clue')
  expect(speak).toHaveBeenLastCalledWith(expect.stringContaining('must watch'))
  expect(menu.textContent).toContain('Shadow slipped past')
  expect(menu.querySelector('.program').textContent).toContain('Fog · Off')
  expect(read()).toStrictEqual(g)
  expect(write).not.toHaveBeenCalled()
})

it('passes just the weather, returns to the exact design and clears on exit without touching an active job',async()=>{
  vi.useFakeTimers()
  const g=lighted()
  Object.assign(g.river,{routine:own,previous:simple,tried:1})
  assign(g.river,'wood',{repeat:true,target:3})
  const {tap,menu,find,write,milestone,read}=open(g)
  await tap(make,...fogFirst,...program,...solve,'Retry trip',...solve)
  const solution=menu.textContent
  await tap(pass)
  expect(menu.textContent).toContain('Fog next')
  expect(menu.textContent).toContain('Fog · Off')
  expect(menu.textContent).toContain('Shadow · Off')
  expect(menu.querySelector('.branches')).toBeNull()
  expect(menu.querySelector('.forecast button')).toBeNull()
  expect(find('Edit weather')).toBeUndefined()
  expect(find('Apply')).toBeUndefined()
  await tap('Teach Pip','3','If shadow Fetch','Try copy',fuel,'Back to my crossing')
  expect(menu.textContent).toBe(solution)
  await tap(pass,...program,...solve)
  await vi.advanceTimersByTimeAsync(9000)
  visit.back()
  expect(menu.textContent).toBe(solution)
  expect(read()).toStrictEqual(g)
  expect(write).not.toHaveBeenCalled()
  expect(milestone).not.toHaveBeenCalled()
  await tap('Back to dock',make)
  expect(find('Card 1 Shadow')).toBeTruthy()
  expect(menu.textContent).toContain('Fog · Off')
  expect(menu.textContent).toContain('Below 3')
  await tap('Back to dock')
  await vi.advanceTimersByTimeAsync(2700)
  expect(read().wood).toBe(1)
  expect(read().river.routine).toStrictEqual(own)
})

it('returns from making a copy to the finished trip and keeps Apply bound to the original dock test',async()=>{
  const g=lighted()
  const {menu,tap,find,write,read}=open(g)
  await tap(...hand,'1',...test,enter,'Skip','Fog','Edit copy','2','Try copy',guide,fuel,fuel,guide)
  const trip=menu.textContent
  await tap(make,...fogFirst,...program,...solve)
  expect(find('Apply')).toBeUndefined()
  await tap('Back to travelers')
  expect(menu.textContent).toBe(trip)
  await tap('Back to night')
  expect(find('Apply').disabled).toBe(false)
  expect(write).not.toHaveBeenCalled()
  write.mockReturnValueOnce(false)
  await tap('Apply')
  expect(find(make)).toBeUndefined()
  expect(read()).toStrictEqual(g)
  await tap('Retry')
  expect(read().river.routine).toStrictEqual(simple)
  expect(()=>restore({...g,river:{...g.river,routine:{...simple,fog:'watch'}}})).toThrow()
})

it('never unlocks a failed test by winning the guest puzzle',async()=>{
  const {tap,find,write}=open(lighted())
  await tap(...hand,...test,enter,'Skip','Fog','Edit copy','2','Try copy',guide,fuel,fuel,guide,make,...fogFirst,pass,...program,...solve)
  await tap('Back to my crossing','Back to travelers','Back to night')
  expect(find('Apply').disabled).toBe(true)
  expect(write).not.toHaveBeenCalled()
})

it('distinguishes a failed ride from a failed guide, even while inspecting the turn',async()=>{
  const {tap,menu}=open(lighted())
  await tap(make,'Card 1 Shadow','Card 3 Clear','Card 2 Fog','Card 4 Clear',
    'Teach Pip','1','If shadow Watch','If fog Off','Try copy',guide,guide,'Ride along')
  const trace=()=>menu.querySelector('.dock-trace').textContent
  expect(trace()).toContain('Turn 3 · Ride along')
  expect(trace()).toContain('Lamp went out')
  await tap('Turn 2')
  expect(trace()).toContain('Turn 2 · Guide')
  await tap('Turn 3')
  expect(trace()).toContain('Turn 3 · Ride along')
  await tap('Back to trip','Undo last move')
  expect(menu.querySelector('.moves').getAttribute('aria-label')).toBe('Guide someone, Guide someone, Ride along. 0 cans used')
  expect(menu.querySelector('.branches').textContent).toContain('Lamp went out')
})

it('keeps the last failed attempt when one hand move changes, counting cans used, not brought',async()=>{
  const {tap,menu}=open(lighted())
  await tap(make,startTrip,guide,fuel,fuel,fuel,'Undo last move',guide)
  const boxes=menu.querySelectorAll('.branches>span')
  expect(boxes[0].textContent).toContain('1 waiting')
  expect(boxes[1].textContent).toContain('Everyone home!')
  expect([...boxes].map(b=>b.querySelector('.moves').getAttribute('aria-label'))).toEqual([
    'Guide someone, Bring fuel, Bring fuel, Bring fuel. 2 cans used',
    'Guide someone, Bring fuel, Bring fuel, Guide someone. 2 cans used',
  ])
  expect(menu.querySelectorAll('.moves svg')).toHaveLength(8)
})

it('backs out of maker examples and edits, restores a single rearrangement and preserves guest Back',async()=>{
  const {tap,menu,find,write}=open(lighted())
  await tap(make)
  expect(find('Undo cards').disabled).toBe(true)
  await tap(...fogFirst,'Undo cards')
  expect(find('Card 1 Shadow')).toBeTruthy()
  await tap(...fogFirst,'Fog trip','Undo cards','Shuffle','Undo cards')
  expect(find('Card 1 Fog')).toBeTruthy()
  expect(find('Undo cards').disabled).toBe(true)
  const design=menu.textContent
  await tap('Show me')
  visit.back()
  expect(menu.textContent).toBe(design)
  await tap('Teach Pip','If fog Watch')
  visit.back()
  expect(menu.textContent).toBe(design)
  await tap(...program,fuel)
  const underway=menu.textContent
  await tap('Teach Pip','If fog Off')
  visit.back()
  expect(menu.textContent).toBe(underway)
  await tap(pass,'Teach Pip')
  visit.back()
  expect(menu.textContent).toBe(underway)
  expect(write).not.toHaveBeenCalled()
})

it('uses the action Pip took in fog for the visible and spoken fuel clue',async()=>{
  const {tap,menu,speak}=open(lighted())
  await tap(make,'Card 1 Shadow','Card 4 Clear','Card 2 Fog','Card 3 Clear',
    'Teach Pip','1','If fog Off','If shadow Watch','Try copy',guide,guide,fuel,fuel,'Hear clue')
  expect(menu.textContent).toContain('Lamp went out')
  expect(menu.textContent).toContain('Pip fetched in fog. Could he fetch sooner?')
  expect(speak).toHaveBeenLastCalledWith('Pip fetched in fog. Could he fetch sooner?')
  await tap('Turn 3')
  expect(menu.querySelector('.dock-trace').textContent).toContain('0 < 1 → Fetch')
})

it('keeps a completed win on undo, then uses the most recent completed trip on the next undo',async()=>{
  const {tap,menu}=open(lighted())
  await tap(make,...fogFirst,...program,...solve,'Undo last move',fuel)
  const outcomes=()=>[...menu.querySelectorAll('.outcome')].map(el=>el.textContent)
  expect(outcomes()).toEqual(['Everyone home!','Boat home · 1 waiting'])
  await tap('Undo last move',guide)
  expect(outcomes()).toEqual(['Boat home · 1 waiting','Everyone home!'])
})

const supper='Welcome Feast', step='Guide guest'
it('keeps the two priority solutions distinct and checks jobs anew each turn',()=>{
  const ring={woodFirst:false}, wood={woodFirst:true}
  const ember={...ring,first:{when:'ember',action:'wood'}}
  const danger={...wood,first:{when:'step',action:'ring'}}
  const play=(steps,embers,program)=>{
    let state={steps,embers}
    const moves=[]
    while(state.steps||state.embers){
      const {action}=planFeast(state,program)
      state=playFeast(state,action)
      if(state.miss)return state.miss
      moves.push(action)
    }
    expect(planFeast(state,program).action).toBeNull()
    return moves.join(' ')
  }
  for(const order of [ring,wood,ember,danger]){
    expect(play(1,2,order)).toBe(order===wood?'shadow':'ring wood')
    expect(play(2,1,order)).toBe(order===ring?'fire':'wood ring')
    expect(play(2,2,order)).toBe(order.woodFirst?'wood ring':'ring wood')
    for(const n of [1,2]){
      expect(play(n,0,order)).toBe('ring')
      expect(play(0,n,order)).toBe('wood')
    }
    expect(play(0,0,order)).toBe('')
  }
  expect(play(2,1,{...wood,first:{when:'ember',action:'ring'}})).toBe('fire')
  expect(play(1,2,{...ring,first:{when:'step',action:'wood'}})).toBe('shadow')
  for(const needs of [{steps:1,embers:1},{steps:3,embers:1},{steps:0,embers:-1}]){
    expect(canHost(needs)).toBe(false)
    expect(()=>playFeast(needs,'wood')).toThrow()
  }
})

it('hosts by hand, retries a custom supper identically and keeps the demo separate',async()=>{
  const {menu,tap,find,speak,write}=open(lighted())
  await tap(supper,'Orchard','Make a supper','Hear clue')
  expect(speak).toHaveBeenLastCalledWith(expect.stringContaining('0 means safe. 1 means act now.'))
  await tap('Embers 1')
  expect(find('Try supper').disabled).toBe(true)
  await tap('Hear clue')
  expect(speak).toHaveBeenLastCalledWith(expect.stringContaining('two helpers'))
  await tap('Steps 2','Try supper')
  const picture=()=>menu.querySelector('.feast-art').outerHTML
  const start=picture()
  await tap('Ring the bell')
  expect(menu.textContent).toContain('Fire went out')
  expect(find('Ring').disabled).toBe(true)
  expect(find('Add wood').disabled).toBe(true)
  expect(menu.querySelector('.hotspot')).toBeNull()
  await tap('Retry')
  expect(find('Retry').disabled).toBe(true)
  expect(find('Back one').disabled).toBe(true)
  expect(picture()).toBe(start)
  await tap('Feed the fire')
  const midway=picture()
  await tap('Show me')
  visit.back()
  expect(picture()).toBe(midway)
  await tap('Back one')
  expect(picture()).toBe(start)
  await tap('Add wood','Ring','Hear clue')
  expect(find('Ring').disabled).toBe(true)
  expect(find('Add wood').disabled).toBe(true)
  expect(menu.querySelector('.hotspot')).toBeNull()
  expect(speak).toHaveBeenLastCalledWith(expect.stringContaining('Feast time!'))
  expect(menu.querySelector('.feast-before').textContent).toContain('Fire went out')
  expect(menu.textContent).toContain('Now · Add wood → Ring · Feast time!')
  expect(menu.querySelector('.feast-art #honey')).toBeTruthy()
  await tap('Make a supper','Steps 0','Embers 0','Try supper')
  expect(find('Ring')).toBeUndefined()
  expect(find('Add wood')).toBeUndefined()
  expect(find('Retry')).toBeUndefined()
  await tap('Teach Pip')
  expect(find(step)).toBeUndefined()
  expect(menu.querySelector('.feast-rules .chosen')).toBeNull()
  expect(menu.textContent).toContain('Feast time!')
  expect(write).not.toHaveBeenCalled()
})

it('runs the child’s action, marks skipped and waiting cards and tests the unchanged program twice',async()=>{
  const {tap,menu,find,speak,write}=open(lighted())
  await tap(supper,'Teach Pip')
  const chosen=()=>menu.querySelector('.feast-rules .chosen').textContent
  expect(chosen()).toContain('Ring')
  expect(menu.querySelector('.waiting').textContent).toContain('Waits')
  await tap(step,'Hear clue')
  expect(chosen()).toContain('Add wood')
  expect(speak).toHaveBeenLastCalledWith(expect.stringContaining('Add wood waited'))
  await tap(step,'Supper 2',step)
  expect(menu.textContent).toContain('Fire went out')
  expect(find(step).disabled).toBe(true)
  await tap('Swap rules','Add first rule','Last ember')
  expect(find('Use rule').disabled).toBe(true)
  await tap('Ring','Use rule',step)
  expect(menu.querySelectorAll('.waiting')).toHaveLength(2)
  expect(menu.textContent).toContain('Fire went out')
  expect(menu.querySelector('.dock-trace').textContent).toContain('Pip ran Last ember → Ring')
  await tap('Edit first rule','Last step','Use rule',step,step,'Supper 1',step,'Hear clue')
  expect(speak).toHaveBeenLastCalledWith(expect.stringContaining('Pip ran Last step → Ring'))
  await tap(step)
  expect(find(step).disabled).toBe(true)
  expect(find('Supper 1').getAttribute('aria-description')).toContain('Pip solved')
  expect(menu.querySelector('.dock-trace').textContent).toContain('Last step → Ring')
  expect(menu.textContent).toContain('One program fed both suppers!')
  await tap('Edit first rule','Remove rule',step)
  expect(menu.textContent).toContain('Shadow on the path')
  await tap('Back one','Play by hand','Ring','Add wood')
  expect(menu.textContent).toContain('Feast time!')
  expect(write).not.toHaveBeenCalled()
})

it('swallows only the immediate same-place retap after a feast panel switch',async()=>{
  const {tap,menu,find}=open(lighted())
  await tap(supper)
  function click(label,time,x=80,detail=1){
    const event=new MouseEvent('click',{bubbles:true,clientX:x,clientY:100,detail})
    Object.defineProperty(event,'timeStamp',{value:time})
    find(label).dispatchEvent(event)
  }
  click('Teach Pip',100)
  click(step,200,84)
  expect(find('Back one').disabled).toBe(true)
  click(step,215)
  expect(find('Back one').disabled).toBe(false)
  click('Play by hand',300)
  click('Back one',415)
  expect(find('Ring').disabled).toBe(true)
  click('Teach Pip',500)
  click('Add first rule',550,120)
  await tap('Last ember','Add wood')
  click('Use rule',700)
  click('Swap rules',810)
  expect(menu.querySelector('.chosen').textContent).toContain('Ring')
  click(step,830)
  click(step,870)
  expect(menu.textContent).toContain('Feast time!')
  click('Play by hand',900)
  click('Ring',1200)
  expect(find('Ring').disabled).toBe(true)
  click('Teach Pip',1300)
  click(step,1310,80,0)
  expect(find('Back one').disabled).toBe(false)
})

it('parks a guest, an unfinished edit, the maker and the real job across a feast',async()=>{
  vi.useFakeTimers()
  const g=lighted()
  g.river.tried=1
  assign(g.river,'wood',{repeat:true,target:3})
  const {tap,menu,find,write,milestone,read}=open(g)
  await tap(make,...fogFirst,...program,...solve)
  const author=menu.innerHTML
  await tap('Welcome them','Teach Pip','Add first rule','Last step')
  visit.back()
  expect(find('Add first rule')).toBeTruthy()
  visit.back()
  expect(menu.innerHTML).toBe(author)
  await tap(pass,'Teach Pip','If fog Watch')
  const edit=menu.innerHTML
  await tap(supper,'Make a supper','Embers 1','Back to crossing')
  expect(menu.innerHTML).toBe(edit)
  await tap('Cancel',...program,fuel)
  const guest=menu.innerHTML
  await tap(supper,'Ring','Add wood')
  await vi.advanceTimersByTimeAsync(8000)
  visit.back()
  expect(menu.innerHTML).toBe(guest)
  visit.back()
  expect(menu.innerHTML).toBe(author)
  expect(read()).toStrictEqual(g)
  expect(write).not.toHaveBeenCalled()
  expect(milestone).not.toHaveBeenCalled()
  await tap('Back to dock',supper)
  expect(find('Back one').disabled).toBe(true)
  await tap('Back to dock')
  await vi.advanceTimersByTimeAsync(2700)
  expect(read().wood).toBe(1)
})

it('hides the feast when the dock is dark or Busy Night is off',()=>{
  expect(open(lighted(),false).find(supper)).toBeUndefined()
  visit.stop()
  expect(open({...morning(),river:river()}).find(supper)).toBeUndefined()
})
