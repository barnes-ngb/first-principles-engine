import { traceTrail } from './firefly.js'
import { validGarden } from './gardens.js'

function decode(raw,owner) {
  if (raw===null) return null
  if (raw.length>2048) throw Error('Invalid game')
  const row=JSON.parse(raw)
  if (row?.schema!==1 || row.owner!==owner || Object.keys(row).length!==5 ||
      typeof row.revision!=='string' || !/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(row.revision) ||
      !validGarden({schema:2,courier:'mailbox',garden:row.garden}) ||
      !Array.isArray(row.program) || !traceTrail(row.program,row.garden).flashes.length) {
    throw Error('Invalid game')
  }
  return row
}

// One slot per authorized child in this browser. The revision also prevents an
// older tab overwriting an intervening edit that happens to restore the same cards.
export function fireflySlot({familyId,childId},active) {
  if (![familyId,childId].every(id=>typeof id==='string' && /^[\w-]+$/.test(id))) throw Error('Invalid profile')
  const owner=familyId+'/'+childId
  const key='emberwatch:firefly:v1:'+owner
  let observed
  function check() {
    if (!active()) throw Error('Closed visit')
  }
  function load() {
    check()
    const raw=localStorage.getItem(key)
    const row=decode(raw,owner)
    observed=raw
    return row
  }
  async function keep(program,garden) {
    check()
    const expected=observed
    if (expected===undefined) throw Error('Unread slot')
    const next=JSON.stringify({schema:1,owner,revision:crypto.randomUUID(),program,garden})
    const row=decode(next,owner)
    return navigator.locks.request(key,{ifAvailable:true},lock=>{
      check()
      if (!lock) throw Error('Busy')
      if (localStorage.getItem(key)!==expected) throw Error('stale')
      localStorage.setItem(key,next)
      const actual=localStorage.getItem(key)
      if (actual===expected) throw Error('Write failed')
      if (actual!==next) throw Error('stale')
      observed=next
      return row
    })
  }
  return {load,keep}
}
