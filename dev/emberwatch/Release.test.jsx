import { StrictMode } from 'react'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import Release from './Release'

const fixture = vi.hoisted(()=>{
  const app = {options:{projectId:'demo-emberwatch'}}
  return {
    app, auth:{app}, reads:[], listeners:new Map(), docs:new Map(), writes:[],
  }
})
vi.mock('../../src/core/firebase/firebase',()=>({getFirebaseAuth:()=>fixture.auth}))
vi.mock('../../src/core/firebase/firestore',()=>({db:{app:fixture.app}}))
// Route only the project check to the demo. Keep the real repository,
// transaction authorization, store, React card and local read behavior.
vi.mock('./accountStore',async original=>{
  const module = await original()
  return {...module,tabletRepository:module.accountRepository}
})
vi.mock('firebase/firestore',()=>({
  doc:(root,...path)=>({path:[root.path,...path].filter(Boolean).join('/')}),
  onSnapshot(ref,options,next,error) {
    expect(options.includeMetadataChanges).toBe(true)
    fixture.listeners.set(ref.path,{next,error})
    return ()=>fixture.listeners.delete(ref.path)
  },
  runTransaction:(_,fn)=>fn({
    get:async ({path})=>{
      fixture.reads.push(path)
      return {exists:()=>fixture.docs.has(path),data:()=>fixture.docs.get(path)}
    },
    set:(...args)=>fixture.writes.push(args),
  }),
}))

const familyId = 'family', childId = 'first'
const grant = {schema:1,familyId,childId,enabled:true}
const opt = {childId,enabled:true}
const enrolled = 'families/family/settings/buildStudio_first'
const release = 'families/family/settings/emberwatchRelease'
const head = 'families/family/emberwatchWorlds/first'
const mount = (id=childId)=><StrictMode>
  <Release familyId={familyId} childId={id} claim={()=>()=>{}}/>
</StrictMode>
const send = (path,value,meta={})=>act(()=>{
  fixture.listeners.get(path).next({
    data:()=>value,metadata:{fromCache:false,hasPendingWrites:false,...meta},
  })
})

beforeEach(()=>{
  localStorage.clear()
  fixture.auth.app=fixture.app
  fixture.auth.currentUser={uid:familyId,isAnonymous:false}
  fixture.reads.length=fixture.writes.length=0
  fixture.docs.clear()
  fixture.docs.set(enrolled,opt)
  fixture.docs.set(release,grant)
  vi.stubGlobal('navigator',{locks:{request:(_,options,fn)=>Promise.resolve().then(()=>(fn??options)({}))}})
})
afterEach(()=>{
  cleanup()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  expect(fixture.listeners.size).toBe(0)
})

it('requires both fresh settings, verifies them again in the transaction and creates nothing on load',async()=>{
  const access = vi.spyOn(Storage.prototype,'getItem')
  render(mount())
  send(enrolled,opt)
  send(release,grant,{fromCache:true})
  send(release,grant,{hasPendingWrites:true})
  send(enrolled,opt,{fromCache:true})
  send(release,grant)
  expect(access).not.toHaveBeenCalled()
  expect(fixture.reads).toEqual([])
  expect(screen.queryByLabelText('Emberwatch')).toBeNull()
  send(enrolled,opt)
  expect(await screen.findByText('Start my village')).toBeInTheDocument()
  expect(screen.getByText(/Played the tablet trial/)).toBeInTheDocument()
  expect(fixture.reads).toEqual([enrolled,release,head])
  expect(fixture.writes).toEqual([])
  expect(localStorage.length).toBe(0)
  send(release,grant,{fromCache:true})
  expect(screen.queryByLabelText('Emberwatch')).toBeNull()
  send(release,grant)
  expect(await screen.findByText('Start my village')).toBeInTheDocument()
  act(()=>fixture.listeners.get(enrolled).error())
  expect(screen.queryByLabelText('Emberwatch')).toBeNull()
})

