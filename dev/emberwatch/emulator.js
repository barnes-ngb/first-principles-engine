import { initializeApp } from 'firebase/app'
import { initializeAuth, connectAuthEmulator, inMemoryPersistence,
  createUserWithEmailAndPassword, signInWithEmailAndPassword } from 'firebase/auth'
import { collection, doc, initializeFirestore, connectFirestoreEmulator, writeBatch } from 'firebase/firestore'
import { buildStudioOptInDocId } from '../../src/core/types/buildStudio'

if (!import.meta.env.DEV || import.meta.env.VITE_EMBERWATCH_ACCOUNT !== true ||
    location.hostname !== '127.0.0.1' || location.pathname !== '/emberwatch-account.html') {
  throw Error('Dedicated local emulator entry only')
}

const group = new URLSearchParams(location.search).get('group') ?? 'practice'
if (!/^[a-z0-9-]{1,32}$/.test(group)) throw Error('Invalid test group')
const clients = new Map()
const families = new Map()
const path = familyId => 'families/' + familyId
export const buildStudioVersionsCollection = familyId =>
  collection(families.get(familyId), path(familyId), 'buildStudioVersions')
export const buildStudioOptInDoc = (familyId, childId) =>
  doc(families.get(familyId), path(familyId), 'settings', buildStudioOptInDocId(childId))
export const accessDoc = (familyId, childId) =>
  doc(families.get(familyId), path(familyId), 'emberwatchAccess', childId)

export function connect(other) {
  const name = group + (other ? '-other' : '-primary')
  if (!clients.has(name)) clients.set(name, signIn(name))
  return clients.get(name)
}

async function signIn(name) {
  const app = initializeApp({ projectId:'demo-emberwatch', apiKey:'demo-emberwatch' }, name)
  const auth = initializeAuth(app, { persistence:inMemoryPersistence })
  connectAuthEmulator(auth, 'http://127.0.0.1:9197', { disableWarnings:true })
  const db = initializeFirestore(app, { experimentalForceLongPolling:true })
  connectFirestoreEmulator(db, '127.0.0.1', 8187)

  const args = [auth, name+'@emberwatch.invalid', 'synthetic-emulator-only']
  let fresh = true
  try { await createUserWithEmailAndPassword(...args) }
  catch (e) {
    if (e.code !== 'auth/email-already-in-use') throw e
    fresh = false
    await signInWithEmailAndPassword(...args)
  }
  const familyId = auth.currentUser.uid
  families.set(familyId,db)
  // Fixture seeding is exclusive to a newly created synthetic Auth identity.
  // A missing or revoked permission on an existing family always stays closed.
  if (fresh) {
    const batch = writeBatch(db)
    for (const profile of ['A','B','off','disabled']) {
      const childId = 'demo-' + profile.toLowerCase()
      batch.set(buildStudioOptInDoc(familyId,childId), {
        childId, enabled:profile !== 'disabled', updatedAt:new Date().toISOString(),
      })
      batch.set(accessDoc(familyId,childId), {
        familyId, childId, profile, enabled:profile !== 'off',
      })
    }
    await batch.commit()
  }
  return {familyId, db, auth}
}
