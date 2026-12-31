// Optional village data. Older villages never acquire a card just by opening.
const keys=(value,fields)=>value!=null&&typeof value==='object'&&!Array.isArray(value)&&
  Object.keys(value).length===fields.length&&fields.every(k=>Object.hasOwn(value,k))
const action=a=>['','watch','fetch'].includes(a)
export const crossingName=s=>typeof s==='string'&&s===s.trim()&&s.length<=24&&
  !/[\p{Cc}\p{Cs}\u2028-\u202e\u2066-\u2069]/u.test(s)&&/[^\s\p{Cf}]/u.test(s)

export function validCrossing(c){
  if(!keys(c,['name','sky','pip','courier'])||!crossingName(c.name)||
    typeof c.sky!=='string'||c.sky.length!==4||[...c.sky].sort().join('')!=='..GS')return false
  const {pip:p,courier:r}=c
  return keys(p,['below','shadow','fog'])&&[1,2,3].includes(p.below)&&action(p.shadow)&&action(p.fog)&&
    (r===null||(keys(r,['fetch','empty','bring'])&&typeof r.fetch==='boolean'&&
      typeof r.empty==='boolean'&&typeof r.bring==='boolean'&&(r.fetch||r.empty)))
}

// Only the four cards and the latest instructions. No dock night number,
// hand moves, guest state, test result or references to the active routine.
export function crossing(name,sky,pip,card){
  return {name,sky,pip:{below:pip.below,shadow:pip.shadow||'',fog:pip.fog||''},
    courier:card?{fetch:!!card.fetch,empty:!!card.empty,bring:card.bring}:null}
}

export function crossingSummary({name,sky,pip,courier:c}){
  const cue=c?[c.fetch?'Pip fetches':'',c.empty?'empty shelf':''].filter(Boolean).join(' + '):''
  return ['⛵ '+name, [...sky].map(w=>w==='S'?'Shadow':w==='G'?'Fog':'Clear').join(' / '),
    'Fetch below '+pip.below,'Fog '+(pip.fog||'off'),'Shadow '+(pip.shadow||'off'),
    c?cue+' → '+(c.bring?'bring':'guide'):'By hand'].join(' · ')
}