it('runs Firefly Trails without starting a village and releases the Studio claim on revocation',async()=>{
  const releaseGame=vi.fn()
  const claim=vi.fn(()=>releaseGame)
  let state=null
  const historyPush=vi.spyOn(history,'pushState').mockImplementation(next=>{state=next})
  vi.spyOn(history,'state','get').mockImplementation(()=>state)
  const back=vi.spyOn(history,'back').mockImplementation(()=>{})
  const modal=HTMLDialogElement.prototype
  const original=[modal.showModal,modal.close]
  modal.showModal=function(){this.open=true}
  modal.close=function(){this.open=false}
  vi.spyOn(HTMLCanvasElement.prototype,'getContext').mockReturnValue({
    createLinearGradient:()=>({addColorStop(){}}),createRadialGradient:()=>({addColorStop(){}}),
    fillRect(){},drawImage(){},beginPath(){},arc(){},stroke(){},
  })
  try{
    render(<Release familyId={familyId} childId={childId} claim={claim}/>)
    send(enrolled,opt)
    expect(screen.queryByText('Firefly Trails')).toBeNull()
    send(release,grant)
    const button=await screen.findByRole('button',{name:'Firefly Trails'})
    claim.mockReturnValueOnce(null)
    fireEvent.click(button)
    expect(historyPush).not.toHaveBeenCalled()
    fireEvent.click(button)
    expect(screen.getByText('Practice garden · This visit only')).toBeInTheDocument()
    expect(screen.getByText('Play my game')).toBeDisabled()
    fireEvent.click(screen.getByText('Clear'))
    expect(screen.getByText('Try')).toBeDisabled()
    fireEvent.click(screen.getByText('Leave'))
    fireEvent.click(screen.getByText('Leave'))
    fireEvent.click(button)
    expect(back).toHaveBeenCalledTimes(1)
    expect(claim).toHaveBeenCalledTimes(2)
    expect(releaseGame).not.toHaveBeenCalled()
    state=null
    fireEvent.popState(window)
    expect(releaseGame).toHaveBeenCalledTimes(1)
    fireEvent.click(button)
    expect(screen.getByText('Try')).toBeEnabled()
    fireEvent.click(screen.getByText('Try'))
    fireEvent.click(screen.getByText('Leave'))
    send(release,{...grant,enabled:false})
    state=null
    fireEvent.popState(window)
    expect(back).toHaveBeenCalledTimes(2)
    expect(screen.queryByLabelText('Firefly Trails')).toBeNull()
    expect(releaseGame).toHaveBeenCalledTimes(2)
    expect(localStorage.length).toBe(0)
    expect(fixture.reads).toEqual([enrolled,release,head])
    expect(fixture.writes).toEqual([])
  } finally {
    ;[modal.showModal,modal.close]=original
  }
})

it.each([
  {schema:2}, {childId:'sibling'}, {familyId:'other'}, {enabled:false}, {expiresAtMs:123},
])('rejects a malformed, misbound or revoked release %o',patch=>{
  render(mount())
  send(enrolled,opt)
  send(release,{...grant,...patch})
  expect(screen.queryByLabelText('Emberwatch')).toBeNull()
  expect(fixture.reads).toEqual([])
})

it.each([enrolled,release])('checks for a racing revocation of %s before reading the world',async path=>{
  fixture.docs.delete(path)
  render(mount())
  send(enrolled,opt)
  send(release,grant)
  expect(await screen.findByText(/Could not verify your village/)).toBeInTheDocument()
  expect(fixture.reads).toEqual([enrolled,release])
  expect(fixture.writes).toEqual([])
})

it('retires stale listeners across a child change and refuses a sibling grant',async()=>{
  const page=render(mount())
  send(enrolled,opt)
  send(release,grant)
  expect(await screen.findByText('Start my village')).toBeInTheDocument()
  const late=fixture.listeners.get(release)
  page.rerender(mount('second'))
  act(()=>late.next({data:()=>grant,metadata:{fromCache:false,hasPendingWrites:false}}))
  send('families/family/settings/buildStudio_second',{...opt,childId:'second'})
  send(release,grant)
  expect(screen.queryByLabelText('Emberwatch')).toBeNull()
  expect(fixture.reads).toEqual([enrolled,release,head])
})

it('refuses a stale login, anonymous user and unrelated app instance',()=>{
  for(const user of [null,{uid:'other',isAnonymous:false},{uid:familyId,isAnonymous:true}]){
    fixture.auth.currentUser=user
    render(mount())
    expect(fixture.listeners.size).toBe(0)
    cleanup()
  }
  fixture.auth.currentUser={uid:familyId,isAnonymous:false}
  fixture.auth.app={...fixture.app}
  render(mount())
  expect(fixture.listeners.size).toBe(0)
})
