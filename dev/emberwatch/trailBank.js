// Driftwood floats down this channel. Never drain the village gate supply.
// A fixed-width meadow keeps even a full map small, with no dynamic object keys.
import {count,neighbours,cell} from './trail.js'

export const parts={S:'Shed',W:'Wall',P:'Path',F:'Flowers'}
export const bank=()=>({wood:0,lots:'.'.repeat(count)})
export const land={entrance:40,raft:23,pier:33,landing:38,stones:14,bridge:34}
export const riverCells=[4,14,24,34,44,54]
export const reserved=new Set([...Object.values(land),...riverCells])
export const solid=c=>c==='W'||c==='S'
export function barriers(b,bridge){
  const out=new Set(riverCells)
  out.delete(land.stones)
  if(bridge)out.delete(land.bridge)
  for(let i=0;i<count;i++)if(solid(b.lots[i]))out.add(i)
  return out
}
// Require a route from home to every open square, even before the bridge
// is repaired. Leave each wall and shed accessible, even for removal.
export function connected(b){
  const blocks=barriers(b,false)
  const reached=new Set([land.entrance])
  for(const at of reached)for(const n of neighbours(at))if(!blocks.has(n))reached.add(n)
  return reached.size===count-blocks.size && Array.from(b.lots).every((c,i)=>
    !solid(c)||neighbours(i).some(n=>reached.has(n)))
}
export function validBank(b){
  return !!b && typeof b==='object' && !Array.isArray(b) && Object.keys(b).length===2 &&
    Number.isInteger(b.wood)&&b.wood>=0&&b.wood<=5 &&
    typeof b.lots==='string' && b.lots.length===count && !/[^.SWPF]/.test(b.lots) &&
    [...reserved].every(n=>b.lots[n]==='.') && connected(b)
}
export function design(b,here,piece,to,from){
  if(!cell(to)||reserved.has(to))return {error:'Keep the river and landings clear.'}
  if(b.lots[to]!=='.')return {error:'Already built here. Choose an empty spot.'}
  if(!Object.hasOwn(parts,piece))return {error:'Choose a piece.'}
  if(to===here&&solid(piece))return {error:'You’re standing here. Pick another spot.'}
  const lots=b.lots.split('')
  if(from!==null){
    if(!cell(from)||lots[from]!==piece)return {error:'Pick the piece again.'}
    lots[from]='.'
  }
  lots[to]=piece
  const next={...b,lots:lots.join('')}
  if(solid(piece)&&!neighbours(to).some(n=>!barriers(next,false).has(n)))return {error:'Leave a way to the door.'}
  if(!connected(next))return {error:'That blocks a trail. Leave a way around.'}
  return {lots:next.lots}
}

export const costs={S:2,W:1,P:0,F:0}
export function planBuild(b,here,draft){
  const {to,piece,from}=draft
  const result=design(b,here,piece,to,from)
  if(result.error)return result
  const price=from===null?costs[piece]:0
  if(price>b.wood)return {error:'Find driftwood by the river first.'}
  return {next:{...b,wood:b.wood-price,lots:result.lots}}
}

export const bankLabel=(n,b)=>{
  if(n===land.pier)return 'Bridge camp'
  if(n===land.raft)return 'Driftwood'
  if(n===land.stones)return 'Stepping stones'
  if(n===land.entrance)return 'Forest gate'
  if(n===land.landing)return 'East flag'
  return (parts[b.lots[n]]||'Plot')+' '+(n+1)
}
