import {pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {readFileSync} from 'node:fs'
const {chromium}=await import(process.env.PLAYWRIGHT_CORE ? pathToFileURL(process.env.PLAYWRIGHT_CORE).href : 'playwright-core')
const chrome=await chromium.launch({channel:'chrome', headless:true})
const context=await chrome.newContext({offline:true,viewport:null})
const p=await context.newPage()
const cdp=await context.newCDPSession(p)
let issues=[]
p.on('pageerror',e=>issues.push(e.message))
p.on('request',r=>{if(!r.url().startsWith('file:'))issues.push(r.url())})
const path='Emberwatch.html'
console.log('SHA256',createHash('sha256').update(readFileSync(path)).digest('hex'))
async function size(width,height){
 await cdp.send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:true})
 await cdp.send('Emulation.setTouchEmulationEnabled',{enabled:true})
}
async function tap(x,y){
 const b=await p.locator('#world').boundingBox()
 const touchPoints=[{x:b.x+x*b.width/480,y:b.y+y*b.height/270}]
 await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints})
 await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})
}
const click=name=>p.getByRole('button',{name,exact:true}).click({timeout:2500})
const idle=()=>p.waitForFunction(()=>!route.length,null,{timeout:5000})
const act=async(x,y)=>{await tap(x,y);await idle()}
const state=()=>p.evaluate(()=>JSON.parse(localStorage.getItem(KEY)).world)
const failWrites=()=>p.evaluate(()=>{
 window.originalWrite=Storage.prototype.setItem
 Storage.prototype.setItem=()=>{throw Error('Full')}
})
const allowWrites=()=>p.evaluate(()=>{Storage.prototype.setItem=window.originalWrite})
const target=async()=>{const v=await p.evaluate(()=>({W:innerWidth,H:innerHeight,body:[document.body.scrollWidth,document.body.scrollHeight],overflow:[...document.querySelectorAll('button:not([hidden])')].filter(b=>b.getBoundingClientRect().right>innerWidth+1).map(b=>b.innerText)}));console.log(v);assert.deepEqual(v.overflow,[]);assert.deepEqual(v.body,[v.W,v.H])}
try{
 await size(1180,820);await p.goto(pathToFileURL(path).href);await target()
 await act(90,133);await act(251,77);await act(219,170)
 const built=await state();assert.equal(built.invested,2);assert.equal(built.wood,0)
 await click('Try a rule');await click('3 logs');await click('Start test')
 for(const wh of [[800,1280],[1024,600],[844,390],[390,844],[1180,820]]){await size(...wh);await target()}
 await click('Start night');await click('Start night anyway')
 await p.waitForTimeout(1000)
 const m=await p.evaluate(()=>raider());await tap(m.x,m.y-10)
 assert.equal(await p.evaluate(()=>g.outcome),'chased')
 assert.deepEqual(await state(),{...built,clock:(await state()).clock})
 const beforePrice=await state()
 await failWrites();await click('Apply');await click('Apply to my village')
 assert.deepEqual(await state(),beforePrice)
 assert.equal(await p.evaluate(()=>world.price),2)
 await allowWrites();await click('Retry')
 const applied=await state();assert.equal(applied.price,3);assert.equal(applied.invested,2);assert.equal(applied.gate,true)
 await act(219,172);await click('Keep the gate');assert.equal((await state()).gate,true)
 await act(219,172);await click('Take it down')
 assert.equal((await state()).wood,2);assert.equal((await state()).gate,false)
 await act(219,172);assert.equal((await state()).gate,false)
 await act(403,99);await act(219,172)
 const s=await state()
 assert.equal(s.wood,0);assert.equal(s.invested,3)
 await p.reload();await click('Continue')
 assert.equal((await state()).gate,true)
 await act(219,172);await click('Take it down')
 assert.equal((await state()).wood,3)
 console.log('Practice creature, Apply, old price refund, rebuild at new price, reload and refund passed.')
 await click('Pause and save');await click('Save & leave');await click('New village');await click('Keep my village');await click('Continue')
 assert.equal((await state()).wood,3)
 await click('Pause and save');await click('Save & leave');await click('New village');await click('Replace village')
 assert.equal((await state()).wood,0)
 // Exercise the real day clock with deterministic fast-forward, then reload a damaged camp.
 await p.evaluate(()=>{g.started=true;for(let i=0;i<801;i++)tick(.1)})
 assert.equal((await state()).phase,'night')
 await p.evaluate(()=>{for(let i=0;i<171;i++)tick(.1)})
 assert.equal((await state()).damage,true)
 await p.reload();await click('Continue');await act(219,170)
 assert.equal((await state()).invested,0)
 await act(219,170);await click('Take it down');assert.equal((await state()).wood,0)
 await act(402,50);assert.equal((await state()).seen,true)
 console.log('Reset protection, automatic day/night, loss, reload, repair, zero refund and tower passed.')
 const home=await state()
 assert.equal(home.bell,'post')
 for(const [id,t] of [['pine',3],['post',8]]){
  assert.deepEqual(await p.evaluate(([id,t])=>[
   crossed(id,0,t-.01),crossed(id,t-.01,t),crossed(id,t-.01,t+.01),crossed(id,t,t+.01)
  ],[id,t]),[false,true,true,false])
 }
 const finish=()=>p.evaluate(()=>{for(let i=0;i<100;i++)tick(.1)})
 await tap(244,144);await click('Pine');await click('Try');await finish()
 assert.equal(await p.evaluate(()=>g.outcome),'rang')
 await click('Try again');await click('Gatepost');await click('Try');await finish()
 assert.equal(await p.evaluate(()=>previousTrail),3)
 await click('Leave test');assert.deepEqual(await state(),home)
 await click('Bell');await click('Pine');await click('Try');await finish()
 await failWrites();await click('Apply');await click('Apply to my village')
 assert.equal(await p.evaluate(()=>world.bell),'post')
 await click('Cancel');await allowWrites()
 assert.deepEqual(await state(),home)
 await click('Apply');await click('Apply to my village')
 const changed={...home,bell:'pine',undoBell:'post'}
 assert.deepEqual(await state(),changed)
 await p.reload();await click('Continue');await click('Bell');await click('Undo')
 assert.deepEqual(await state(),home)
 await click('New day');await click('Start night');await click('Start night anyway');await finish()
 assert.equal((await state()).outcome,'rang')
 assert.equal((await state()).lit,true)
 console.log('Both failed writes, marker boundaries, retry, cancel, replay, leave, apply, undo and open gate passed.')
 assert.deepEqual(issues,[])
}finally{await chrome.close()}
