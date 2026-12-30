import { fox, traveler as courier } from './riverScene.js'

const coats=['#4be0bf','#fd886e','#cd91ff']
export function traveler(i,wave){
  return `<path fill="#311d39" d="M-8 0v-11h-3v-12h4v-5H6v4h5v13H8V0H3v-3h-6v3z"/>
    <path fill="${coats[i]}" d="M-6-4v-10h-3v-7h4v-5H4v4h5v8H6v10z"/>
    <path fill="#ffce91" d="M-5-20H7v7H-5z"/><path fill="#372339" d="M-2-18h2v3h-2zM4-18h2v3H4z"/>
    <path fill="#fff3a4" d="M-8-13H7v3H-8zM-5-29H1v4h-6z"/>
    ${wave?'<g class="hello"><path stroke="#422847" stroke-width="6" d="M7-8l6-8"/><path fill="#ffd29b" d="M10-20h6v6h-6z"/></g>':''}`
}
const can=`<path stroke="#4c2638" stroke-width="2" fill="#ffab31" d="M-10 0v-20h4v-5h11v5h5V0z"/>
  <path fill="#fff892" d="m0-17 5 9-5 5-5-5Z"/>`
export const waiting=`<svg style="width:69px;height:27px" aria-hidden="true" viewBox="0 0 81 32">${coats.map((_,i)=>
  `<g transform="translate(${11+27*i} 31)">${traveler(i,true)}</g>`).join('')}</svg>`
const boat=`<path fill="#ffda70" d="M-2-30v19h-12zM1-27v16h11z"/>
  <path fill="#ff8563" d="M-16-9h32L10-2h-20z"/><path stroke="#9aece0" stroke-width="2" d="M-13 0h26"/>`
export const portrait=(bring,ride=false)=>`<svg aria-hidden="true" viewBox="-16 -31 32 32">${bring?can:ride?boat:traveler(0,true)}</svg>`

export function cottage(i,lit,newly){
  return `<g transform="translate(${303+i*38} 63)">
    <path fill="#905151" stroke="#34223d" stroke-width="2" d="M-15 0v-23L0-40l15 17V0Z"/>
    <path fill="${coats[i]}" stroke="#39284e" stroke-width="2" d="M-20-22 0-46 20-22h-9L0-35l-11 13Z"/>
    <path fill="#3b2540" d="M-10 0v-22h20V0z"/>
    ${lit?`<g class="${newly?'welcome':''}"><circle cy="-12" r="26" fill="url(#honey)"/>
    <path fill="#fffda0" d="M-7-19h14v14H-7z"/><path stroke="#9f533b" stroke-width="2" d="M0-19v14m-7-7H7"/></g>`:''}
  </g>`
}

