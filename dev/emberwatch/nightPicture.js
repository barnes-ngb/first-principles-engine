import { fox } from './riverScene.js'
import { character, imp } from './valleySprites.js'

const shadow=(x,y)=>character(imp,{'#':'#27163c',l:'#ffb1fc',p:'#ae6ee7',d:'#7446ae',y:'#ffe993',f:'#fff9cd'},x,y)
const fog='<path d="M3 7h19M6 13h18M2 19h16" stroke="#c3eaff" stroke-width="3" stroke-linecap="round"/>'
const moon='<path fill="#ffe19b" d="M17 2A11 11 0 1 0 24 18Q8 20 17 2"/><path fill="#fffbea" d="m21 3 1 4 4 1-4 1-1 4-1-4-4-1 4-1z"/>'
export function weatherIcon(sky){
  return `<svg aria-hidden="true" viewBox="0 0 26 26">${sky==='S'?shadow(13,24):sky==='G'?fog:moon}</svg>`
}

// Original moonlit inlet. Each safe move brings the boat one buoy closer.
// The last flash outlives the last drop, until a turn actually runs short.
export function nightPicture(progress,fuel,last,next){
  const lit=!last||last.filled>=(last.sky==='G'?2:1)
  const fetching=last?.action==='fetch'
  const move=last&&!last.miss
  const watching=last?.sky==='S'&&!fetching
  const sky=last?.sky??next
  const stars=Array.from({length:28},(_,i)=>
    `<path d="M${(i*47)%400} ${3+(i*7)%40}h2v2h-2z" fill="${i%3?'#ffe9b7':'#98dfff'}"/>`).join('')
  return `<svg class="inlet" viewBox="0 0 400 158" role="img" aria-label="Boat ${progress} of 4. ${lit?'Lamp shining':'Lamp dark'}. ${fuel} fuel left.">
  <defs>
    <linearGradient id="dusk" x2="0" y2="1"><stop stop-color="#171942"/><stop offset=".48" stop-color="#b26790"/><stop offset=".5" stop-color="#327494"/><stop offset="1" stop-color="#0c3047"/></linearGradient>
    <radialGradient id="lamp"><stop stop-color="#fff8a6" stop-opacity=".85"/><stop offset="1" stop-color="#ffb345" stop-opacity="0"/></radialGradient>
  </defs>
  <path fill="url(#dusk)" d="M0 0h400v158H0z"/>${stars}
  <circle fill="#fff3b1" cx="77" cy="42" r="20"/>
  <path fill="#473967" d="M0 49 25 38 60 61 115 32 150 53 210 27 266 61 325 38 400 62V84H0Z"/>
  <path fill="#1d3150" d="M0 53 55 71 121 66 185 52 251 67 340 49 400 29V83H0Z"/>
  <path fill="none" stroke="#f1c590" stroke-width="3" opacity=".63" d="M56 86h45m-34 6h20m-31 8h32m-26 11h40m-50 16h33m-21 17h40"/>
  <path class="flow" stroke-dasharray="11 23" fill="none" stroke="#67bfcb" stroke-width="2" opacity=".7" d="M0 91h400M8 113h392M17 136h390M-9 149h410"/>
  <g transform="translate(${34+progress*51} 117)">
    <g class="${move?'sail-in':''}">
    <path stroke="#442e46" stroke-width="4" d="M0-8v-53"/>
    <path fill="#ffe5ab" d="M-4-50v31h-24zM4-49v30h17z"/>
    <path fill="#f37450" d="M0-64v12l-22-7zM-32-16h65l-14 15h-39z" stroke="#5a2c43" stroke-width="2"/>
    <path stroke="#ffce6f" stroke-width="4" d="M-31-14h61"/><path stroke="#96eddf" stroke-width="3" d="M-25 0h49"/>
    </g>
  </g>
  <path stroke="#472d36" stroke-width="10" d="M283 93v35m49-35v51m50-51v32"/>
  <path stroke="#502f3d" stroke-width="3" fill="#c27741" d="M268 85h132v21H268z"/>
  <path stroke="#ffc36f" stroke-width="4" d="M270 89h128"/>
  <path stroke="#733e36" stroke-width="3" d="M309 86v19m44-19v19"/>
  <path stroke="#4b283d" stroke-width="6" d="M287 84V35"/>
  ${lit?'<circle cx="287" cy="48" r="64" fill="url(#lamp)"/><path fill="#ffda783b" d="M287 45 0 78v31l287-52Z"/>':''}
  <path fill="${lit?'#fff781':'#405071'}" stroke="#572d40" stroke-width="3" d="M277 36h20v22h-20z"/>
  <path fill="#ce4b36" d="m272 36 15-13 15 13z"/>
  <path stroke="#543040" stroke-width="3" fill="#e89e4a" d="M373 85V63h6v-6h8v6h6v22z"/>
  <g transform="translate(${fetching?352:319} 83) scale(${fetching?1.2:-1.2},1.2)"><g class="wag">${fox}</g></g>
  ${sky==='G'?'<path stroke="#e6feff99" stroke-width="10" stroke-linecap="round" d="M7 39h117m45 4h77M18 74h82m38-5h112M87 123h134"/>':''}
  ${sky==='S'?`<g transform="translate(${watching?169:last?338:225} ${watching?58:76}) scale(1.4)">
    <g class="${watching?'repel':''}">${shadow(0,0)}</g></g>`:''}
  ${progress===4?'<path fill="#fff28b" d="m255 37 3 9 9 3-9 3-3 9-3-9-9-3 9-3zm-58-21 3 7 7 3-7 3-3 7-3-7-7-3 7-3z"/>':''}
  </svg>`
}
