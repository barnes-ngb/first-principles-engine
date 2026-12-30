import { fox } from './riverScene.js'
import { cottage, traveler } from './tripPicture.js'
import { character, imp } from './valleySprites.js'

const at=(x,y,picture,scale=1)=>`<g transform="translate(${x} ${y}) scale(${scale})">${picture}</g>`
const row=(n,draw)=>Array.from({length:n},(_,i)=>draw(i)).join('')
const coals=`<path stroke="#442538" stroke-width="9" d="M-16-9 16-2m0-7L-16-2"/>
  <path stroke="#bf683b" stroke-width="5" d="M-16-10 16-3m0-7L-16-3"/>`
const flame=`<path fill="#ff6636" d="M-14-9v-14l6 5 4-19 9 12 5-4 5 13-3 7Z"/>
  <path fill="#ffcd39" d="M-10-8v-9l5 3 2-13 10 11 3-3v11z"/>
  <path fill="#fff9a1" d="M-4-8 0-18 5-8Z"/>`
const bell=`<path fill="#ffb72c" stroke="#50273c" stroke-width="2" d="M-3-28v-4h6v4l7 5v10l5 5v3h-30v-3l5-5v-10z"/>
  <path fill="#fff4a3" d="M-7-21h4v9h-4zm-5 12h24v2h-24zM-3-4h6v4h-6z"/>`
const shade=character(imp,{'#':'#241837',l:'#e0a1f9',p:'#9b5bc6',d:'#523e84',y:'#ffeb83',f:'#fffad7'},0,0)
const bread=`<path fill="#ffb544" d="M-13-6v-7l4-4h17l5 4v7Z"/>
  <path stroke="#fff196" stroke-width="2" d="m-5-16-3 5m10-5-3 5m10-5-3 5"/>
  <path fill="#ff8068" stroke="#682e48" stroke-width="2" d="M-16-8h32l-5 8h-22Z"/>`
const last=`<circle cx="8" cy="-26" r="11" fill="#ffe485" stroke="#402537" stroke-width="2"/>
  <path stroke="#402537" stroke-width="3" fill="none" d="M4-29l5-4v14m-5-1h10"/>`
const shadow=at(0,-3,shade,2)
const icons={ring:bell,wood:flame+coals,shadow,fire:flame,step:shadow+last,
  ember:flame+last,guide:at(0,-3,traveler(0,true)),food:at(0,-8,bread)}
export const badge=key=>`<svg aria-hidden="true" viewBox="-20 -38 40 40">${icons[key]}</svg>`
export const arrival=`<svg class="arrival" aria-hidden="true" viewBox="0 0 82 34">
  <g class="guests">${at(14,31,traveler(0,false))}${at(38,31,traveler(1,false))}</g>${at(66,32,coals,.75)}</svg>`

const tree=`<path stroke="#503848" stroke-width="9" d="M0 0v-43"/>
  <path fill="#0c3540" d="M-28-19v-32h9v-16h30v9h14v32h-8v7z"/>
  <path fill="#23705f" d="M-26-38v-13h8v-14H9v8h13v10H7v8H-8v-6h-7v7z"/>
  <path fill="#ff755f" d="M-19-39h7v7h-7zM4-47h7v7H4zm-11-15h6v6h-6zm18 32h6v6h-6z"/>`
const table=`<path fill="#522f42" d="M-35 0v-19h-6v-8h82v8h-6V0h-6v-15h-58V0Z"/>
  <path fill="#e25a53" d="M-41-29h82v13h-82z"/>
  <path stroke="#ffe6ad" stroke-width="4" stroke-dasharray="6 6" d="M-39-19h79"/>
  <path stroke="#ffd8a2" stroke-width="2" d="M-41-28h82"/>`
