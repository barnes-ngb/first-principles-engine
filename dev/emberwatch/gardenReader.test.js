import { expect, it, vi } from 'vitest'
import { mountValley } from './valley'
import { morning } from './rules'
import { restore } from './store'

it('reopens gardens without the editor and keeps both rules through ordinary village play',()=>{
  const host = document.createElement('div')
  const world = {...morning(2,3),phase:'dawn',outcome:'rang',activeBell:'post',bell:'post',
    seen:true,courier:'mailbox',garden:{stamp:'sun',then:'tower',else:'bridge'},
    undoGarden:{stamp:'moon',then:'tower',else:'tower'}}
  const save = vi.fn(candidate=>restore(candidate))
  const canvas = vi.spyOn(HTMLCanvasElement.prototype,'getContext').mockReturnValue({
    fillRect(){},drawImage(){},getImageData:()=>({data:[]}),createRadialGradient:()=>({addColorStop(){}}),
  })
  let game
  try {
    game = mountValley(host,{world:restore(world),save},vi.fn())
    const get = id=>host.shadowRoot.getElementById(id)
    get('menu').close = ()=>{}
    expect(get('invite').textContent).toContain('Tonight')
    expect(get('action').textContent).toBe('New day')
    expect(save).not.toHaveBeenCalled()
    get('action').click()
    expect(save).toHaveBeenCalledTimes(1)
    expect(save.mock.results[0].value).toMatchObject({
      day:4,phase:'day',garden:world.garden,undoGarden:world.undoGarden,
    })
    expect(get('invite').textContent).toContain('Tonight')
    expect(get('garden')).toBeNull()
    expect(world.day).toBe(3)
  } finally {
    game?.stop()
    canvas.mockRestore()
  }
})
