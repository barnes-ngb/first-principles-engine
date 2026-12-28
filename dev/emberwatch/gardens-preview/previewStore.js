import { morning } from '../rules.js'
import { restore } from '../store.js'

export const key = 'emberwatch:couriers-gardens:preview:v1'
const marker = key+':started'

export function readPreview(storage, known=false) {
  const raw = storage.getItem(key)
  const started = storage.getItem(marker)
  if ((started !== null && started !== '1') || ((known || started) && raw === null)) {
    throw Error('Missing or unknown save')
  }
  if (raw === null) return null
  if (raw.length > 16384) throw Error('Unrecognized save')
  return {raw,world:restore(JSON.parse(raw))}
}

// Caller owns the exclusive Web Lock for the entire visit. Also compare the
// exact bytes in case storage was cleared or another version touched the key.
export function openPreview(storage, known=false) {
  const existing = readPreview(storage,known)
  let previous = existing?.raw ?? null
  const world = existing?.world ?? {
    ...morning(2,3),seen:true,bell:'post',shine:'pine',gate:true,invested:2,courier:'mailbox',
  }
  let last = existing && JSON.stringify(world)
  function save(candidate) {
    if (storage.getItem(key)!==previous) throw Error('stale')
    const next = JSON.stringify(restore(candidate))
    if (next===last) return
    storage.setItem(key,next)
    previous = last = next
  }
  if (!existing) save(world)
  if (storage.getItem(marker)===null) storage.setItem(marker,'1')
  return {world,save,returnLabel:'Back to preview'}
}