// Board in order. Only a safe fourth move puts passengers ashore.
export function tripPicture(goal,state,turn,onDuty=false){
  const {moves,guided,shelf}=state
  const home=moves===4
  const sail=turn&&!turn.miss
  const fetch=turn?.action==='fetch'
  const x=75+44*moves
  const lit=turn?.miss!=='Lamp went out'
  const people=coats.slice(0,goal)
  const at=(x,y,art)=>`<g transform="translate(${x} ${y})">${art}</g>`
  const stars=Array.from({length:50},(_,i)=>
    `<path fill="#ffefad" d="M${(i*71)%400} ${(i*31)%49}h2v2h-2z"/>`).join('')
  return `<svg class="inlet" viewBox="0 0 400 172" role="img" aria-label="${guided} ${home?'home':'aboard'}, ${goal-guided} waiting. Boat ${moves} of 4.">
    <defs>
      <linearGradient id="bay" x2="0" y2="1"><stop stop-color="#1e1b4e"/><stop offset=".47" stop-color="#d36a89"/><stop offset=".48" stop-color="#418da7"/><stop offset="1" stop-color="#102541"/></linearGradient>
      <radialGradient id="honey"><stop stop-color="#fff994"/><stop offset="1" stop-color="#ffb13a" stop-opacity="0"/></radialGradient>
    </defs>
    <path fill="url(#bay)" d="M0 0h400v172H0z"/>${stars}
    <circle cx="149" cy="43" r="40" fill="url(#honey)"/><circle cx="149" cy="43" r="20" fill="#fff5bb"/>
    <path fill="#5f406c" d="M0 48 40 21 101 67 132 51 180 67 236 23 288 65 352 20 400 50V84H0Z"/>
    <path fill="#233451" d="M0 43 23 59 67 48 112 76 180 67 221 49 309 71 400 22V84H0Z"/>
    <path stroke="#ffc290" opacity=".73" stroke-width="3" d="M123 88h55m-41 6h30m-20 7h33m-50 7h40m-37 8h20m-13 39h40m-63 8h47"/>
    <path class="flow" stroke="#a0e5ed" stroke-width="2" stroke-dasharray="12 22" opacity=".5" d="M0 98h400M0 129h400M0 153h400M0 165h400"/>
    <path fill="#284851" d="M277 90v-23l23-11h100v39z"/>
    ${people.map((_,i)=>cottage(i,home&&i<guided,home&&sail)).join('')}
    <path stroke="#43293c" stroke-width="8" d="M15 91v25M80 91v22M313 133v24M386 133v29"/>
    <path stroke="#502c3c" stroke-width="3" fill="#bb6948" d="M0 80h97v17H0M296 127h104v16H296Z"/>
    <path stroke="#ffbd6f" stroke-width="4" d="M0 83h95M298 130h102"/>
    ${turn?.sky==='G'?'<path stroke="#dafcfe99" stroke-width="8" stroke-linecap="round" d="M36 34h79m40 3h102M85 55h115M131 79h111"/>':''}
    ${turn?.sky==='S'?at(211,53,`<g class="${turn.action==='watch'?'repel':''}"><path fill="#351e47" stroke="#b58df4" stroke-width="2" d="M-18 14v-30l9 6h18l9-6v30L8 9l-8 6-8-6z"/><path fill="#ffe587" d="M-11-5l7 2v4h-7zM11-5 4-3v4h7z"/></g>`):''}
    <path stroke="#522c40" stroke-width="6" d="M305 126V66"/>
    ${lit?`<g class="${fetch?'refill':''}"><circle cx="305" cy="87" r="43" fill="url(#honey)"/><path fill="#ffe38355" d="M305 79 20 105v39l285-52Z"/></g>`:''}
    <path fill="${lit?'#fff88b':'#3b3951'}" stroke="#50233a" stroke-width="3" d="M294 75h22v21h-22z"/><path fill="#ff724c" d="m288 75 17-12 17 12z"/>
    ${at(338,126,`<g transform="scale(-1.25 1.25)"><g class="wag">${fox}</g></g>`)}
    <path fill="#663b42" stroke="#ffb96a" stroke-width="2" d="M362 126v-31h33v31Z"/>
    ${shelf||fetch?at(378,124,`<g class="${fetch?'carry':''}">${can}</g>`):''}
    ${onDuty?at(77,80,`<g class="wag">${courier(0,0)}
      ${state.courier?.bring?at(13,0,'<g transform="scale(.75)">'+can+'</g>'):
        '<path stroke="#ffb554" stroke-width="5" d="M6-10l9-7"/><path fill="#ffd794" d="M12-21h6v6h-6z"/>'}
    </g>`):''}
    ${people.map((_,i)=>{
      if(i>=guided)return at(16+i*29,80,traveler(i,true))
      const board=x-28+i*28
      const dest=home?303+i*38:board
      const start=turn?.guide&&guided===i+1?16+i*29:board-44
      const lift=turn?.guide&&guided===i+1?80:134
      return at(dest,home?84:134,`<g style="--dx:${start-dest}px;--dy:${lift-(home?84:134)}px" class="${sail?'crossing':''}">${traveler(i,home)}</g>`)
    }).join('')}
    ${at(x,136,`<g class="${sail?'crossing':''}" style="--dx:-44px;--dy:0px">
      <path fill="#e85f48" stroke="#49293f" stroke-width="3" d="M-47-7h94L33 9h-65Z"/>
      <path stroke="#ffd878" stroke-width="4" d="M-43-5h86"/><path stroke="#9aece0" stroke-width="3" d="M-36 12h73"/>
    </g>`)}
  </svg>`
}
