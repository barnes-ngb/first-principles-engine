import {character,hood,colors} from './valleySprites.js'
import {cabin} from './trailArt.js'
import {lights,shopAt} from './trailBoats.js'

const place=(x,y,art,scale=1)=>'<g transform="translate('+x+' '+y+') scale('+scale+')">'+art+'</g>'
const sign=load=>load==='Fish'?
  '<path fill="#29d6ca" stroke="#153951" stroke-width="2" d="M-11 0Q-3 -13 7 -3L14 -8V8L7 3Q-3 13 -11 0Z"/><circle fill="#193148" cx="-5" r="2"/>':
  '<path fill="#fff8c8" stroke="#602949" stroke-width="2" d="M-12 -8h24V8h-24ZM-12 -8L0 2L12 -8"/>'
const person=(x,y,c)=>character(hood,{...colors,r:c},x,y)
const boat=load=>'<ellipse cy="-1" rx="35" ry="6" fill="#104862"/>'+
  '<path stroke="#503447" stroke-width="3" d="M-13 -9V-58"/><path fill="#ff7960" d="M-12 -58h18l-5 4 5 4h-18Z"/>'+
  '<path fill="#ffe6a5" stroke="#53374c" stroke-width="2" d="M-17 -43v27h-13ZM-10 -46h22l15 30h-37Z"/>'+
  place(5,-30,sign(load))+
  '<path fill="#b95339" stroke="#53273c" stroke-width="2" d="M-32 -13h64L21 0h-43Z"/><path fill="#ffb33e" d="M-30 -12h60l-3 4h-54Z"/><path stroke="#79e4d6" stroke-width="2" d="M-32 1h20m4 1h28m3 -3h10"/>'

function quay(chart,light,x,arrived){
  const sun=light==='Sun', load=shopAt(chart,light)
  const lightArt=sun?'<circle r="8" fill="#ffcb46"/><path stroke="#ffcb46" stroke-width="3" d="M0 -14v4M0 10v4M-14 0h4M10 0h4M-10 -10l3 3m14 14 3 3M-10 10l3 -3M7 -7l3 -3"/>':
    '<path fill="#c7f4ff" d="M4 -12A13 13 0 1 0 12 6A12 12 0 0 1 4 -12Z"/>'
  return place(x,0,'<path fill="#345347" d="M-78 84V61H77v26H59v9H-50V84Z"/>'+
    '<path fill="#fbcc75" d="M-76 70H76v12H-76Z"/><path fill="#874537" stroke="#3b3041" stroke-width="3" d="M-57 80H57v47H-57Z"/>'+
    '<path stroke="#df8650" stroke-width="5" d="M-55 84H55M-55 93H55M-55 102H55M-55 111H55M-55 120H55"/>'+
    place(sun?-49:49,74,cabin(true,true),1.12)+place(sun?-49:49,21,lightArt)+
    '<path fill="#823c37" stroke="#502940" stroke-width="2" d="M-25 75V38H25V75Z"/><path fill="#ffce70" d="M-21 42H21V68H-21Z"/>'+
    '<path fill="'+(load==='Fish'?'#0d988c':'#b44e73')+'" d="M-22 26H22L31 44H-31Z"/><path stroke="#fff1b3" stroke-width="7" d="M-14 26l-5 18M0 26v18M14 26l5 18"/>'+
    place(0,57,sign(load),1.25)+person(sun?38:-38,81,'#b95a7b')+
    (arrived?person(sun?60:-60,82,'#06b9a5'):''))
}

// All artwork is assembled from closed game enums, never child-entered text.
export function port(chart,round){
  let art='<defs><radialGradient id="glow"><stop stop-color="#ffcb69" stop-opacity=".55"/><stop offset="1" stop-color="#ffbf42" stop-opacity="0"/></radialGradient></defs>'+
    '<path fill="#28365c" d="M0 0H400V240H0Z"/><path fill="#176779" d="M0 60H400V240H0Z"/><path fill="#197f8b" d="M0 115H400V159H365V169H250V180H175V163H31V151H0Z"/>'+
    '<path fill="#193c52" d="M0 60V25L120 33L159 56L180 38L209 55L238 30L296 46L400 21V60Z"/>'
  for(let i=0;i<36;i++)art+='<path fill="#ffefb0" d="M'+(i*73%400)+' '+(i*17%35)+'h2v2h-2Z"/>'
  for(let i=0;i<64;i++)art+='<path stroke="'+(i%3?'#389daa':'#80d6bf')+'" stroke-width="2" d="M'+(i*73%400)+' '+(64+i*31%174)+'h'+(5+i%12)+'"/>'
  lights.forEach((light,i)=>{art+=quay(chart,light,i?312:88,round.home.includes(light))})
  const count={Sun:0,Moon:0}
  round.home.forEach((light,i)=>{
    const x=light==='Sun'?34+count.Sun++*50:366-count.Moon++*50
    const newBoat=i===round.home.length-1&&round.last.ok
    art+=place(x,169,'<g'+(newBoat?' class="mooring" style="--dx:'+(200-x)+'px"':'')+'>'+place(0,0,boat(chart.line[i]),.72)+'</g>')
  })
  const next=chart.line[round.home.length]
  if(next){
    const wrong=round.last&&!round.last.ok
    const x=wrong?(round.last.light==='Sun'?92:308):200
    art+=place(x,224,'<g class="'+(wrong?'off-course':'incoming')+'" style="--dx:'+(200-x)+'px">'+boat(next)+'</g>')
  }else{
    for(let i=0;i<7;i++)art+=place(112+i*29,199+i%2*10,'<circle r="20" fill="url(#glow)"/><path fill="#ffe685" d="M0 -10l3 7 7 3-7 3-3 7-3-7-7-3 7-3Z"/>')
    art+='<path fill="#764339" stroke="#47283b" stroke-width="2" d="M163 70h74v21h-74Z"/><path stroke="#e9a55a" stroke-width="4" d="M164 74h72m-72 6h72m-72 6h72"/>'
    art+=person(186,86,'#ffb743')+person(213,86,'#49b6ca')
  }
  return '<svg viewBox="0 0 400 240" aria-hidden="true">'+art+'</svg>'
}
