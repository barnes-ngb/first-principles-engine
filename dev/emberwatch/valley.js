// One canvas, clock and rule engine for practice and ordinary play.
// Art, touch routes and encounter timing from prototypes/first-night.
import { colors, hood, imp } from './valleySprites.js'
import { openRiver } from './outingScreen.js'
import { nextMove } from './pipMove.js'
import { finishStock } from './outing.js'
import template from './valley.html?raw'
import { plantings } from './gardens.js'
import { morning, DAY, NIGHT, marks, encounter, RETREAT, trace, applyPlan, undoPlan, beginNight, finishNight } from './rules.js'

// The standalone preview and the loopback account fixture supply the editor.
// Ordinary builds retain garden saves without importing the editor module.
export function mountValley(host, visit, leave, gardenTools, outing, fromTrail, busyNight) {
const trails=outing && busyNight && import.meta.env.VITE_EMBERWATCH_TRAIL==='true'
const gardensEnabled=Boolean(gardenTools)
const root = host.shadowRoot ?? host.attachShadow({ mode:'open' })
root.innerHTML = template
const $ = id => root.getElementById(id)
const events = new AbortController()
let frameId, spoken, stopped = false
function listen(target, name, fn) {
 target.addEventListener(name, fn, {signal:events.signal})
}
const canvas=$('world'), W=480,H=270;
let ctx=canvas.getContext('2d');
const PI=Math.PI,sin=Math.sin,cos=Math.cos,floor=Math.floor,round=Math.round,abs=Math.abs;
const icons={
 lantern:'<path d="M8 6V5a4 4 0 0 1 8 0v1M5 7h14l-1 12H6Zm0 14h14" fill="#623c2e" stroke="#f5ba6c"/><path d="M9 10h6v7H9z" fill="#fff090" stroke="#ffbc40"/>',
 shutter:'<path d="M8 6V5a4 4 0 0 1 8 0v1M5 7h14l-1 12H6Zm0 14h14" fill="#422e29" stroke="#e6ad67"/><path d="M9 11h6m-6 4h6" stroke="#b98657"/>',
 bag:'<path d="M7 11V9a5 6 0 0 1 10 0v2" stroke="#d58441"/><rect x="2" y="9" width="20" height="12" rx="3" fill="#984b35" stroke="#ffac53"/><path d="M3 10l9 6 9-6" stroke="#f7bb6c"/><path d="M12 14v3" stroke="#ffe990"/>',
 mail:'<rect x="2" y="5" width="20" height="14" rx="2" fill="#fff3b7" stroke="#eabb70"/><path d="M3 7l9 7 9-7" stroke="#95442f"/>',
 pine:'<path d="M12 2 5 11h3l-5 7h18l-5-7h3Z" fill="#438871"/><path d="M12 18v4"/>',
 post:'<path d="M6 21V6l6-4 6 4v15M4 9h16v4H4z" fill="#b37943"/>',
 bell:'<path d="M5 16v-6a7 7 0 0114 0v6l2 2H3zM10 21h4" fill="#f2ac34" stroke="#ffdf83"/>',
 log:'<path fill="#ae5a32" stroke="#633524" d="M2 14L14 4Q23 3 22 12L10 21Z"/><path stroke="#ffb756" stroke-width="2" d="M4 13L16 5M11 17L21 9"/><circle cx="7" cy="17" r="5" fill="#f9c270" stroke="#733d25" stroke-width="2"/><circle cx="7" cy="17" r="2" fill="#bf7040"/>',
 sun:'<circle cx="12" cy="12" r="5" fill="currentColor"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1 1m12 12 1 1M5 19l1-1M18 6l1-1"/>',
 moon:'<path d="M20 15A9 9 0 0 1 9 3a9 9 0 1 0 11 12Z" fill="currentColor"/>',
 pause:'<path stroke-width="4" d="M8 5v14M16 5v14"/>',
 sound:'<path d="M3 9h4l5-5v16l-5-5H3zM16 8q4 4 0 8M19 5q7 7 0 14"/>',
 rule:'<path d="M4 6h5m4 0h7M4 12h10m4 0h2M4 18h2m4 0h10"/><circle cx="11" cy="6" r="2"/><circle cx="16" cy="12" r="2"/><circle cx="8" cy="18" r="2"/>',
 hit:'<path d="M4 20L16 8M7 5l6-3 8 8-4 4-8-8Z"/>',
 check:'<path d="m4 12 5 5L20 6"/>',leave:'<path d="M10 5l-7 7 7 7M3 12h12q5 0 5-5"/>'
};
function icon(k){return '<svg viewBox="0 0 24 24" aria-hidden="true" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" fill="none">'+icons[k]+'</svg>'}
$('timber').innerHTML=icon('log');$('pause').innerHTML=icon('pause');$('hint').innerHTML=icon('sound');

// A hand-drawn tile-scale landscape. Cache the static layers for low-power tablets.
let seed=4629;
function rand(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}
const int=n=>floor(rand()*n),pick=a=>a[int(a.length)];
function box(x,y,w,h,c){ctx.fillStyle=c;ctx.fillRect(round(x),round(y),round(w),round(h))}
function oval(x,y,rx,ry,c){
 for(let j=-ry;j<=ry;j++){const dx=round(rx*Math.sqrt(1-j*j/(ry*ry)));box(x-dx,y+j,2*dx+1,1,c)}
}
function line(x,y,X,Y,c,width=1){
 const n=Math.max(1,Math.ceil(Math.max(abs(X-x),abs(Y-y))));
 for(let i=0;i<=n;i++)box(x+(X-x)*i/n,y+(Y-y)*i/n,width,width,c);
}
function glow(x,y,r,c){
 const g=ctx.createRadialGradient(x,y,0,x,y,r);g.addColorStop(0,c);g.addColorStop(1,'transparent');
 ctx.fillStyle=g;ctx.fillRect(x-r,y-r,r*2,r*2)
}
function shadow(x,y,r){oval(x,y,r,Math.ceil(r*.32),'#122e3860')}
function rock(x,y,s){
 shadow(x+1,y,s+1);oval(x,y-2,s,Math.ceil(s*.7),'#36475a');
 oval(x,y-3,s-1,Math.ceil(s*.6),'#6e8491');oval(x-1,y-4,s-2,Math.ceil(s*.42),'#99adab');
 box(x-s+2,y-5,s,2,'#cad0b4');box(x+1,y-2,s-1,2,'#4b6274')
}
function pine(x,y,s,shade){
 const p=shade?['#143740','#165251','#207065','#378771','#62a168']:['#163d42','#205c50','#2b7957','#50a653','#97c95c'];
 box(x-3,y-12,7,13,'#422d2b');box(x-2,y-12,3,12,'#99603b');
 for(let i=0;i<3;i++){
  let wide=floor(s*(.34-.045*i)),base=y-6-floor(i*s*.21),tall=round(s*.48);
  for(let j=0;j<tall;j+=2){
   let w=round(wide*(1-j/tall))+int(2);
   box(x-w,base-j,2*w+1,2,p[0]);
   if(j>1){box(x-w+1,base-j,w*2-1,2,p[1]);box(x-w+1,base-j,w+int(3),2,p[2]);box(x-w+1,base-j,Math.max(1,w*.65),2,p[3]);if(j%4===0)box(x+Math.floor(w*.42),base-j,2,2,p[2]);}
   if(j>3&&j%6===0)box(x-w,base-j,Math.max(1,w*.4),2,p[4]);
  }
  for(let k=-2;k<=2;k++)box(x+round(k*wide*.38)-1,base+1,3,2+int(3),p[0])
 }
}
function bush(x,y,r,deep=false){
 const p=deep?['#164d44','#267056','#3f9252','#75b255']:['#275642','#45863c','#78ad3c','#a8d94f'];
 oval(x,y,r,Math.ceil(.57*r),p[0]);
 for(let j=0;j<9;j++){
  const a=j*PI/8,X=x+round(cos(a)*r*.73),Y=y-round(sin(a)*r*.55),k=Math.ceil(r*.43);
  oval(X,Y,k,k,p[0]);oval(X,Y-1,k-1,k-1,p[1]);oval(X-1,Y-2,k-2,k-2,p[2]);box(X-2,Y-k,3,1,p[3])
 }
}
function oak(x,y,s){
 box(x-4,y-32,9,31,'#4e392e');box(x-3,y-28,4,27,'#935032');
 line(x-2,y-12,x-11,y-22,'#63432c',4);line(x+2,y-14,x+13,y-24,'#593930',3);
 bush(x,y-24,s,true);bush(x-s*.5,y-26,s*.68);bush(x+6,y-30,s*.64);
 bush(x-2,y-38,s*.75)
}
function post(x,y,h=16){
 box(x-4,y-h,9,h+1,'#4c302c');box(x-3,y-h,7,h-1,'#8f5234');
 box(x-3,y-h,3,h-2,'#c2773e');box(x-2,y-h,1,h-6,'#e39852');
 box(x-3,y-h-2,7,3,'#673b2b');box(x-2,y-h-2,5,2,'#eeb46c');
 box(x-2,y-5,2,2,'#522f28')
}
function house(x,y){
 shadow(x+3,y,37);box(x-28,y-35,57,36,'#452c31');box(x-25,y-31,51,26,'#dda158');
 box(x-24,y-26,48,18,'#f3c879');
 for(let k=-27;k<29;k+=13){box(x+k,y-29,4,29,'#7a4031');box(x+k,y-25,1,22,'#ac633b')}
 for(let k=-24;k<25;k+=8){box(x+k,y-5,7,5,'#71646a');box(x+k,y-5,7,2,'#bd9e81')}
 box(x-6,y-19,13,20,'#462739');box(x-4,y-17,9,17,'#905132');
 box(x-3,y-17,2,16,'#bd723f');box(x+2,y-9,2,2,'#ffe488');box(x-8,y,17,2,'#b18156');
 for(let k of [-18,18]){
  box(x+k-6,y-19,13,12,'#66302a');box(x+k-4,y-17,9,8,'#ff9739');
  box(x+k-3,y-16,7,6,'#ffe573');box(x+k,y-18,1,10,'#ac5831');box(x+k-4,y-14,9,1,'#ac5831');box(x+k-7,y-7,15,2,'#985336')
 }
 box(x+13,y-57,10,21,'#503334');box(x+14,y-56,7,16,'#a15e48');box(x+12,y-59,12,4,'#df9470');
 for(let j=0;j<=27;j++){
  let w=18+floor(j*.58);box(x-w-2,y-49+j,2*w+5,5,'#532936');
  box(x-w,y-49+j,2*w+1,1,['#993344','#e05637','#e05637','#d24130','#b63732'][j%5]);
  if(j%5>0)for(let k=-w+1;k<w-2;k+=7)box(x+k,y-49+j,2,1,'#bb3534');
  box(x-w,y-49+j,2,1,'#ff9651')
 }
 box(x-20,y-51,41,3,'#96343a');box(x-19,y-51,39,1,'#ffa257');
 for(let i=0;i<15;i++){box(x-i,y-38+i,i*2+1,2,'#673135');if(i>3)box(x-i+4,y-38+i,2*i-7,1,'#f3bd6b')}
 line(x-16,y-22,x,y-39,'#f48843',2);line(x,y-39,x+16,y-22,'#c84c33',2);
 box(x-2,y-30,5,5,'#804032');box(x-1,y-29,3,3,'#ffdd6a')
}
function river(y){return 324+sin((y-130)/32)*17+sin(y/13)*3}
function bank(y){return 21+sin(y/20)*2}
const bridgeY=126,gate={x:219,y:180},lamp={x:211,y:116};
const logs=[[90,133],[251,77],[403,99],[390,165],[433,139]];
function paintMap(){
 const map=document.createElement('canvas');map.width=W;map.height=H;
 const main=ctx;ctx=map.getContext('2d');seed=4629;
 box(0,0,W,H,'#8fc350');
 for(let i=0;i<490;i++){
  const x=int(W),y=int(H);
  oval(x,y,6+int(26),4+int(12),pick(['#a6cd53','#73b550','#5b9e4a','#d3da58'])+'70')
 }
 function trail(a,b,x,y,r){
  for(let i=0;i<=100;i++){
   let X=a+(x-a)*i/100,Y=b+(y-b)*i/100;
   oval(X,Y,r+int(4),r-1+int(3),'#bdaf55');oval(X,Y,r,r-2,'#e4be6d')
  }
 }
 trail(151,80,165,134,10);trail(161,132,220,153,10);trail(219,151,219,196,10);
 trail(218,192,186,228,11);trail(186,228,222,275,11);
 trail(196,142,275,126,10);trail(272,126,355,126,10);trail(355,126,408,112,8);
 for(let i=0;i<320;i++){let x=int(440),y=int(H);if(ctx.getImageData(x,y,1,1).data[0]===228)box(x,y,int(4)+1,1,pick(['#f9d989','#d7ab5e']))}
 const base=ctx.getImageData(0,0,W,H).data;
 for(let i=0;i<4900;i++){
  let x=int(W),y=int(H);if(base[(y*W+x)*4]>210)continue;
  box(x,y,1+int(4),1,pick(['#5d9b45','#9bcc56','#bedb5e','#7bb249']));
  if(i%6===0){box(x,y-1,1,2,'#629d3e');box(x+2,y-1,1,2,'#c9dc5e');box(x+3,y-2,1,1,'#c9dc5e')}
  if(i%23===0){box(x,y,1,3,'#498647');box(x-1,y,3,1,pick(['#ffe669','#fff4bb','#ffa763','#efe2fa']));}
 }
 for(let y=0;y<H;y++){
  let x=round(river(y)),r=round(bank(y))+int(2);
  for(let [offset,color] of [[6,'#629142'],[4,'#714d36'],[2,'#bd8546'],[0,'#235977'],[-2,'#62dcd1'],[-4,'#32b9bd'],[-7,'#248eb1'],[-11,'#287ba5']])box(x-r-offset,y,2*(r+offset),1,color)
  if(y%3===0)box(x+int(30)-15,y,int(10)+2,1,'#72d9da77')
 }
 for(let y=4;y<274;y+=6)for(let d of [-1,1]){
  let x=river(y)+d*(bank(y)+2+int(5)); if(int(3)===1)rock(x,y,3+int(4));else box(x,y,2,4,'#537637')
 }
 for(let x=284;x<357;x+=6){box(x,115,6,28,'#58382b');box(x,116,5,23,'#c57d46');box(x,117,2,21,'#edab5d');box(x,139,5,2,'#895031')}
 for(let y of [119,141]){box(282,y-5,77,3,'#70412b');box(282,y-6,77,2,'#f3b256');for(let x of [285,304,337,356])post(x,y,9)}
 for(let x=0;x<480;x+=8)if(abs(river(28)-x)>32){shadow(x,31,16);pine(x,28+int(12),51+int(24),true)}
 for(let x=-6;x<484;x+=19)if(abs(river(35)-x)>45){pine(x,35+int(20),32+int(27),int(2))}
 for(let i=0;i<40;i++){
  let x=int(W),y=42+int(217);if(abs(river(y)-x)<38||y>66&&y<193&&x>64&&x<450||x>144&&x<245&&y>180)continue;
  rock(x,y,int(6)+4)
 }
 for(let [x,y] of [[68,70],[119,78],[277,54],[114,166],[271,168],[365,66],[401,193],[125,214],[295,233],[58,132],[465,162],[261,269],[94,246],[390,260]]){
  bush(x,y,9+int(6),int(2));for(let j=0;j<6;j++)box(x+int(15)-7,y-int(8),2,2,pick(['#fffcb0','#ff9360','#ec5b48']))
 }
 for(let x=63;x<=276;x+=9)if(x<199||x>238)post(x,182+round(2*sin(x*.06)),14+int(4));
 for(let x of [198,240])post(x,183,23);
 for(let x=0;x<2;x++) {box(192+x*42,158,12,3,'#543c3a');box(193+x*42,157,10,2,'#df9849')}
 house(150,95);
 for(let x of [100,111,122])post(x,102,10);
 for(let i=0;i<15;i++){let x=32+int(28),y=25+i*17;shadow(x,y,18);pine(x,y,37+int(31),int(2))}
 for(let i=0;i<13;i++)pine(470+int(18),28+i*21,40+int(27),int(2));
 for(let [x,y,s] of [[92,75,20],[19,120,25],[19,192,26],[280,91,17],[370,71,17],[449,86,22],[102,226,21],[259,247,20],[423,233,22],[73,263,26],[459,282,25]])oak(x,y,s);
 for(let [x,y,s] of [[79,93,50],[46,176,52],[15,87,64],[118,52,49],[72,211,59],[274,213,44],[435,204,44],[420,58,54],[378,237,53],[360,257,54],[157,260,44]])pine(x,y,s,false);
 for(let x=-8;x<490;x+=14)if(abs(x-222)>40&&abs(x-river(268))>30)pine(x,281+int(22),35+int(38),int(2));
 // Crumbling stone lookout above the far bank.
 for(let y=0;y<5;y++)for(let x=0;x<3;x++){
  box(390+8*x,40+5*y,8,5,'#435161');box(390+8*x,40+5*y,7,4,x===2?'#718190':'#a9aca0');
 }
 for(let i=0;i<3;i++)box(389+i*10,35,6,6,'#949e9a');
 box(399,48,5,9,'#354255');bush(388,66,9,true);bush(411,66,10);
 ctx=main;return map
}
const valley=paintMap();

const names={pine:'pine',post:'gatepost'}
const label={pine:'Pine',post:'Gatepost'}
const planText=({shine,bell})=>'Light '+(label[shine]||'off')+' · Ring '+label[bell]
const atBridge=()=>!trial&&g.phase!=='night'&&g.courier==='clue'
const atMailbox=()=>gardensEnabled&&!trial&&g.phase!=='night'&&g.courier==='mailbox'
const bridge=point(320,bridgeY)
const bellTest=()=>trial==='bell';
const turning=()=>g.phase==='night'&&g.clock>=marks[g.activeBell];
let audio;
// Unlock Web Audio on a gesture. Gameplay never waits on the sound device.
listen(root,'click',()=>{
 if(!g.seen||!window.AudioContext)return;
 try{
  audio??=new AudioContext();
  if(audio.state==='suspended')audio.resume().catch(()=>{})
 }catch{/* Silent browser */}
});
function chime(){
 if(audio?.state!=='running')return;
 const t=audio.currentTime;
 for(const [hz,level] of [[787,.09],[1638,.036],[2460,.014]]){
  const wave=audio.createOscillator(),volume=audio.createGain();
  wave.frequency.value=hz;
  volume.gain.setValueAtTime(0,t);volume.gain.linearRampToValueAtTime(level,t+.008);
  volume.gain.exponentialRampToValueAtTime(.0001,t+.85);
  wave.connect(volume).connect(audio.destination);wave.start(t);wave.stop(t+.86)
 }
}
const closeTo=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
function status(text){$('status').hidden=!text;$('status').textContent=text}

let world=structuredClone(visit.world),g=world,trial=false,route=[],job=null,elapsed=0,lastFrame=0,flash=0,face=1,particles=[],toastTimer
let conflict=false, expedition=null
function invitation(){
 if(!outing||trial||g.phase==='night'||menu.open||expedition||conflict)return
 clearMove()
 const dock=busyNight && g.river?.dock
 const keepCrossing=busyNight && import.meta.env.VITE_EMBERWATCH_CROSSING==='true'
 const move=trails&&nextMove(g,true)
 const island=trails && g.trail?.isle
 panel(dock?'The lighted dock':'The Lost Courier',trails?
  (move?.clue??'Explore the woods or follow Pip’s story.')+' Discoveries save to your account. Time pauses here.':dock?
  'A boat needs your light! Play Pip’s Busy Night or explore the river. Save big discoveries to your account as you go?':'Follow Pip’s letters to the river. Pip works only at the river. Your village clock waits here. Save big discoveries to your account as you go?',[
  ...(island?[['Visit Twinlight',()=>start(true,true),move?.island?'gold':'']]:[]),
  ...(keepCrossing&&g.river?.crossing?[['⛵ My crossing',()=>start(false,false,true)]]:[]),
  ['Follow Pip & save',()=>start(false),move?.island||move?.explore||move?.home?'':'gold'],
  ...(trails?[[world.trail?'Explore & save':'Explore the woods & save',()=>start(true),move?.explore?'gold':'']]:[]),
  ...(move&&trails?[['Hear clue',()=>speak(move.clue)]]:[]),
  [move?.home?'Back to village':'Later',closePanel,move?.home?'gold':'']
 ])
 function start(explore,atIsland=false,openKept=false){
   expedition=openRiver({menu,visit,speak,leave,busyNight,trails,explore,atIsland,keepCrossing,openKept,close:()=>{expedition=null;closePanel();swap(world)},
    read:()=>world,write:next=>{if(!checkpoint(next))return false;g=world=next;return true},
    blocked:()=>stopped||conflict})
 }
}
$('pip').onclick=invitation
function checkpoint(candidate=world){
 if(stopped||conflict)return false
 try{
  visit.save(candidate)
  status('')
  return true
 }catch(error){
  if(error.message==='stale'){
   conflict=true
   panel('A newer village is saved','This visit has stopped to protect the other copy.',[[visit.returnLabel??'Back to Studio',leave]])
  }else status('Could not save. Pause to retry.')
  return false
 }
}
function commit(candidate,message,cancel=closePanel){
 const next = candidate===world ? world : {...candidate, ruleRevision:world.ruleRevision+1}
 if(checkpoint(next)){
  world=next;trial=false;closePanel();swap(world);say(message,3);return
 }
 if(conflict)return
 const discard=()=>{status('');cancel()}
 panel('Change not saved','Your old save is safe. Retry this change or cancel it.',[
  ['Retry',()=>commit(candidate,message,cancel),'gold'],['Cancel',discard]
 ],'','Local save',discard)
}
function say(msg,secs=2){
 clearTimeout(toastTimer);$('toast').hidden=false;$('toast').textContent=msg;
 toastTimer=setTimeout(()=>$('toast').hidden=true,secs*1000)
}
function burst(x,y,col){
 for(let i=0;i<14;i++)particles.push({x,y,dx:Math.random()*46-23,dy:-12-Math.random()*35,t:.55,c:col})
}
function clearMove(){job=null;route=[]}
function swap(copy){
 g=copy;clearMove();particles=[];flash=0;$('toast').hidden=true;face=1;lastFrame=0;refresh()
}
function saveAction(){if(!trial)checkpoint();refresh()}
function nextDay(){
 if(route.length&&job){say('Let your hero finish first.');return}
 g.day++;g.taken=0;g.started=false;g.phase='day';g.clock=0;g.outcome='';delete g.activeBell;delete g.activeShine;delete g.chaseAt;
 clearMove();saveAction();say('Fresh logs have washed ashore.')
}
function night(){
 clearMove();beginNight(g);
 saveAction();say(g.activeBell?'Watch the '+names[g.activeBell]+'!':g.gate?'Watch the gate hold!':'Tap the creature to chase it away!')
}
function dawn(outcome){
 clearMove();finishNight(g,outcome,trial);
 if(outcome==='rang'||(outcome==='chased'&&g.activeBell)){saveAction();return}
 saveAction();say(outcome==='out'?'Salvage the loose planks at the gate.':outcome==='held'?'Your gate held!':'You chased it away!',3);
}
function approach(k){return {x:219-32*sin(k/9*PI),y:265-79*k/9}}
function raider(){
 const k=g.clock,mark=marks[g.activeBell];
 if(turning())return approach(mark*Math.max(0,1-(k-mark)/RETREAT));
 if(k<9)return approach(k);
 if(g.gate)return {x:219+4*sin(k*4),y:187+2*cos(k*6)};
 let s=(k-9)/(NIGHT-9);return{x:219-8*s,y:186-70*s}
}
function repair(){
 if(g.gate){
  if(g.phase==='night'){say('The gate is strong.');return}
  const refund=g.invested?'Get back the '+g.invested+' logs you spent.':'The patched gate has no spare logs.';
  panel('Take down the gate?',refund+' A new gate costs '+g.price+' logs.',[
   ['Keep the gate',closePanel,'gold'],
   ['Take it down',()=>{
    closePanel();g.wood+=g.invested;g.invested=0;g.gate=false;saveAction();say('Gate open · '+g.wood+' logs in your pack')
   }]
  ],'',trial?'Practice':'Your village');
  return
 }
 if(g.phase==='night'&&g.clock>=9){say('It slipped past! Tap the creature.');return}
 if(!g.damage&&g.wood<g.price){say(g.phase==='dawn'?'Choose New day for fresh logs.':gateNeedsDay()?'Start night, then choose New day for logs.':'Gather '+(g.price-g.wood)+' more '+(g.price-g.wood===1?'log.':'logs.'));return}
 g.invested=g.damage?0:g.price;g.wood-=g.invested;
 g.gate=true;g.lit=true;g.damage=false;burst(219,161,'#ffdf63');
 say('Gate ready!');saveAction()
}
function point(x,y){return{x,y}}
function walk(target,action){
 clearMove();
 // Route both ways across the bridge rather than wading through the river.
 const right=o=>o.x>river(o.y),h=g.hero;
 const side=o=>point(right(o)?359:282,bridgeY);
 const onBridge=o=>o.x>=282&&o.x<=359&&abs(o.y-bridgeY)<8;
 if(onBridge(h)&&!onBridge(target))route.push(side(target));
 else if(onBridge(target)&&!onBridge(h))route.push(side(h));
 else if(!onBridge(h)&&right(h)!==right(target))route.push(side(h),side(target));
 route.push(target);
 // Go around the cottage and stay on the dry side of the river bend.
 const steps=route;route=[];
 let prev=h;
 for(const v of steps){
  if(Math.min(v.x,prev.x)<180&&Math.max(v.x,prev.x)>119&&Math.min(v.y,prev.y)<101){
   if(prev.x<120&&v.x>=120)route.push(point(108,109));
   if(prev.x>=180&&v.x<180)route.push(point(190,109));
   if(v.x<120&&prev.x>=120)route.push(point(108,109));
   if(v.x>=180&&prev.x<180)route.push(point(190,109));
  }
  route.push(v);prev=v;
 }
 job=action;
 if(g.phase==='day'&&!g.started){g.started=true;saveAction()}
}
function gather(i){
 if(g.taken&(1<<i))return;
 g.taken|=1<<i;g.wood++;if(outing&&!trial)finishStock(g);burst(...logs[i],'#ffdb62');
 say('+1 log'+(g.wood===g.price&&!g.gate&&!g.damage?' · Tap the gate!':''),1.3);saveAction()
}
function tap(x,y){
 if($('menu').open||document.hidden)return;
 let pos=point(x,y);
 if(outing&&!trial&&g.phase!=='night'&&closeTo(pos,point(148,104))<17){invitation();return}
 if(g.phase==='night'&&!turning()&&closeTo(pos,point(raider().x,raider().y-8))<28){
  burst(x,y,'#eba7ff');dawn('chased');return
 }
 if(bellTest())return;
 if(atBridge()&&closeTo(pos,point(bridge.x,bridge.y-9))<26){
  walk(bridge,()=>{
   if(!atBridge())return
   g.courier='mailbox';burst(112,94,'#ffe995');saveAction()
   say(gardensEnabled?'Tap your mailbox for seeds!':'A mailbox by your cottage!',3)
  });return
 }
 if(atMailbox()&&closeTo(pos,point(112,88))<20){gardenMenu();return}
 if(!trial&&g.courier==='mailbox'&&closeTo(pos,point(112,88))<14){
  say('The courier’s mailbox!');return
 }
 if(!trial&&g.seen&&g.phase!=='night'&&closeTo(pos,point(244,144))<17){bellMenu();return}
 if(abs(x-219)<31&&y>=143&&y<195){walk(point(219,157),repair);return}
 let i=logs.findIndex(([a,b],n)=>!(g.taken&(1<<n))&&Math.hypot(a-x,b-y-6)<20);
 if(i>=0){walk(point(logs[i][0],logs[i][1]),()=>gather(i));return}
 if(closeTo(pos,point(402,50))<23){
  walk(point(399,80),()=>{
   if(trial){say('Visit the tower in your village to find the bell.');return}
   if(!g.seen&&g.day===1&&g.phase!=='dawn'){say('A sleeping bell! Come back at dawn.');return}
   g.seen=true;g.bell??='post';saveAction();burst(244,144,'#ffe380');
   say('Watchtower found! Tap Bell to try a lantern.',4)
  });return
 }
 if(closeTo(pos,lamp)<16){say(g.lit?'Keep the camp light safe.':'Tap the broken gate to repair camp.');return}
 if(x>113&&x<185&&y<101){say('Home sweet home.');return}
 if(abs(x-river(y))<bank(y)+7){
  if(abs(y-bridgeY)>14){say('Cross on the wooden bridge.');return}
  y=bridgeY;
 }
 x=Math.min(449,Math.max(68,x));y=Math.max(61,Math.min(202,y));
 if(x<320&&y>158)y=158;
 if(abs(y-bridgeY)>14&&x>281&&x<359){
  x=x<river(y)?280:360;
 }
 if(x>=282&&x<=359&&abs(y-bridgeY)<=14)y=bridgeY;
 walk(point(x,y),null)
}
function tick(dt){
 elapsed+=dt;flash=Math.max(0,flash-dt);
 particles=particles.filter(p=>{p.x+=p.dx*dt;p.y+=p.dy*dt;p.dy+=68*dt;p.t-=dt;return p.t>0});
 if(route.length){
  const h=g.hero,b=route[0],dist=closeTo(h,b);
  if(abs(b.x-h.x)>1)face=Math.sign(b.x-h.x);
  if(dist<=dt*112){
   h.x=b.x;h.y=b.y;route.shift();
   if(!route.length){const fn=job;job=null;if(fn)fn();if(!trial)checkpoint()}
  }else{h.x+=(b.x-h.x)*112*dt/dist;h.y+=(b.y-h.y)*112*dt/dist}
 }
 if(menu.open||!g.started||g.phase==='dawn')return;
 const old=g.clock;
 g.clock+=bellTest()?2*dt:dt;
 if(g.phase==='day'&&g.clock>=DAY)night();
 else if(g.phase==='night'){
  const result=encounter(g,old)
  if(result.shine)burst(154,207,'#ffdb63')
  if(result.ring){
   burst(244,144,'#fff497');
   try{chime()}catch{/* The visual cue still works without audio. */}
  }
  if(result.shine||result.ring){refresh();if(!trial)checkpoint()}
  if(result.hit){burst(219,180,'#ffc67b');flash=.45;say('The gate stopped it!')}
  if(result.outcome)dawn(result.outcome)
  if(result.retreat)return
 }
 if(floor(old)!==floor(g.clock)){refresh();if(!trial)checkpoint()}
}
function gateNeedsDay(){
 return trails&&!trial&&!g.gate&&!g.damage&&g.taken===31&&g.wood<g.price
}
function task(){
 const original=villageTask()
 if(!trails||trial||g.phase==='night'||g.damage||atBridge()||atMailbox()&&!g.garden)return original
 const move=nextMove(g,true)
 // Keep the bell result and the next action together at dawn.
 if(g.phase==='dawn'){
  if(!move?.home&&!gateNeedsDay())return original
  if(g.activeBell||atMailbox())return [original[0],original[1]+' Choose New day for logs.']
  return ['New day brings logs',g.seen?'Choose New day for fresh logs.':'Tap the tower to investigate, or choose New day for fresh logs.']
 }
 if(gateNeedsDay())return ['Start night for logs','The shore is empty. Start night, then choose New day for fresh logs.']
 // Follow Pip still offers river jobs while the village points to the gate.
 if(!move||!g.gate)return original
 const clue=move.island||move.explore?'Tap Follow Pip. '+move.clue:move.clue
 const bag=g.seen&&!g.courier?' Or tap Bell to check the bag.':''
 return [move.title,clue+bag]
}
function villageTask(){
 if(atBridge())return ['A letter on the bridge!', 'Tap the matching sign to bring home a mailbox.']
 if(atMailbox()&&!g.garden&&!g.damage)return ['Seeds in the mail!', 'Tap the mailbox to plant flowers, or keep exploring.']
 if(atMailbox()&&g.phase==='dawn'&&trace(g).revealed&&!g.damage)return ['That familiar bag!', 'Your mailbox is already home.']
 if(g.activeBell){
  const {rang,revealed}=trace(g)
  if(gardensEnabled&&!trial&&g.courier==='mailbox'&&revealed&&g.phase==='night'){
   return ['That familiar bag!', 'You already brought the mailbox home.']
  }
  const where=names[g.activeBell]
  if(g.outcome==='chased'){
   return ['You chased it away!',revealed?'You saw the letter before the chase. The bell stayed quiet.':'It never reached the '+where+'. Let it walk next time.']
  }
  if(rang){
   if(g.activeShine&&!revealed)return ['Turned at the pine','The bell rang first. It never reached the light at the gatepost.']
   if(revealed)return ['A letter on the bag!',bellTest()?'The light shone before it turned. Try this in your village.':'The bell turned it back at the '+where+'.']
   return ['Bell rang at the '+where+'!',g.damage?'Tap the broken gate at dawn for a free repair.':'Try a light to see what’s on the bag.']
  }
  if(g.phase==='night')return revealed?['A letter on the bag!','Watch for the bell at the '+where+'.']:['Watch the path','The bell turns it back at the '+where+'. Tap the creature to chase it sooner.']
 }
 if(g.phase==='night')return g.gate?['The gate is up','Watch the forest path, or tap the creature to chase it.']:['Protect the lantern!','Tap the purple creature before it reaches camp.'];
 if(g.damage)return ['Patch the broken gate','Tap the gap to reuse fallen planks and relight camp.'];
 if(g.phase==='dawn'&&!g.gate&&g.outcome!=='chased')return ['Plan your next gate','Start a new day or tap the gap to rebuild.'];
 if(g.phase==='dawn')return [g.outcome==='held'?'Your gate held!':g.outcome==='chased'?'The creature fled!':'Camp is safe again',g.seen?'What would you change for tonight?':'Something shines beyond the stream. Tap the tower.'];
 if(g.seen&&!g.courier&&g.gate)return ['What’s on that bag?', 'Tap Bell to try a light, or start night.']
 if(g.gate)return ['Camp is ready','Start night or tap the gate to take it down.'];
 const n=g.price-g.wood;
 if(n<=0)return ['Build the gate','Tap the gap in the fence to spend '+g.price+' logs.'];
 return ['Gather '+n+(n===1?' more log':' logs')+' for the gate',(g.taken&3)===3?'Cross the bridge. Look for wood on the far bank.':'Tap the glowing logs to pick them up.']
}
function button(id,k,label,fn,disabled=false){
 const el=$(id);
 if(el.dataset.text!==label){el.innerHTML=icon(k)+label;el.dataset.text=label}
 el.onclick=fn;el.disabled=disabled
}
function refresh(){
 const isNight=g.phase==='night',isDawn=g.phase==='dawn',t=g.clock;
 const text=task();
 $('count').textContent=g.wood;
 $('pip').hidden=!outing||trial||isNight
 if(outing&&!trial){
  const q=g.river
  $('pip').textContent=busyNight&&q?.dock?(trails?'⛵ Follow Pip · Explore':'⛵ Follow Pip · Busy Night'):'✉ Follow Pip'+(q?.active?' · '+q.active+' '+(q.done?'done':q.paused?'paused':'at river'):'')
 }
 $('goal').textContent=text[0];$('sub').textContent=text[1];
 $('stamp').textContent=isDawn?'Dawn':isNight?'Night '+g.day:(t>DAY-14?'Dusk':'Day')+' '+g.day;
 $('sun').innerHTML=icon(isNight?'moon':'sun');
 $('time').style.width=(100-100*t/(isNight?NIGHT:DAY))+'%';
 $('time').style.background=isNight?'#b4a2ff':t>DAY-14?'#fa955b':'#ffd365';
 $('stage').classList.toggle('practice',trial);$('testLabel').hidden=!trial;
 $('stage').classList.toggle('approach',isNight);
 refreshPlan()
 if(bellTest()){
  $('testLabel').textContent=example?'Practice · Example':'Practice';
  $('quick').hidden=false;
  button('quick','rule','Try again',bellMenu);
  button('rules','leave','Leave test',exitTrial);
  button('action','check','Apply',confirmApply,example||g.outcome!=='rang');
  return
 }
 $('testLabel').textContent='Practice · Gate costs '+g.price+' logs';
 button('rules',trial?'leave':'rule',trial?'Leave test':'Try a rule',trial?exitTrial:ruleMenu);
 $('quick').hidden=!trial||isNight;
 if(!trial&&g.seen&&!isNight){$('quick').hidden=false;button('quick','bell','Bell',bellMenu)}
 if(trial&&!isNight)button('quick',isDawn?'rule':'moon',isDawn?'Retest':'Start night',isDawn?ruleMenu:startPrompt);
 if(trial)button('action','check','Apply',confirmApply);
 else if(isNight)button('action','sound','Hear clue',hint);
 else if(isDawn)button('action','sun','New day',nextDay);
 else button('action','moon','Start night',startPrompt);
}
function hint(){
 say(task()[1],4);speak(task().join('. '))
}
function speak(text){
 if('speechSynthesis' in window){
  const s=window.speechSynthesis;s.cancel();
  const voice=s.getVoices().find(v=>v.localService&&v.lang.startsWith('en'));
  if(voice){const u=new SpeechSynthesisUtterance(text);u.voice=voice;u.rate=.9;spoken=true;s.speak(u)}
 }
}
const menu=$('menu');
let dismiss=()=>closePanel(),pointer=null;
function closePanel(){menu.close();lastFrame=0;pointer=null}
function panel(title,body,actions,extra='',cap='Emberwatch',escape=closePanel){
 pointer=null;dismiss=escape;
 menu.innerHTML='<div class="cap">'+cap+'</div><h2 id="heading">'+title+'</h2><p>'+body+'</p>'+extra;
 for(let [label,fn,style] of actions){
  const b=document.createElement('button');b.textContent=label;b.className=style||'';
  b.onclick=fn;menu.appendChild(b)
 }
 if(!menu.open)menu.showModal();
 menu.scrollTop=0;
 if(conflict)dismiss=()=>{};
}
menu.oncancel=e=>{e.preventDefault();if(expedition&&!conflict)expedition.back();else dismiss()};
function startPrompt(){
 if(route.length&&job){say('Let your hero finish first.');return}
 if(g.gate){night();return}
 panel('The gate is open','You can still chase the creature by tapping it.',[['Keep exploring',closePanel,'gold'],['Start night anyway',()=>{closePanel();night()}]])
}
function ruleMenu(){
 if(!trial&&!checkpoint())return;
 let price=g.price===2?3:2;
 panel('What should a gate cost?','Two logs lie near camp. Can you build without crossing the stream? Choose a price and try it in a practice village.',[
  ['Start test',()=>{closePanel();trial=true;swap(morning(price))},'gold'],['Cancel',closePanel]
 ],'<div class="group"><button id="two">2 logs</button><button id="three">3 logs</button></div>','Try a rule · Your village stays safe');
 const choose=n=>{price=n;$('two').setAttribute('aria-pressed',n===2);$('three').setAttribute('aria-pressed',n===3)};
 $('two').onclick=()=>choose(2);$('three').onclick=()=>choose(3);choose(price)
}
let previous=null,example=false,exampleDraft
const completed=()=>g.outcome==='rang'||g.outcome==='chased'
function refreshPlan(){
 const showRun=Boolean(g.activeBell)
 $('events').hidden=!showRun
 $('invite').hidden=trial||!g.seen||g.phase==='night'
 if(!$('invite').hidden){
  $('invite').classList.toggle('seeds',atMailbox())
  $('invite').innerHTML=atMailbox()?gardenTools.gardenInvitation(g.garden):'<span>'+icon(g.shine?'lantern':'shutter')+icon(g.courier?'mail':'bag')+'</span>'+
   '<span><b>Tonight</b> '+planText(g)+'</span>'
 }
 if(!showRun)return
 const {rang,revealed}=trace(g)
 $('run').textContent=bellTest()?(completed()?'Test run':'Testing'):g.phase==='dawn'?'Last night':'Tonight'
 const row=(id,key,didRun)=>{
  const state=!key?'Off':didRun?'Ran':completed()||rang?'Missed':'Waiting'
  const node=$(id)
  node.classList.toggle('ran',didRun)
  node.innerHTML=icon(id==='lightRow'?(revealed?'lantern':'shutter'):'bell')+
    (id==='lightRow'?'Shine':'Ring')+' · '+(label[key]||'Off')+
    '<strong aria-label="'+state+'">'+(didRun?'✓':state==='Missed'?'○':state==='Off'?'–':'…')+'</strong>'
 }
 row('lightRow',g.activeShine,revealed)
 row('bellRow',g.activeBell,rang)
 $('lastRun').hidden=!bellTest()||!previous
 if(!$('lastRun').hidden)$('lastRun').textContent='Before · '+planText(previous)
}
$('invite').onclick=()=>atMailbox()?gardenMenu():bellMenu()
function gardenMenu(){
 if(route.length&&job){say('Let your hero finish first.');return}
 if(!atMailbox()||conflict||stopped)return
 gardenTools.gardenEditor({world,menu,panel,closePanel,commit,speak,valley,icon})
}
function bellMenu(){
 if(!trial){
  if(route.length&&job){say('Let your hero finish first.');return}
  if(!checkpoint())return
  previous=null
  example=false
 }
 const source=example?exampleDraft:g
 const draft={bell:source.bell,shine:source.shine}
 function practice(isExample){
  if(bellTest()&&completed())previous={bell:g.bell,shine:g.shine,end:trace(g).end}
  example=isExample
  exampleDraft=draft
  const plan=example?{shine:'post',bell:'pine'}:draft
  // A run owns a copy. Editing the next draft cannot change what ran
  // or affect the active pair in a dawn save.
  const test=structuredClone(world)
  test.bell=plan.bell
  if(plan.shine)test.shine=plan.shine
  else delete test.shine
  beginNight(test)
  closePanel();trial='bell';swap(test)
 }
 const actions=[['Try',()=>practice(false),'gold']]
 if(!trial&&world.undoBell)actions.push(['Undo',()=>{
  const next=undoPlan(world)
  commit(next,'Restored · '+planText(next))
 }])
 actions.push(['Cancel',closePanel])
 const control=(id,mark)=>'<button id="'+id+'">'+(mark?icon(mark)+label[mark]:'Off')+'</button>'
 const row=(name,symbol,choices)=>'<div class="choice" role="group" aria-label="'+name+'">'+
  '<b>'+icon(symbol)+' '+name+' →</b>'+choices+'</div>'
 const prior=bellTest()&&completed()?'<div class="history">'+(example?'Example':'Last test')+' · '+planText(g)+'</div>':''
 panel('Courier’s Lantern','Can you light the bag before the creature turns back?',actions,
  '<div id="editor">'+
   '<div class="map">'+icon('bag')+' → '+icon('pine')+' Pine → '+icon('post')+' Gatepost</div>'+
   prior+'<div class="cap">My draft</div>'+
   row('Shine','lantern',control('shine-pine','pine')+control('shine-post','post')+control('shine-off'))+
   row('Ring','bell',control('pine','pine')+control('post','post'))+
   '<div class="helpers"><button id="speak">'+icon('sound')+' Hear clue</button><button id="example">See example</button></div>'+
   (!trial&&world.undoBell?'<small>Undo · '+planText(undoPlan(world))+'</small>':'')+
  '</div>','Tonight · '+planText(world))
 function bind(field,id,key){
  const b=$(id)
  b.setAttribute('aria-pressed',draft[field]===key)
  b.onclick=()=>{
   draft[field]=key
   for(const child of b.parentElement.querySelectorAll('button'))child.setAttribute('aria-pressed',child===b)
  }
 }
 for(const mark of ['pine','post']){
  bind('bell',mark,mark)
  bind('shine','shine-'+mark,mark)
 }
 bind('shine','shine-off',undefined)
 $('example').onclick=()=>practice(true)
 $('speak').onclick=()=>speak('The creature walks past the pine first, then the gatepost. The bell makes it turn around. '+planText(draft))
}
function exitTrial(){
 closePanel();trial=false;swap(world);say('Back home · Your test stayed separate.')
}
function confirmApply(){
 if(bellTest()){
  if(example||g.outcome!=='rang')return
  const next=applyPlan(world,g)
  panel('Use this plan tonight?',planText(next)+'. This changes the next night only.',[
   ['Apply to my village',()=>commit(next,'Tonight · '+planText(next)),'gold'],
   ['Keep testing',closePanel],['Leave test',exitTrial]
  ],'','Watchtower')
  return
 }
 const cost=g.price;
 panel('Use '+cost+' logs?','Only the price of future gates will change. Your village, day and wood stay as they were.',[
  ['Apply to my village',()=>commit({...world,price:cost},'New gates cost '+cost+' logs.'+(world.gate?' Tap your gate to rebuild.':'')),'gold'],
  ['Keep testing',closePanel],['Leave test',exitTrial]
 ],'','Change a rule')
}

function exit(){
 if(conflict){leave();return}
 if(checkpoint()){
  if(visit.confirm){
   try{visit.confirm()}catch{panel('Sync not ready','Your local checkpoint is safe.',[['Retry',exit],['Cancel',closePanel]]);return}
  }
  leave()
 }
 else if(!conflict)panel('Village not saved','Retry or keep only the last successful save.',[
  [visit.confirm?'Retry Save & leave':'Retry',exit,'gold'],['Cancel',closePanel],['Leave without saving',leave]
 ])
}
function pauseGame(){
 if(expedition&&!conflict){expedition.back();return}
 if(conflict)return
 const ok=checkpoint()
 if(conflict)return
 const actions=[['Resume',closePanel,'gold']]
 if(trial)actions.push(['Leave test',exitTrial])
 actions.push([ok?'Save & leave':visit.confirm?'Retry Save & leave':'Retry',exit],['How to play',instructions])
 if(!ok)actions.push(['Leave without saving',leave])
 panel('Paused',(!ok?'Progress not saved. Retry before leaving.':trial?'Your test stays here. Only Apply changes your village.':'Saved on this device.')+(visit.confirm?' Save & leave sends your village to your account.':''),actions,'','Emberwatch · '+(trial?'Practice':'Day '+g.day))
}
function instructions(){
 panel('Keep the light on','Tap a log to collect it. Tap the opening in the fence to build a gate. At night the gate stops the creature, or you can tap it to chase it away. If it breaks through, tap the gap at dawn for a free repair.',[['Back',pauseGame,'gold']],'<p>Try a rule lets you test a new gate cost. Visit the tower after your first night, then tap Bell. Shine a light on the bag. Ring the bell to turn the creature back.</p>')
}
$('pause').onclick=pauseGame;$('hint').onclick=hint;
canvas.onpointerdown=e=>{
 if(e.button!==0||!e.isPrimary||menu.open)return;
 canvas.setPointerCapture(e.pointerId);pointer={id:e.pointerId,x:e.clientX,y:e.clientY}
};
canvas.onpointerup=e=>{
 const p=pointer;pointer=null;
 if(!p||e.pointerId!==p.id||Math.hypot(e.clientX-p.x,e.clientY-p.y)>16)return;
 const r=canvas.getBoundingClientRect();
 if(e.clientX>=r.left&&e.clientX<=r.right&&e.clientY>=r.top&&e.clientY<=r.bottom)tap((e.clientX-r.left)*W/r.width,(e.clientY-r.top)*H/r.height)
};
canvas.onpointercancel=canvas.onlostpointercapture=()=>{pointer=null};
listen(document,'visibilitychange',()=>{
 lastFrame=0;pointer=null;
 if(document.hidden&&!menu.open)pauseGame();
});
listen(window,'pagehide',()=>{if(!trial)checkpoint()});
listen(window,'keydown',e=>{if(e.key==='Escape'&&!menu.open){e.preventDefault();pauseGame()}});

// Sprites use a one-pixel outline so they remain legible against grass and water.

function sprite(data,x,y,palette,dir=1,scale=1){
 data.forEach((row,j)=>[...row].forEach((k,i)=>{if(palette[k]){
  const u=(i-floor(row.length/2))*dir,v=j-data.length;
  box(x+round(u*scale),y+round(v*scale),round((u+1)*scale)-round(u*scale),round((v+1)*scale)-round(v*scale),palette[k]);
 }}))
}
function sparkle(x,y,size,c){
 box(x-size,y,size*2+1,1,c);box(x,y-size,1,size*2+1,c)
}
function logArt(x,y){
 const b=round(sin(elapsed*3+x)*1.6);
 shadow(x,y+2,12);y+=b;
 glow(x,y-6,23,'#ffec5aec');
 line(x-5,y-6,x+5,y-12,'#563029',10);line(x-5,y-5,x+5,y-11,'#a85526',8);
 line(x-4,y-6,x+6,y-12,'#ffc262',2);line(x+1,y-2,x+9,y-7,'#e08231',2);
 oval(x-4,y-2,5,5,'#662f24');oval(x-4,y-2,4,4,'#ffe08d');oval(x-4,y-2,2,2,'#c16b2d');box(x-4,y-3,2,2,'#ffcf77');
 sparkle(x-9,y-9,2,'#fffdd4');sparkle(x+14,y-13,1,'#fffcac')
}
function arrow(x,y){
 y+=round(sin(elapsed*4)*2);
 for(let i=0;i<6;i++){box(x-6+i,y+i,13-2*i,3,'#633f26');box(x-5+i,y+i,11-2*i,1,'#ffe87a')}
}
function drawGate(){
 if(g.gate){
  for(let x=203;x<=235;x+=4){box(x-2,163,5,20,'#442a2a');box(x-1,164,3,17,'#c1753d');box(x-1,164,1,13,'#f0a655')}
  for(let y of [165,176]){box(200,y,39,4,'#583532');box(202,y,35,1,'#cc8541')}
  line(203,177,218,165,'#915336',3);line(220,165,234,177,'#915336',3);box(218,163,2,19,'#492633');
  if(flash)box(201,163,37,19,'#ffd39587')
 }else{
  for(let x=202;x<=234;x+=6)box(x,177,4,2,g.damage?'#652f29':'#ffe486');
  if(g.damage){
   line(201,168,214,179,'#733723',4);line(203,167,216,178,'#ffb253',2);
   line(221,184,236,174,'#663728',4);line(222,183,237,173,'#ffc364',2)
  }
  if(g.damage||g.wood>=g.price)arrow(219,148)
 }
}
function drawLamp(){
 shadow(211,117,11);box(209,100,5,17,'#643627');box(210,102,2,13,'#ce8743');
 box(206,98,11,12,'#402e33');box(207,100,9,7,g.lit?'#ffb52b':'#59444a');
 box(209,100,4,6,g.lit?'#ffff94':'#493f49');box(205,97,13,3,'#573140');box(208,94,7,3,'#663144');box(210,92,3,3,'#ffbc49')
}
function drawBell(){
 const ring=turning(),x=244+(ring?round(4*sin(elapsed*21)):0);
 box(238,130,4,29,'#54322d');box(239,130,2,27,'#f1ac58');
 box(235,129,18,4,'#5d3922');box(236,129,16,1,'#ffc765');
 glow(x,144,ring?36:20,ring?'#fff5a7':'#ffcf5588');
 for(const [y,w,c] of [[133,3,'#593120'],[136,6,'#593120'],[139,8,'#593120'],[144,10,'#593120'],[148,4,'#593120'],[135,2,'#fff7bd'],[137,4,'#ffd760'],[140,6,'#ed9621'],[145,8,'#ffe574'],[148,2,'#ffd44f']])box(x-w,y,2*w,4,c);
 box(x-4,138,3,6,'#fff7bf');
 if(ring)for(const d of [-1,1])for(const i of [-1,0,1])line(x+d*12,142+i*5,x+d*19,142+i*10,'#fff9bf',2);
 else sparkle(x+8,135,2+round(sin(elapsed*4)),'#ffffca');
 drawPathLight()
 if(!g.activeBell)return
 const {end,revealed}=trace(g)
 function prints(stop,color,offset){
  for(let k=.4;k<=stop;k+=.6){
   const p=approach(k);oval(p.x+offset+2*sin(5*k),p.y,2,1.5,color)
  }
 }
 if(bellTest()&&previous)prints(previous.end,'#fff9da80',-7)
 prints(end,'#fff6b7',0)
 for(const key of ['pine','post']){
  const p=approach(marks[key])
  const reached=end>=marks[key]
  const active=g.activeBell===key||g.activeShine===key
  const color=reached?'#ffea8a':active?'#92f9f3':'#b9bdbb'
  oval(p.x,p.y,11,5,color);oval(p.x,p.y,9,3,'#382c3e')
  if(reached)oval(p.x,p.y,5,2,color)
  if(reached&&active)sparkle(p.x,p.y-5,4,'#fff8b6')
  // Waymarks on the right of the trail repeat the editor pictures.
  const x=p.x+31,y=p.y
  line(p.x+12,y,x-5,y,color)
  box(x-3,y-14,7,17,'#412f34');box(x-1,y-12,3,13,'#d4914e')
  if(key==='pine'){
   for(const dy of [-23,-17]){
    for(let k=0;k<13;k++){
     const w=round(k*.72)
     box(x-w,y+dy+k,2*w+1,2,'#143440')
     box(x-w,y+dy+k,2*w+1,1,k<4?'#a6f0a6':'#4fbd89')
    }
   }
  }else{
   box(x-8,y-17,17,9,'#422e31');box(x-7,y-16,15,6,'#dc9450')
   box(x-7,y-16,15,1,'#ffe8a1')
   for(const d of [-4,4])box(x+d,y-14,2,2,'#794631')
  }
 }
 if(revealed&&g.phase==='dawn'){
  const p=approach(end)
  satchel(p.x-13,p.y-12,true)
 }
}
function drawPathLight(){
 const x=154,y=207
 const on=g.phase==='night'&&trace(g).revealed
 shadow(x,y+17,9)
 box(x-3,y,6,18,'#352a36');box(x-1,y,3,17,'#b76f39')
 box(x-8,y-10,17,17,'#302638');box(x-7,y-8,15,13,'#a56032')
 box(x-5,y-7,11,11,on?'#fff3a3':'#48313c')
 box(x-10,y-11,21,3,'#553242');box(x-8,y-11,17,1,'#ffbe66')
 box(x-4,y-14,9,3,'#b9662f');box(x-1,y-16,3,2,'#e3ad4d')
 if(!on){
  for(const dy of [-5,-1,3])box(x-5,y+dy,11,2,'#8f6345')
  return
 }
 const m=raider()
 ctx.beginPath();ctx.moveTo(x,y-5)
 ctx.lineTo(m.x+23,m.y-29);ctx.lineTo(m.x+22,m.y+3)
 ctx.lineTo(x,y+2);ctx.fillStyle='#ffda605e';ctx.fill()
 glow(x,y,45+sin(elapsed*4)*4,'#ffdd54fa')
 glow(m.x,m.y-6,54,'#ffdc63e8')
}
function letter(x,y){
 box(x-7,y-5,15,11,'#57313b');box(x-6,y-4,13,9,'#fff6bb')
 line(x-6,y-4,x,y,'#ab5e38');line(x,y,x+6,y-4,'#ab5e38')
 box(x-1,y,3,2,'#c73732')
}
function satchel(x,y,on){
 box(x-9,y-7,19,15,'#382332');box(x-8,y-6,17,13,on?'#f09c37':'#884236')
 box(x-8,y-6,17,6,on?'#ffc06d':'#b26343')
 box(x-2,y-1,5,4,'#e4a653')
 if(on){
  glow(x,y,21,'#ffeb92d9');letter(x,y)
  sparkle(x+8,y-7,2+round(sin(elapsed*7)),'#fffbdc')
 }
}
function drawPost(){
 if(atBridge()){
  const {x,y}=bridge
  glow(x,y-12,32,'#fff78df3')
  box(x-3,y-12,6,14,'#532938');box(x-2,y-10,3,12,'#c47b43')
  box(x-12,y-23,25,19,'#593038');box(x-10,y-21,21,15,'#c9743a')
  letter(x,y-14);arrow(x,y-36);sparkle(x+12,y-20,3,'#ffffd2')
 }else if(g.courier==='mailbox'){
  const x=112,y=88
  shadow(x,y+15,11)
  box(x-3,y,7,17,'#572937');box(x-1,y,3,16,'#dc8b53')
  box(x-11,y-7,23,15,'#492331');box(x-9,y-9,19,17,'#492331')
  box(x-9,y-6,19,12,'#b32d3c');box(x-7,y-8,16,4,'#ff7145')
  if(!gardensEnabled||!g.garden){
   box(x+8,y-16,2,15,'#65304a');box(x+10,y-16,7,5,'#f84232')
   box(x+10,y-16,7,1,'#ff9b55');letter(x-1,y)
   if(atMailbox()){
    arrow(x,y-29)
    oval(x-5,y,4,4,'#44348a');oval(x-6,y,2,3,'#fffacd');oval(x-5,y-1,2,2,'#44348a')
    oval(x+4,y,4,4,'#934622');oval(x+4,y,3,3,'#ffcf43')
   }
  }else{
   box(x-6,y-2,13,3,'#532034');box(x+8,y,8,4,'#fc6750')
  }
 }
}
function draw(){
 ctx.drawImage(valley,0,0);
 for(let i=0;i<74;i++){
  const y=floor((i*37+elapsed*11)%H);
  if(y>110&&y<145)continue;
  box(river(y)+15*sin(i*39.2),y,2+i%6,1,'#abfff486')
 }
 for(let i=0;i<5;i++){
  let t=(elapsed*.22+i/5)%1;
  oval(167+12*t+sin(4*t)*4,35-39*t,2+floor(t*4),2+floor(t*4),'rgba(255,245,211,'+(.5-.49*t)+')')
 }
 drawLamp();drawGate();
 if(g.damage)for(let i=0;i<6;i++)box(214+4*sin(3*i),169-i*8,3,2,'#734138');
 let nightfall=g.phase==='night'?1:g.phase==='day'?Math.max(0,(g.clock-DAY+16)/16):0;
 if(nightfall){box(0,0,W,H,'rgba(255,105,36,'+(.32*sin(PI*nightfall))+')');box(0,0,W,H,'rgba(15,19,72,'+(.69*nightfall)+')')}
 if(g.phase==='dawn')box(0,0,W,H,'#ffc47925');
 if(g.lit)glow(211,104,30+nightfall*43+sin(elapsed*5)*2,'#ffcf5099');
 if(nightfall){
  for(let i of [-18,18]){glow(150+i,81,24,'#ffbd4f91');box(147+i,79,6,5,'#ffdc6d')}
  for(let k of [198,240]){glow(k,156,19,'#ffc2399c');box(k-1,154,3,4,'#fff699')}
 }
 if(!g.seen&&(g.phase==='dawn'||g.day>1)){
  glow(402,51,19,'#fff5798c');sparkle(402,51,3+round(2*sin(elapsed*4)),'#fff8ad');
 }
 for(let i=0;i<logs.length;i++){
  if(!(g.taken&(1<<i))){
   const [x,y]=logs[i];logArt(x-3,y);
   if(g.phase==='day'&&!g.gate&&!g.damage&&g.wood<g.price&&(i<2||((g.taken&3)===3&&i===2)))arrow(x,y-27)
  }
 }
 if(gardensEnabled&&g.garden)gardenTools.drawBeds(ctx,plantings(g.garden),nightfall>.55,elapsed)
 if(g.seen){drawBell();drawPost()}
 if(outing&&!trial){
  if(g.river?.dock){
   box(301,215,34,11,'#31333799')
   for(let i=0;i<6;i++)box(300+i*6,211,5,14,i%2?'#daa368':'#e5b275')
   for(let x of [300,330]){
    post(x,215,9);post(x,226,9)
   }
   glow(330,202,20,'#fff173cc');box(328,199,5,6,'#fff56f')
  }
  if(g.phase!=='night'){
   letter(167,99);letter(194,107)
   sprite(['r     r','rr   rr',' rrrrr ',' #rrr# ',' wrrrrw','  ww#ww','   rrr ','   # # '],148,112+sin(elapsed*4),{r:'#f86923','#':'#351e32',w:'#fff7c4'},1,2)
  }
 }
 if(g.phase==='night'){
  const m=raider();shadow(m.x,m.y,12);glow(m.x,m.y-8,24,'#dc54ff8c');
  ctx.save();ctx.translate(round(m.x),round(m.y-abs(sin(elapsed*8))*3));ctx.scale(2,2);
  if(turning())ctx.scale(-1,1);
  sprite(imp,0,0,{'#':'#251836',l:'#e0a1f9',p:'#9b5bc6',d:'#5f3984',y:'#ffeb83',f:'#fffad7'});ctx.restore()
  if(g.activeBell){
   const side=turning()?-1:1
   line(m.x-side*6,m.y-9,m.x+side*10,m.y-6,'#ad5d38',2)
   satchel(m.x+side*13,m.y-7,trace(g).revealed)
  }
 }
 const x=round(g.hero.x),y=round(g.hero.y),bob=route.length?round(2*abs(sin(elapsed*13))):round(.6+.6*sin(elapsed*3));
 shadow(x,y,10);
 if(route.length){const dest=route[route.length-1];oval(dest.x,dest.y,5,2,'#fff7c6ba');oval(dest.x,dest.y,3,1,'#71583590')}
 line(x-face*3,y-7-bob,x-face*12,y-5+sin(elapsed*6)*2-bob,'#a0292c',3);
 sprite(hood,x,y-bob,colors,face,1.3);
 if(route.length){box(x-4,y-2+sin(elapsed*14)*2,3,3,'#422d34');box(x+2,y-2-sin(elapsed*14)*2,3,3,'#422d34')}
 for(let i=1;i<29;i++){
  let u=i*307%W+6*sin(elapsed+i),v=i*179%H+7*cos(elapsed+i);
  if(sin(elapsed*2+i*.9)>.45){box(u,v,1,1,'#fffd97');if(nightfall)glow(u,v,4,'#ffff92a0')}
 }
 for(let p of particles)box(p.x,p.y,2,2,p.c)
}
function frame(now){
 if(stopped)return
 if(!document.hidden&&!menu.open){
  if(!lastFrame||now-lastFrame>=1000/45){
   tick(lastFrame?Math.min(.12,(now-lastFrame)/1000):0);draw();lastFrame=now
  }
 }else lastFrame=0;
 frameId=requestAnimationFrame(frame)
}

refresh();draw();canvas.focus()
if(fromTrail){
 if(g.phase==='night')say('Follow Pip at dawn!',4)
 else invitation()
}
frameId=requestAnimationFrame(frame)
return {
 world:()=>structuredClone(world), game:()=>structuredClone(g), exit:visit.confirm ? pauseGame : exit,
 stop(){
  expedition?.stop()
  stopped=true;events.abort();cancelAnimationFrame(frameId);clearTimeout(toastTimer)
  clearMove();pointer=null;menu.close()
  if(audio)audio.close().catch(()=>{})
  if(spoken)window.speechSynthesis?.cancel()
  root.replaceChildren()
 }
}
}
