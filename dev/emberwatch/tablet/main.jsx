import { createRoot } from 'react-dom/client'
import { flushSync } from 'react-dom'
import { initializeApp } from 'firebase/app'
import {
  browserLocalPersistence, initializeAuth, onAuthStateChanged,
  signInWithEmailAndPassword, signOut,
} from 'firebase/auth'
import { getFirestore, getDocFromServer, onSnapshot } from 'firebase/firestore'
import { Card, StudioSession } from '../Card'
import { deviceKey, unlock } from './grant'
import './style.css'

const app = initializeApp(__TABLET_CONFIG__)
const auth = initializeAuth(app,{persistence:browserLocalPersistence})
const db = getFirestore(app)
const root = createRoot(document.getElementById('root'))
let stop = ()=>{}
const claim = () => ()=>{} // No competing Studio games in this entry.

function render(content,exit) {
  flushSync(()=>root.render(<main>
    <header><strong>Emberwatch</strong>{exit && <button onClick={exit}>Sign out</button>}</header>
    {content}
  </main>))
}

function Login({error}) {
  async function submit(e) {
    e.preventDefault()
    const {email,password} = e.currentTarget.elements
    const signingIn = signInWithEmailAndPassword(auth,email.value.trim(),password.value)
    render(<p>Signing in…</p>)
    try { await signingIn }
    catch {
      if (!auth.currentUser) render(<Login error/>)
    }
  }
  return <form onSubmit={submit}>
    <h1>Family sign-in</h1>
    <label>Family email<input name="email" type="email" autoComplete="username" required/></label>
    <label>Password<input name="password" type="password" autoComplete="current-password" required/></label>
    {error && <p role="alert">Couldn’t sign in. Check your email, password and connection.</p>}
    <button>Sign in</button>
  </form>
}

function Pair({start,error}) {
  return <form onSubmit={e=>{
    e.preventDefault()
    start(e.currentTarget.elements.code.value)
  }}>
    <h1>Pair this tablet</h1>
    <p>Ask a parent to enter the one-time code in the Chrome profile you’ll use to play.</p>
    <label>Pairing code<input name="code" type="password" autoComplete="off" required/></label>
    {error && <p role="alert">Couldn’t pair. Check the family account, new code and connection.
      If you already paired, try again without a code.</p>}
    <button>Pair this tablet</button>
    {error && <button type="button" onClick={()=>start()}>Retry verification</button>}
  </form>
}

async function logout() {
  stop()
  render(<p>Signing out…</p>)
  try { await signOut(auth) }
  catch { render(<p>Couldn’t sign out. Please try again.</p>,logout) }
}

function start(code) {
  stop()
  const uid = auth.currentUser?.uid
  if (!uid) return render(<Login/>)
  if (document.hidden) return render(<p>Paused</p>,logout)
  const cleanup = []
  let active = true
  const current = () => active && auth.currentUser?.uid === uid
  stop = () => {
    active = false
    cleanup.splice(0).forEach(fn=>fn())
  }
  function lock() {
    if (!current()) return
    stop()
    render(<section>
      <p role="alert">Can’t verify tablet access. Check your connection or ask a parent if the trial is still open.</p>
      <button onClick={()=>start()}>Retry verification</button>
    </section>,logout)
  }
  render(<p>Checking tablet…</p>,logout)
  const timeout = setTimeout(lock,20000)
  cleanup.push(()=>clearTimeout(timeout))
  unlock(db,uid,current,code).then(session=>{
    if (!current()) return
    if (!session) {
      clearTimeout(timeout)
      return render(<Pair start={start}/>,logout)
    }
    if (!session.allowed()) return lock()

    // Require both server snapshots before mounting. Cache fallback, a stale
    // response, loss of connectivity or an expired/replaced grant closes play.
    const verified = new Set()
    let mounted = false
    const expiry = setTimeout(lock,session.expiresAtMs-Date.now())
    cleanup.push(()=>clearTimeout(expiry))
    for (const [ref,valid] of session.checks) {
      cleanup.push(onSnapshot(ref,{includeMetadataChanges:true},snapshot=>{
        if (!current()) return
        if (snapshot.metadata.fromCache || snapshot.metadata.hasPendingWrites) {
          if (mounted) lock()
          return
        }
        if (!session.allowed() || !valid(snapshot.data())) return lock()
        verified.add(ref)
        if (!mounted && verified.size === session.checks.length) {
          clearTimeout(timeout)
          mounted = true
          render(<StudioSession.Provider value={session}>
            <Card {...session.scope} claim={claim}/>
            <p>Pause and tap <b>Save &amp; leave</b>. Wait for “Saved to your account” before you go.</p>
          </StudioSession.Provider>,logout)
        }
      },lock))
    }
    const refresh = setInterval(async()=>{
      const deadline = setTimeout(lock,10000)
      try {
        await Promise.all(session.checks.map(async ([ref,valid])=>{
          const snapshot = await getDocFromServer(ref)
          if (!session.allowed() || snapshot.metadata.hasPendingWrites || !valid(snapshot.data())) lock()
        }))
      } catch { lock() }
      finally { clearTimeout(deadline) }
    },30000)
    cleanup.push(()=>clearInterval(refresh))
  }).catch(()=>{
    if (!current()) return
    if (code === undefined) return lock()
    clearTimeout(timeout)
    render(<Pair start={start} error/>,logout)
  })
}

onAuthStateChanged(auth,()=>start())
window.addEventListener('storage',e=>{
  if (auth.currentUser && (!e.key || e.key===deviceKey(auth.currentUser.uid))) start()
})
window.addEventListener('offline',()=>{ if (auth.currentUser) start() })
window.addEventListener('pageshow',e=>{ if (e.persisted) start() })
document.addEventListener('visibilitychange',()=>{
  // Let the valley checkpoint its progress first.
  if (auth.currentUser) setTimeout(()=>start(),0)
})
