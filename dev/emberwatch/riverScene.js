import { character, colors, hood, imp } from './valleySprites.js'
// Hand-cut sprites, on the same 480-pixel grid as the original valley.
export const fox = `<g fill="#52273a">
 <path d="M-15 0v-5h-5v-9h7v3h4v-13h3v3h3v3h7v-3h3v-3h3v13h3v5h-3v6h-6v-3h-6v3z"/>
 <path fill="#ee682c" d="M-13-3v-4h-5v-5h4v3h6v-11h2v2h2v3h9v-2h3v7h3v3H8v5H6v-3H-5v3z"/>
 <path fill="#fff2b9" d="M-18-12h5v6h-5zM-7-11h4v2h8v-2h5v4H7v2H-3v-2h-4z"/>
 <path d="M-4-14h2v4h-2zM5-14h2v4H5zM0-9h4v2H0z"/>
 <path fill="#843542" d="M-11-9h7v6h-3v-2h-2v2h-2z"/><path fill="#ffba49" d="M-9-8h3v2h-3z"/>
</g>`
export function traveler(x,y) {
  return `<g transform="translate(${x} ${y})"><ellipse rx="14" ry="4" fill="#173c4177"/>
    <path fill="#332940" d="M-8 0v-12h-3v-10h4v-5H7v5h4v10H8V0H3v-3h-6v3z"/>
    <path fill="#8360ba" d="M-6-4v-10h-3v-7h4v-4H5v4h4v7H6v10z"/>
    <path fill="#ffd794" d="M-5-19H6v6H-5z"/><path d="M-3-17h2v3h-2zM3-17h2v3H3z"/>
    <path fill="#ffb554" d="M-9-12H8v3H-4v4h-9v-7z"/></g>`
}
function visitor(q){
  if(!q.revealed)return '<circle cx="25" cy="120" r="18" fill="#18243a"/><text x="19" y="128" font-size="22" fill="#fff6bd">?</text>'
  const shadow=character(imp,{'#':'#251836',l:'#e0a1f9',p:'#9b5bc6',d:'#5f3984',y:'#ffeb83',f:'#fffad7'},25,132)
  return (q.broken?'<path stroke="#f35543" stroke-width="4" d="M12 94l8-7 3 8 13-6"/>':
    '<path fill="#fff89c88" d="M56 82 2 101v38h46Z"/>')+(q.visitor?shadow:traveler(25,132))
}
export function scene(g,site,working) {
  const q=g.river
  const trees=Array.from({length:32},(_,i)=>{
    const x=(37*i)%480,y=i<15?19+i%4*6:166+i%3*9
    return `<g transform="translate(${x} ${y})"><path stroke="#543e32" stroke-width="6" d="M0 0v-21"/>
      <path d="M0-50l15 24H9l12 18h-42l12-18h-6Z" fill="${i%2?'#225443':'#20433c'}"/>
      <path fill="#42835e" d="M0-50l15 24L0-34l-15 8Z"/></g>`
  }).join('')
  const path=q.route==='short'?[[155,104],[283,90],[387,141]]:
    [[108,125],[158,111],[215,114],[274,119],[330,129],[387,141]]
  const [x,y]=({wood:[122,96],guide:[347,111],watch:[86,135],map:path[q.mile]})[site]
  const [px,py]=working?({wood:[144+g.wood%3*17,73],guide:[322-q.steps*37,89],watch:[51,136]})[q.active]:[x-26,y-4]
  const friend=q.steps===3&&q.beacon
  const [tx,ty]=friend?[130,132]:[[396,78],[357,62],[312,118],[171,97]][q.steps]
  return `<svg class="land" viewBox="0 0 480 174" aria-label="Pip at the river" role="img">
  <defs><pattern id="grass" width="47" height="31" patternUnits="userSpaceOnUse">
    <path fill="#74a553" d="M0 0h47v31H0z"/><path fill="#9bc860" d="M6 12h6v2H6zM28 27h3v-3h2v6h-5z"/>
    <path fill="#558c46" d="M20 5h7v2h-7zM2 26h4v2H2z"/></pattern></defs>
  <path fill="url(#grass)" d="M0 0h480v174H0z"/>
  <path d="M29 136Q78 96 128 99L180 75H320L384 117L466 92M322 72L395 36" fill="none" stroke="#e2b56e" stroke-width="17"/>
  ${trees}
  <g fill="none" stroke-width="80"><path stroke="#325b41" id="bend" d="M225-40Q264 25 238 86T268 220"/>
    <path d="M225-40Q264 25 238 86T268 220" stroke="#92dccc" stroke-width="69"/><path d="M225-40Q264 25 238 86T268 220" stroke="#338fad" stroke-width="62"/>
    <path d="M225-40Q264 25 238 86T268 220" stroke="#99efe9" stroke-dasharray="8 26" stroke-width="2" class="flow"/></g>
  <g stroke="#5d3930" stroke-width="2">${Array.from({length:12},(_,i)=>i>2&&i<9&&!q.bridge?'':`<rect x="${179+i*10}" y="59" width="10" height="31" fill="${i%2?'#ca7943':'#efad62'}"/>`).join('')}</g>
  <path d="M34 111V66h10v10h10V66h10v10h10V66h10v45z" fill="#344956"/>
  <path fill="#9cb4bc" d="M39 107V81h40v26H65V93H53v14z"/>
  ${q.post?'<path fill="#ac4428" d="M28 67l31-20 31 20z"/>':''}
  <path stroke="#533827" stroke-width="6" d="M169 70V40M412 127V95"/>
  <g stroke="#563244" stroke-width="3"><path fill="${q.beacon?'#fff372':'#697180'}" d="M162 33h14v19h-14z"/>
  <path fill="${q.dock?'#fff372':'#697180'}" d="M405 89h14v19h-14z"/></g>
  ${q.dock?'<path fill="#ffcd6d" d="M259 128h66v19h-66z"/>':''}
  ${Array.from({length:5},(_,i)=>g.taken&(1<<i)?'':`<g transform="translate(${103+i*15} ${52+(i%2)*12}) rotate(-26)">
    <rect width="14" height="8" fill="#bd6737" stroke="#643736"/><circle cx="14" cy="4" r="4" fill="#ffd082" stroke="#643736"/></g>`).join('')}
  ${site==='map'&&q.route==='fog'?'<path fill="#c2deeb77" d="M0 35Q245 0 480 40V136Q244 103 0 132Z"/>':''}
  ${site==='map'&&q.route?path.map(([x,y],i)=>i<=q.mile?'':`<g transform="translate(${x} ${y})"><rect x="-8" y="-8" width="16" height="12" fill="#fff2ab" stroke="#633839"/><path d="M-8-8 0-1 8-8" fill="none" stroke="#904334"/></g>`).join(''):''}
  ${q.beacon?'<circle cx="169" cy="41" r="22" fill="#fff97644"/>':''}
  ${q.dock?'<circle cx="412" cy="96" r="30" fill="#fff27666"/>':''}
  ${site==='watch'?'<path fill="#16204d80" d="M0 0h480v174H0z"/>':''}
  ${site==='watch'&&q.visitor<2?visitor(q):''}
  ${traveler(tx,ty)}
  ${q.route&&!friend?traveler(127,132):''}
  <g style="transform:translate(${px}px,${py}px);transition:transform 1s" class="pip"><ellipse rx="16" ry="4" fill="#10333677"/><g class="wag"><g class="${working?'fetch':''}">${fox}</g></g></g>
  ${character(hood,colors,x,y)}
  </svg>`
}
