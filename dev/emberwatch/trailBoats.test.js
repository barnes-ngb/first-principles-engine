import {describe,it,expect} from 'vitest'
import {blank,market,start,step,steer,lights} from './trailBoats.js'

describe('Boat Calls',()=>{
  it('stops on the example’s second boat, can be rescued and tested again',()=>{
    const chart=market(), rule={Fish:'Sun',Mail:'Sun'}
    const one=step(chart,start(),rule)
    const stuck=step(chart,one,rule)
    expect(stuck.home).toEqual(['Sun'])
    expect(stuck.last).toEqual({load:'Mail',light:'Sun',ok:false})
    expect(step(chart,stuck,rule)).toEqual(stuck)
    expect(steer(chart,stuck,'Moon').home).toEqual(['Sun','Moon'])
    expect(step(chart,start(),blank())).toEqual(start())
    const fixed={...rule,Mail:'Moon'}
    expect(step(chart,step(chart,start(),fixed),fixed).home).toEqual(['Sun','Moon'])
    expect(chart).toEqual(market())
    expect(one.last.ok).toBe(true)
  })
  for(const sun of ['Fish','Mail']){
    for(let mask=0;mask<8;mask++){
      const line=[1,2,4].map(bit=>mask&bit?'Mail':'Fish')
      it('Sun takes '+sun+' · '+line.join(' '),()=>{
        const chart=Object.freeze({sun,line:Object.freeze(line)})
        for(const Fish of lights)for(const Mail of lights){
          const rule=Object.freeze({Fish,Mail})
          let round=start()
          for(const load of line){
            const target=load===sun?'Sun':'Moon'
            const before=round
            round=step(chart,before,rule)
            expect(round).toEqual(steer(chart,before,rule[load]))
            if(rule[load]!==target){
              expect(round.home).toEqual(before.home)
              expect(round.last.ok).toBe(false)
              round=steer(chart,round,target)
            }
            expect(round.home).toEqual([...before.home,target])
          }
          expect(round.home.length).toBe(3)
          expect(step(chart,round,rule)).toBe(round)
          expect(steer(chart,round,'Moon')).toBe(round)
        }
      })
    }
  }
})