const glow=r=>`<circle r="${r}" fill="url(#hearth)"/>`
const night=`<defs>
  <linearGradient id="dusk" x2="0" y2="1"><stop stop-color="#251849"/><stop offset=".45" stop-color="#f5868b"/><stop offset=".46" stop-color="#517aa0"/><stop offset="1" stop-color="#161f43"/></linearGradient>
  <radialGradient id="hearth"><stop stop-color="#fff4a3"/><stop offset="1" stop-color="#ff9e32" stop-opacity="0"/></radialGradient>
  <radialGradient id="honey"><stop stop-color="#fff994"/><stop offset="1" stop-color="#ffb13a" stop-opacity="0"/></radialGradient>
  </defs>
  <path fill="url(#dusk)" d="M0 0h400v196H0z"/>
  ${row(42,i=>`<path fill="#fff4c3" d="M${i*73%400} ${i*23%62}h2v2h-2z"/>`)}
  ${at(162,50,glow(45)+'<circle fill="#fff5c1" r="20"/>')}
  <path fill="#6d4376" d="M0 72 47 29 92 62 117 45 164 82 240 34 268 72 315 36 400 60V89H0Z"/>
  <path fill="#33335b" d="M0 60 30 45 110 79 140 71 176 84 241 58 265 69 332 31 400 43V90H0Z"/>
  <path stroke="#ffce9a" stroke-width="3" d="M143 93h44m-36 6h17m-27 6h33"/>
  <path stroke="#ffbd88" opacity=".48" stroke-width="2" d="M3 97h38m24 4h29m-8-7h44m75 2h15"/>
  <path fill="#234456" d="M237 92V63l47-8h120v48z"/>
  <path fill="#205253" d="M0 94 120 110 250 98 400 76v120H0Z"/>
  <path fill="#296661" d="M0 126 163 115 329 89l71 20v76H0Z"/>
  <path stroke="#775269" stroke-width="32" fill="none" d="M0 145q103 32 194-6t218-19"/>
  <path fill="#173b47" d="M0 167 55 185 198 171 342 188 400 151v45H0z"/>
  ${row(19,i=>`<path fill="${i%3?'#438765':'#ffe693'}" d="M${i*71%400} ${181+i*7%14}h5v4h-5z"/>`)}
  <path stroke="#854454" stroke-width="2" fill="none" d="M0 4Q120 35 254 3T400 6"/>
  ${row(13,i=>at(12+19*i,5+14*Math.sin(Math.PI*(i+.5)/13),`<path fill="${['#fb6559','#ffcd61','#49dabc'][i%3]}" d="M-7 0h14l-7 11z"/>`))}`

// Every moving figure has a static destination. Turn results survive reduced motion.
export function feastPicture(state,orchard,turn,win){
  const {steps,embers,miss}=state
  const clear=!steps && miss!=='shadow'
  const out=miss==='fire'
  const ring=turn?.action==='ring'
  const lit=!out&&!embers
  const fire=out?'<path fill="none" stroke="#ead0ec" stroke-width="3" d="M-5-13q-8-8 1-15t0-12"/>':
    at(0,-8,glow(lit?64:26+9*embers))+at(0,-4,`<g class="flicker">${flame}</g>`,lit?1.26:embers===2?.94:.64)
  const walk=turn&&!miss?166:128
  const guests=[0,1].map(i=>at(win?196+48*i:walk+35*i,win?103:143,
    `<g class="${win?'seated':'guests'}">${traveler(i,win)}${!win&&i===1?at(10,-3,bread,.72):''}</g>`,
    win?1.53:1.25)).join('')
  const path=clear?'clear':miss==='shadow'?'blocked':steps===1?'one step left':'two steps left'
  const lights=win?row(10,i=>at(29+37*i,24+i*23%33,`<g class="spark">${glow(18)}<path fill="#fffbb3" d="M-2-6h4V6h-4zM-6-2H6v4H-6z"/></g>`)):''
  return `<svg class="feast-art" role="img" viewBox="0 0 400 196" aria-label="${win?'Guests at the table, village glowing!':'Guests on the path.'} Path ${path}. Fire ${out?'out':lit?'bright':embers+' embers left'}">
    ${night}
    ${[0,1,2].map(i=>cottage(i,win,win)).join('')}
    ${orchard?at(32,111,tree,1.3)+at(77,102,tree,.85)+at(382,117,tree,1.18):at(35,90,'<path fill="#fff0ac" d="M-7-1H6v-15Z"/><path fill="#ef6551" d="M-13 0h26l-5 5H-8Z"/>')}
    ${lights}
    <path fill="none" stroke="#50293a" stroke-width="10" d="M76 148V69h46"/>
    <path fill="none" stroke="#cb804b" stroke-width="5" d="M76 146V67h46"/>
    ${at(100,84,clear?glow(39):'')}
    ${at(100,108,`<g class="${ring?'chime':''}">${bell}</g>`,1.25)}
    ${ring?'<path d="M126 76l9-7m-9 18h14m-14 11 9 7" stroke="#fff382" stroke-width="4"/>':''}
    ${!clear?at(miss==='shadow'?86:steps===1?54:30,148,`<g class="creep">${shade}</g>`,2.36):''}
    ${win?guests:''}
    ${at(221,129,table)}
    ${win?at(220,100,bread)+at(193,100,bread,.68)+at(250,100,bread,.68):guests}
    <ellipse fill="#3b3442" cx="327" cy="150" rx="34" ry="9"/>
    ${at(327,150,fire+coals,1.5)}
    ${at(turn?.pip?(ring?110:278):222,171,`<g class="guests">${fox}</g>`,1.42)}
  </svg>`
}
