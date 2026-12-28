import { describe, expect, it, vi } from 'vitest'
import { gardenEditor } from './gardenEditor'
import { applyGarden, beds, deliver, plantings, stamps, starter, undoGarden } from './gardens'
import { applyPlan, beginNight, finishNight, morning, undoPlan } from './rules'
import { restore } from './store'

const mailbox = {...morning(2,3), seen:true, bell:'post', shine:'pine', courier:'mailbox'}
const mixed = {stamp:'sun',then:'bridge',else:'bridge'}

describe('Courier’s Gardens',()=>{
  it('cancels interrupted deliveries and only commits a directly tested draft',()=>{
    vi.useFakeTimers()
    const draw = vi.fn()
    const canvas = vi.spyOn(HTMLCanvasElement.prototype,'getContext').mockReturnValue({
      drawImage:draw, fillRect:draw, setTransform:draw, fillText:draw,
      createRadialGradient:()=>({addColorStop:draw}),
    })
    try {
      const menu = document.createElement('dialog')
      const panel = (_title,_body,_actions,html) => {
        menu.innerHTML = html
        menu.open = true
      }
      const get = id => menu.querySelector('#garden-'+id)
      const commit = vi.fn()
      const speak = vi.fn()
      gardenEditor({world:mailbox, menu, panel, commit, speak, icon:()=>''})
      get('try').click()
      expect(get('stamp').classList.contains('current')).toBe(true)
      vi.advanceTimersToNextTimer()
      expect(get('then').classList.contains('current')).toBe(true)
      get('stamp-sun').click()
      vi.runAllTimers()
      expect(get('apply').disabled).toBe(true)
      expect(get('run-moon').textContent).toContain('Ready')
      get('example').click()
      vi.runAllTimers()
      expect(get('apply')).toBeNull()
      get('back').click()
      expect(get('stamp-sun').getAttribute('aria-pressed')).toBe('true')
      expect(get('apply').disabled).toBe(true)
      get('try').click()
      vi.runAllTimers()
      expect(get('run-moon').textContent).toContain('Tower')
      expect(get('run-sun').textContent).toContain('Bridge')
      expect(get('apply').disabled).toBe(false)
      get('else-bridge').click()
      expect(get('apply').disabled).toBe(true)
      get('try').click()
      vi.runAllTimers()
      get('night').click()
      expect(speak).not.toHaveBeenCalled()
      expect(commit).not.toHaveBeenCalled()
      get('apply').click()
      expect(commit).toHaveBeenCalledTimes(1)
      expect(commit.mock.calls[0][0]).toStrictEqual(applyGarden(mailbox,mixed))
    } finally {
      canvas.mockRestore()
      vi.useRealTimers()
    }
  })

  for (const stamp of stamps) for (const yes of beds) for (const no of beds) {
    it('routes '+stamp+' to '+yes+', otherwise to '+no,()=>{
      const rule = {stamp,then:yes,else:no}
      const other = stamp==='moon'?'sun':'moon'
      expect(deliver(rule,stamp)).toEqual({stamp,branch:'then',bed:yes})
      expect(deliver(rule,other)).toEqual({stamp:other,branch:'else',bed:no})
      const expected = {bridge:[],tower:[]}
      expected[yes].push(stamp)
      expected[no].push(other)
      for (const bed of beds) expected[bed].sort()
      expect(plantings(rule)).toEqual(expected)
      expect(plantings(rule,['sun','moon','sun','moon'])).toEqual(expected)
      const planted = applyGarden(mailbox,rule)
      expect(restore(planted)).toStrictEqual(planted)
      expect(undoGarden(restore(planted))).toStrictEqual(mailbox)
    })
  }

  it('leaves old worlds alone and keeps the lantern and garden histories independent',()=>{
    expect(restore(mailbox)).toStrictEqual(mailbox)
    const first = Object.freeze(applyGarden(mailbox,starter))
    expect(applyGarden(first,{...starter})).toBe(first)
    const draft = {...mixed}
    const second = applyGarden(first,draft)
    draft.then='tower'
    expect(second.garden).toEqual(mixed)
    const night = applyPlan(second,{bell:'pine',shine:'post'})
    beginNight(night)
    finishNight(night,'rang',false)
    const dawn = restore(night)
    expect(undoPlan(dawn).garden).toEqual(mixed)
    const back = restore(undoGarden(dawn))
    expect(back).toMatchObject({garden:starter,activeBell:'pine',activeShine:'post',undoBell:'post',undoShine:'pine'})
    expect(back).not.toHaveProperty('undoGarden')
    expect(undoGarden(back)).toBe(back)
    expect(first.garden).toEqual(starter)
  })

  it('rejects impossible gardens without repairing the input',()=>{
    for (const fields of [
      {garden:null}, {garden:undefined}, {garden:[]}, {garden:{stamp:'sun'}},
      {undoGarden:null}, {undoGarden:starter},
      {garden:starter,schema:1}, {garden:starter,courier:'clue'},
      {garden:starter,courier:undefined}, {garden:starter,undoGarden:starter},
      {garden:starter,undoGarden:undefined}, {garden:starter,undoGarden:{...mixed,extra:true}},
      {garden:{...starter,stamp:'rain'}}, {garden:{...starter,then:'pine'}},
      {garden:{...starter,else:null}}, {garden:{...starter,trace:[]}}, {garden:starter,draft:mixed},
    ]) {
      const bad = {...mailbox,...fields}
      expect(()=>restore(bad)).toThrow()
      expect(bad).toStrictEqual({...mailbox,...fields})
    }
  })
})
