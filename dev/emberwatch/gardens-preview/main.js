import { mountValley } from '../valley.js'
import * as tools from '../gardenEditor.js'
import { key, openPreview, readPreview } from './previewStore.js'
import './style.css'

const el = id => document.getElementById(id)
const intro = el('intro')
const host = el('village')
const play = el('play')
const retry = el('retry')
let leave
let known = false

function blocked(message) {
  el('message').textContent = message
  play.hidden = true
  retry.hidden = false
}
function inspect() {
  if (!navigator.locks) {
    blocked('Open this page in a current browser over HTTPS to protect your save.')
    return
  }
  try {
    const existing = readPreview(localStorage,known)
    known = Boolean(existing)
    el('message').textContent = existing ? 'Your village is ready.' : 'A village with a mailbox is waiting.'
    play.textContent = existing ? 'Continue' : 'Start'
    play.disabled = play.hidden = false
    retry.hidden = true
  } catch {
    blocked('This browser could not read the village. Check site storage. Any existing save stays untouched.')
  }
}

async function enter() {
  play.disabled = true
  try {
    await navigator.locks.request(key,{ifAvailable:true}, async lock=>{
      if (!lock) {
        blocked('This village is open in another tab. Save and leave there, then retry.')
        return
      }
      const visit = openPreview(localStorage,known)
      known = true
      let end
      const done = new Promise(resolve=>{end=resolve})
      intro.hidden = true
      host.hidden = false
      let game
      try {
        game = mountValley(host,visit,end,tools)
        leave = end
        // Registered after the game's synchronous checkpoint.
        window.addEventListener('pagehide',end)
        await done
      } finally {
        window.removeEventListener('pagehide',end)
        game?.stop()
        leave = null
        host.hidden = true
        intro.hidden = false
      }
      inspect()
      play.focus()
    })
  } catch {
    blocked('Could not open and save the village. Check site storage or free up space, then retry.')
  }
}
play.onclick = enter
retry.onclick = inspect
window.addEventListener('pageshow',event=>{if (event.persisted && !leave) inspect()})
inspect()
