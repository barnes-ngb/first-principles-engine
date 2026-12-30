import {ground,at,road,cabin,marker} from './trailArt.js'
import {land,riverCells} from './trailBank.js'

const fence='<path fill="#623642" d="M-18 0v-16h36V0Z"/><path fill="#c27245" d="M-17 -3v-14h34v14Z"/><path fill="#fed783" d="M-17 -13v-6h34v6Z"/><path fill="none" stroke="#87433b" stroke-width="2" d="M-9 0v-14 M0 0v-14 M9 0v-14"/>'
const art={
  S:cabin(),
  W:fence,
  P:'<path fill="#c39c64" stroke="#f3d39b" stroke-width="2" d="M-18 -24h22v10h-22ZM-6 -10h22V1H-6Z"/>',
  F:[-9,0,9].map((d,i)=>'<g transform="translate('+d+' '+(i===1?-6:1)+')"><path stroke="#25664b" stroke-width="3" d="M0 0v-10"/><path fill="'+(i===1?'#ffefd1':'#ff7961')+'" d="M-6 -10v-5h4v-4h5v4h4v5h-4v4h-5v-4Z"/><circle cy="-12" r="3" fill="#ffd552"/></g>').join('')
}
export function meadow(b,bridge,build){
  let draw=ground(72)+road('M0 182H60V142H137 M220 140H340V180H400 M60 140V60H140 M220 60H300V140')+
    '<path fill="#93644c" d="M153 0h54v240h-54Z"/><path fill="#297c93" d="M157 0h46v240h-46Z"/>'
  for(const n of riverCells){
    draw+=at(n,'<path d="M-23 -30h6v40h-6ZM14 -30h9V10h-9Z" fill="#4cbbbd"/><path d="M-8 -23h11M-14 0h6M8 -5h10M-20 -12h12" stroke="#a6f7db" stroke-width="2"/>')
  }
  draw+=at(land.stones,'<path fill="#446170" stroke="#e1d5ab" stroke-width="4" d="M-25 -12h11v9h-11ZM-6 -19H5v11H-6ZM14 -11h10v10H14Z"/>')
  draw+=at(land.bridge,bridge?
    '<path d="M-27 -22h54V3h-54Z" fill="#704035"/><path d="M-24 -20h48V0h-48Z" fill="#e8a559"/><path d="M-16 0v-21M-5 0v-21M6 0v-21M17 0v-21" stroke="#8f5738" stroke-width="2"/>':
    '<path d="M-29 -14h12v14h-12ZM15 -15h14V0H15Z" fill="#ad7143"/>')
  draw+=at(land.raft,[-10,0,10].map(d=>'<g transform="translate('+d+' 0)"><rect x="-5" y="-24" width="10" height="22" rx="4" fill="#874633"/><circle cy="-6" r="5" fill="#fbd787" stroke="#804739" stroke-width="2"/></g>').join(''))
  draw+=marker(land.entrance,'←')+marker(land.pier,bridge?'✓':'⚒')+marker(land.landing,'⚑')
  for(const [i,c] of Array.from(b.lots).entries())if(art[c])draw+=at(i,art[c])
  if(build&&Number.isInteger(build.to))draw+=at(build.to,'<g opacity=".68">'+art[build.piece]+'</g>')
  if(build)for(let i=0;i<60;i++)if(!riverCells.includes(i)){
    draw+=at(i,'<rect x="-19" y="-29" width="38" height="38" fill="none" rx="4" stroke="'+(i===build.to?'#ffe266':'#efffd2')+'" opacity="'+(i===build.to?1:.35)+'" stroke-width="'+(i===build.to?3:1)+'"/>')
  }
  return draw
}
