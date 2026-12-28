import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { Trails } from './FireflyTrails'
import { example } from './firefly'
import { starter } from './gardens'

vi.mock('./fireflyScene',()=>({
  stage:()=>()=>{},stops:{home:[],bridge:[],tower:[]},
}))

const saved={program:example,garden:starter}
const changed={stamp:'moon',then:'tower',else:'bridge'}
const button=id=>document.getElementById('fly-'+id)
const tap=id=>fireEvent.click(button(id))
let frames
beforeEach(()=>{
  frames=new Set()
  vi.stubGlobal('requestAnimationFrame',fn=>{frames.add(fn);return fn})
  vi.stubGlobal('cancelAnimationFrame',fn=>frames.delete(fn))
})
afterEach(()=>{cleanup();vi.unstubAllGlobals()})

function finish() {
  for (let i=0;i<5;i++) act(()=>{
    for (const fn of [...frames]) {
      frames.delete(fn)
      fn(i*1200)
    }
  })
}
function setup(initial=null,unread=false) {
  const slot={
    load:vi.fn(()=>saved),
    keep:vi.fn(async(program,garden)=>({program,garden})),
  }
  render(<Trails garden={changed} leave={vi.fn()} initial={initial} slot={slot} active={()=>true} unread={unread}/>)
  return slot
}

it('hides the saved instructions until explicitly editing, including after a garden change',()=>{
  const slot=setup(saved)
  expect(button('step-0')).toBeNull()
  expect(button('expected')).toBeNull()
  tap('mine')
  finish()
  expect(button('step-0')).toBeNull()
  expect(button('expected')).toBeNull()
  tap('bridge')
  tap('home')
  expect(button('status')).toHaveTextContent('You found every flash')
  tap('edit')
  expect(button('step-0')).toHaveTextContent('Moon')
  expect(button('keep')).toBeNull()
  expect(slot.keep).not.toHaveBeenCalled()
})

it('keeps only a tested program and preserves the edit on retry',async()=>{
  const slot=setup()
  slot.keep.mockRejectedValueOnce(Error('full'))
  tap('try')
  expect(button('keep')).toBeNull()
  finish()
  await act(async()=>tap('keep'))
  expect(screen.queryByText('Saved in this browser')).toBeNull()
  await act(async()=>tap('retry'))
  expect(slot.keep).toHaveBeenCalledTimes(2)
  expect(slot.keep).toHaveBeenLastCalledWith(example,changed)
  expect(button('save-status')).toHaveTextContent('Saved in this browser')
})

it('lets a player alternate between copy and original and requires a confirmed tested replacement',async()=>{
  const slot=setup(saved)
  tap('copy')
  tap('try')
  finish()
  tap('step-3')
  tap('left')
  expect(button('keep')).toBeNull()
  tap('try')
  finish()
  tap('mine')
  finish()
  tap('bridge')
  tap('home')
  expect(button('status')).toHaveTextContent('You found every flash')
  tap('edit')
  expect(button('step-3')).toHaveTextContent('Home')
  tap('keep')
  tap('cancel')
  expect(slot.keep).not.toHaveBeenCalled()
  tap('keep')
  await act(async()=>tap('replace'))
  expect(slot.keep).toHaveBeenCalledWith(['moon','flash','flash','home'],starter)
})

it('checks again after a stale save without replacing anything on Retry',async()=>{
  const slot=setup(saved)
  tap('new')
  tap('try')
  finish()
  tap('keep')
  slot.keep.mockRejectedValueOnce(Error('stale'))
  await act(async()=>tap('replace'))
  tap('retry')
  expect(slot.load).toHaveBeenCalledTimes(1)
  expect(slot.keep).toHaveBeenCalledTimes(1)
  expect(button('save-status')).not.toHaveTextContent('Saved in this browser')
  tap('keep')
  expect(button('replace')).toBeEnabled()
  expect(slot.keep).toHaveBeenCalledTimes(1)
})

it('keeps a Firefly round through traveler practice and only enters on request',()=>{
  const onward=vi.fn(),slot={keep:vi.fn()}
  render(<Trails garden={starter} initial={saved} onward={onward} active={()=>true} slot={slot}/>)
  tap('mine')
  finish()
  tap('bridge')
  tap('home')
  const click=label=>fireEvent.click(screen.getByText(label))
  click('Guide a traveler')
  click('Flash Bridge')
  expect(screen.getByText(/Stopped by the river/)).toBeTruthy()
  click('Back to my round')
  expect(button('replay')).toBeTruthy()
  click('Guide a traveler')
  expect(onward).not.toHaveBeenCalled()
  click('Enter village · Follow Pip')
  expect(onward).toHaveBeenCalledOnce()
  expect(slot.keep).not.toHaveBeenCalled()
})
