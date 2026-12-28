import { describe, expect, it } from 'vitest'
import { beds, stamps } from './gardens'
import { commands, confirmedGarden, example, traceTrail } from './firefly'

describe('Firefly Trails',()=>{
  it('changing one card position changes the answer even with the same final landing',()=>{
    const first=traceTrail(example)
    const second=traceTrail(['moon','flash','flash','home'])
    expect(first.steps.at(-1).to).toBe('home')
    expect(second.steps.at(-1).to).toBe('home')
    expect(first.flashes).toEqual(['bridge','home'])
    expect(second.flashes).toEqual(['bridge','bridge'])
    expect(traceTrail(['flash','flash']).flashes).toEqual(['home','home'])
    expect(traceTrail(['moon','sun','home']).flashes).toEqual([])
    expect(traceTrail([])).toEqual({steps:[],flashes:[]})
    expect(()=>traceTrail(['unknown'])).toThrow()
    expect(()=>traceTrail([...example,'flash'])).toThrow()
  })

  it('reads only a confirmed snapshot, preserving pending work and avoiding mutable references',()=>{
    const garden={stamp:'sun',then:'tower',else:'tower'}
    const local={pending:false,confirmed:true,world:{garden}}
    const pending={...local,pending:true}
    expect(confirmedGarden({})).toBeNull()
    expect(confirmedGarden({local:pending})).toBeNull()
    expect(confirmedGarden({local:{...local,confirmed:false}})).toBeNull()
    expect(confirmedGarden({local:pending,remote:local})).toEqual(garden)
    const copy=confirmedGarden({local})
    copy.then='bridge'
    expect(garden.then).toBe('tower')
  })

  it('matches every route and repeat for all eight layouts and 341 programs each',()=>{
    const programs=[[]]
    for(const path of programs) {
      if(path.length<4) for(const command of commands)programs.push([...path,command])
    }
    expect(programs.length).toBe(341)
    for(const stamp of stamps)for(const yes of beds)for(const no of beds) {
      const garden={stamp,then:yes,else:no}
      for(const path of programs){
        const steps=[], flashes=[]
        let from='home'
        for(const command of path){
          const to=command==='flash'?from:command==='home'?'home':command===stamp?yes:no
          steps.push({command,from,to})
          if(command==='flash') flashes.push(from)
          from=to
        }
        expect(traceTrail(path,garden)).toEqual({steps,flashes})
      }
    }
  })
})
