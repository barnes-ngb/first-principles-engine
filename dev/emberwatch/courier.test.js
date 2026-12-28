import { describe, expect, it } from 'vitest'
import { applyPlan, beginNight, encounter, finishNight, marks, morning, RETREAT, trace, undoPlan } from './rules'
import { restore } from './store'

const village = () => ({...morning(2,2), seen:true, bell:'post'})

describe('Courier’s Lantern',()=>{
  it.each([
    ['post','pine',false], ['pine','post',true],
    ['pine','pine',true], ['post','post',true],
    [undefined,'pine',false], [undefined,'post',false],
  ])('light %s then ring %s, reveal = %s', (shine,bell,revealed)=>{
    for (const gate of [true,false]) {
      const g = {...applyPlan(village(),{shine,bell}),gate}
      beginNight(g)
      expect(trace(g)).toStrictEqual({end:0, rang:false, revealed:false})

      // Even one slow step spanning both markers never reaches past the turn.
      const jump = {...g,clock:10}
      expect(encounter(jump,0)).toMatchObject({shine:revealed,ring:true,retreat:true,outcome:'rang'})
      expect(trace(jump)).toEqual({end:marks[bell],rang:true,revealed})
      const signals = []
      for (const next of [3,3.1,4.41,8,8.1,9.41]) {
        const before = g.clock
        g.clock = next
        const result = encounter(restore(g),before)
        if (result.shine) signals.push(['shine',next])
        if (result.ring) signals.push(['ring',next])
        expect(result.hit).toBeFalsy()
        if (result.outcome) {
          expect(next).toBeCloseTo(marks[bell]+RETREAT+.01)
          expect(result.outcome).toBe('rang')
          break
        }
      }
      expect(signals).toEqual(revealed
        ? [['shine',marks[shine]],['ring',marks[bell]]]
        : [['ring',marks[bell]]])
      expect(trace(restore(g))).toEqual(trace(jump))
      const practice = restore(g)
      finishNight(practice,'rang',true)
      expect(practice.courier).toBeUndefined()
      finishNight(g,'rang',false)
      expect(restore(g).courier).toBe(revealed?'clue':undefined)
      expect(g.gate).toBe(gate)
      expect(trace(g)).toEqual(trace(jump))
    }
  })

  it('restores before and after a light, including a manual chase and the dawn replay',()=>{
    for (const clock of [0,2.999,3,7.9]) {
      const g = {...village(),shine:'pine'}
      beginNight(g)
      g.clock = clock
      const saved = restore(g)
      expect(trace(saved).revealed).toBe(clock>=3)
      expect(encounter({...saved,clock:8},clock).shine).toBe(clock<3)
      finishNight(saved,'chased',false)
      expect(trace(restore(saved))).toEqual({end:clock,rang:false,revealed:clock>=3})
      expect(saved.courier).toBe(clock>=3?'clue':undefined)
      beginNight(saved)
      expect(saved.chaseAt).toBeUndefined()
      expect(trace(restore(saved)).revealed).toBe(false)
    }
  })

  it('edits tonight without rewriting the replay, restores both rules, keeps the mailbox',()=>{
    const g = {...village(),shine:'pine',courier:'mailbox'}
    beginNight(g)
    g.clock = 9.405
    finishNight(g,'rang',false)
    expect(g.courier).toBe('mailbox')
    const next = applyPlan(Object.freeze(g),{bell:'pine'})
    expect(next).toMatchObject({bell:'pine',undoBell:'post',undoShine:'pine',activeShine:'pine',activeBell:'post'})
    expect(next).not.toHaveProperty('shine')
    expect(applyPlan(next,next)).toBe(next)
    expect(undoPlan(restore(next))).toStrictEqual(g)
    beginNight(next)
    expect(restore(next)).not.toHaveProperty('activeShine')
    expect(next.activeBell).toBe('pine')
  })

  it('uses Off for untouched schema 2 and earlier Undo pairs without serializing defaults',()=>{
    const old = {...village(),undoBell:'pine'}
    const saved = restore(old)
    expect(JSON.stringify(saved)).toEqual(JSON.stringify(old))
    expect(undoPlan(saved)).toStrictEqual({...village(),bell:'pine'})
    const change = applyPlan(village(),{shine:'post',bell:'post'})
    expect(undoPlan(restore(change))).toStrictEqual(village())
  })

  it('fails closed on unknown settings, dangling snapshots and out-of-range chase clocks',()=>{
    const g = village()
    for (const bad of [{shine:'off'}, {shine:null}, {activeShine:'pine'}, {undoShine:'post'},
      {courier:'practice'}, {seen:false,bell:undefined,shine:'pine'}, {chaseAt:1},
      ...[-1,3,Infinity,NaN,'1'].map(chaseAt=>({phase:'dawn',activeBell:'pine',outcome:'chased',chaseAt}))]) {
      expect(()=>restore({...g,...bad})).toThrow()
    }
  })
})
