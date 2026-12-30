import {character,hood,colors} from './valleySprites.js'
import {cols,count,woods} from './trail.js'

export const x=n=>20+40*(n%cols), y=n=>30+40*Math.floor(n/cols)
export const at=(n,art)=>'<g transform="translate('+x(n)+' '+y(n)+')">'+art+'</g>'
const palette=['#235651','#31705b','#529158','#96bc62']
function pine(i){
  const [base,mid,hi,tip]=i%3===0?['#244452','#246156','#3f8160','#7aa556']:palette
  return '<path fill="#173e48" opacity=".3" d="M-16 -5h27v6h-4v3h-21Z"/><path fill="#633f33" d="M-4 0v-14h8V0Z"/>'+
    [0,1,2].map(j=>'<g transform="translate(0 '+(-7*j)+') scale('+(1-.17*j)+')">'+
      '<path fill="'+base+'" d="M-17 -6v-5h4v-6h5v-5h4v-7h8v7h4v5h5v6h4v5Z"/>'+
      '<path fill="'+mid+'" d="M-17 -10h4v-7h5v-5h4v-7h8v9h3v5h4v4H2v3h-7v-3h-7v3h-5Z"/>'+
      '<path fill="'+hi+'" d="M-12 -14h4v-8h4v-7h5v11h-5v5h-8Z"/></g>').join('')+
    '<path fill="'+tip+'" d="M-3 -30v-6h4v6Z"/>'
}
export function cabin(tower=false,lit=false){
  const h=tower?-9:0
  return '<ellipse cy="-1" rx="20" ry="5" fill="#172f36" opacity=".32"/>'+
  '<path fill="#402e37" d="M-14 0v-29h28V0Z"/><path fill="#b0693e" d="M-12 -2v-25h24v25Z"/>'+
  '<path fill="#fbc66b" d="M-11 -2v-21H4v21Z"/><path fill="#492d35" d="M-8 0v-11h7V0Z"/>'+
  '<g transform="translate(0 '+h+')"><path fill="#402e37" d="M-16 -13v-12h32v12Z"/>'+
  '<path fill="'+(lit?'#ffda63':'#448595')+'" d="M-13 -15v-8h6v8Zm9 0v-8h6v8Zm9 0v-8h7v8Z"/>'+
  '<path fill="#512b36" d="M-20 -23v-5l15 -11H6l14 11v5Z"/>'+
  '<path fill="#c84d36" d="M-18 -26l13 -12H6l12 12Z"/><path fill="#ff9543" d="M-18 -26l13 -12H6l-7 12Z"/>'+
  '<path fill="#ffebac" d="M-7 -36v-3H6v3Z"/></g>'+
  (lit?'<circle cy="'+(-20+h)+'" r="30" fill="url(#glow)"/>':'')
}
export function spark(n,found){
  return at(n,'<ellipse cy="-3" rx="13" ry="4" fill="#234948" opacity=".35"/>'+
    (found?'<path d="M-5 -7l4 4 7 -9" fill="none" stroke="#e4ffb7" stroke-width="3"/>':
    '<g class="twinkle"><circle cy="-11" r="23" fill="url(#glow)"/><path d="M0 -24l4 9 7 4 -7 3 -4 9 -4 -9 -7 -3 7 -4Z" fill="#fffacb" stroke="#ee942c" stroke-width="2"/></g>'))
}
export function ground(seed=1){
  let r=seed
  const dice=m=>{r=r*16807%2147483647;return r%m}
  let art='<defs><radialGradient id="glow"><stop stop-color="#ffed84"/><stop offset="1" stop-color="#ffc447" stop-opacity="0"/></radialGradient></defs>'+
    '<rect width="400" height="240" fill="#79aa5d"/>'
  for(let i=0;i<380;i++){
    const a=dice(400), b=dice(240)
    art+='<path fill="'+['#6c9f59','#95bc67','#80b35d','#669556'][dice(4)]+'" d="M'+a+' '+b+'h'+(3+dice(13))+'v3h-3v2h-5Z"/>'
  }
  for(let i=0;i<70;i++){
    art+='<path transform="translate('+dice(400)+' '+dice(240)+')" fill="#4a854d" d="M0 0v-4h2v3h2v-6h2v7Z"/>'+
    '<rect x="'+dice(400)+'" y="'+dice(240)+'" width="3" height="3" fill="'+(i%2?'#fff4af':'#ffd077')+'"/>'
  }
  return art
}
export function road(d){
  return '<path d="'+d+'" fill="none" stroke="#67934c" stroke-width="20" stroke-linejoin="round"/>'+
    '<path d="'+d+'" fill="none" stroke="#dbb973" stroke-width="15" stroke-linejoin="round"/>'+
    '<path d="'+d+'" fill="none" stroke="#f6d485" stroke-width="3" stroke-dasharray="4 11"/>'
}
export const marker=(n,icon)=>at(n,'<circle cy="-18" r="12" fill="#1a3844" stroke="#ffe695" stroke-width="2"/><text x="0" y="-13" fill="#fff2c4" text-anchor="middle" font-size="14" font-weight="bold">'+icon+'</text>')
export function forest(t){
  let art=ground()+road('M0 182H60V60H20 M60 180H140V100H180V60H140V20 M140 180V220H260V180H300V100H340V60H400')
  for(let i=0;i<count;i++)if(woods.rocks.includes(i))art+=at(i,'<g transform="translate(-9 -9) scale(.69)">'+pine(i+1)+'</g><g transform="translate(7 2)">'+pine(i)+'</g>')
  art+=at(woods.home,cabin(false,true))+at(woods.lookout,cabin(true,t.beacon))
  for(const [i,n] of woods.stars.entries())art+=spark(n,t.stars&(1<<i))
  return art
}
export function hero(n){
  return '<g class="walker" style="transform:translate('+x(n)+'px,'+y(n)+'px)">'+
    '<ellipse rx="12" ry="4" fill="#153b42" opacity=".4"/>'+character(hood,colors,0,0)+'</g>'
}
