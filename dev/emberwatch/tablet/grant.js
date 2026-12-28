import { doc, runTransaction } from 'firebase/firestore'
import { accountStore, tabletRepository } from '../accountStore'

function verify(ok) {
  if (!ok) throw Error('Access unavailable')
}

const hex = bytes => Array.from(bytes,n=>n.toString(16).padStart(2,'0')).join('')
async function digest(secret) {
  return hex(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(secret))))
}
export function normalize(code) {
  const raw = code.replace(/[\s-]/g,'')
  verify(/^[a-zA-Z2-9]{26}$/.test(raw))
  const value = raw.toUpperCase()
  verify(/^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]+$/.test(value))
  return value
}

export function eligible(grant,familyId) {
  return grant?.schema === 1 && Object.keys(grant).length === 7 &&
    grant.familyId === familyId && typeof grant.childId === 'string' &&
    /^[\w-]+$/.test(grant.childId) && grant.enabled === true &&
    Number.isSafeInteger(grant.expiresAtMs) && Date.now() < grant.expiresAtMs
}

export function enrolled(opt,childId) {
  return opt?.enabled === true && opt.childId === childId
}

export const deviceKey = uid => 'emberwatch:tablet:'+uid

// Persist before consuming the code so a lost acknowledgement is recoverable.
// A second tab cannot replace the browser secret during redemption.
export async function unlock(db,familyId,current,code) {
  const key = deviceKey(familyId)
  const pairing = code !== undefined
  const codeHash = pairing ? await digest(normalize(code)) : null
  const capability = doc(db,'families',familyId,'settings','emberwatchTrial')
  return navigator.locks.request(key,async()=>{
    verify(current())
    let secret = localStorage.getItem(key)
    if (!secret && pairing) {
      secret = hex(crypto.getRandomValues(new Uint8Array(32)))
      localStorage.setItem(key,secret)
    }
    if (!secret) return null
    verify(/^[a-f0-9]{64}$/.test(secret))
    const deviceHash = await digest(secret)
    function bound() {
      try { return current() && localStorage.getItem(key) === secret }
      catch { return false }
    }
    return runTransaction(db,async tx=>{
      verify(bound())
      const grant = (await tx.get(capability)).data()
      if (!pairing && grant?.deviceHash !== deviceHash) return null
      verify(eligible(grant,familyId) && (pairing
        ? grant.deviceHash === null && grant.codeHash === codeHash
        : grant.deviceHash === deviceHash && grant.codeHash === null))
      const {childId,expiresAtMs} = grant
      const enrollment = doc(db,'families',familyId,'settings','buildStudio_'+childId)
      const opt = (await tx.get(enrollment)).data()
      verify(bound() && enrolled(opt,childId) && eligible(grant,familyId))
      if (pairing) tx.update(capability,{codeHash:null,deviceHash})

      const allowed = () => bound() && Date.now() < expiresAtMs
      const validGrant = g => eligible(g,familyId) && g.childId === childId &&
        g.expiresAtMs === expiresAtMs && g.deviceHash === deviceHash && g.codeHash === null
      const validOpt = o => enrolled(o,childId)
      const authorize = (o,g) => validOpt(o) && validGrant(g)
      const repository = tabletRepository({
        db,familyId,childId,enrollment,capability,authorize,allowed,
      })
      return {
        scope:{familyId,childId},allowed,expiresAtMs,
        checks:[[capability,validGrant],[enrollment,validOpt]],
        store:accountStore({repository,allowed,storage:()=>localStorage}),
      }
    },{maxAttempts:3})
  })
}
