import {rescued, distance, assign, river, project, gather, pipReady, runPip} from './outing.js'
import {posts} from './trailIsland.js'
import {morning} from './rules.js'

// Village and river share five logs. Riverbend driftwood is a different supply.
export const onShore=g=>5-g.taken.toString(2).replaceAll('0','').length
const logs=n=>n+(n===1?' log':' logs')

export function repairExample(rule) {
  const copy={...morning(),river:river()}
  assign(copy.river,'wood',rule)
  while(pipReady(copy))gather(copy)
  project(copy,'bridge')
  const left=copy.wood
  while(pipReady(copy))runPip(copy)
  return {copy,left,added:copy.wood-left}
}

export function stockStatus(g) {
  const q=g.river
  if(q?.active!=='wood')return ''
  if(q.paused)return 'Paused'
  if(q.done)return 'Done · Pip rests'
  const need=q.plans.wood.target-g.wood
  if(need<=0)return 'Ready · watching the pack'
  return onShore(g)?'Working':'Shore empty · needs '+logs(need)
}

export function suppliesHint(g) {
  if(onShore(g))return ''
  const q=g.river
  const waiting=q?.active==='wood'&&!q.done&&!q.paused&&g.wood<q.plans.wood.target
  if(!waiting && (g.wood>=2 || (q?.bridge&&q.post) || q?.dock))return ''
  const when=g.phase==='dawn'?'choose New day':'start night, then choose New day'
  return 'Shore empty. In Village, '+when+' for fresh logs.'
}

// The short heading also has to work alone on small screens.
// Only suggest a trip. Never move a hero or start a paused program here.
export function nextMove(g,trails,atRiver=false) {
  const q=g.river
  if(!q||g.phase==='night'||g.damage)return null
  const low=suppliesHint(g)
  if(low)return {
    title:g.phase==='dawn'?'New day brings logs':'Start night for logs',
    clue:low+' Then follow Pip back to the river.',home:true,
  }
  if(q.active&&!q.paused&&!q.done){
    if(q.active==='wood'&&g.wood<q.plans.wood.target)
      return {title:'Follow Pip for wood',clue:atRiver?'Watch Pip refill your pack.':'Pip can gather again at the river. Watch the pack fill.'}
    if(q.active==='watch'&&q.visitor<2)
      return {title:'Check the watch',clue:q.broken?'Follow Pip to Watch. Fix the lantern for free.':'Follow Pip to Watch. Who is at the landing?'}
  }
  if(q.steps===3&&!q.beacon)return {title:'Light the beacon',clue:'Follow Pip to Guide. Light the beacon to bring the courier home.'}
  if(!rescued(q)&&(q.bridge||q.steps||q.post||q.active==='guide'))
    return {title:'Guide the courier',clue:'Follow Pip to Guide. Help the traveler reach home.'}
  if(rescued(q)&&(!q.dock||q.replay)){
    const atLanding=q.route&&q.mile===distance(q)
    const goal=!q.route?'Choose a route.':!atLanding?'Follow the letters.':
      q.steps<3?'Guide the next traveler.':q.visitor<2?'Check the landing.':'Light all four lamps.'
    return {title:'Open the river map',clue:'Follow Pip to Map. '+goal}
  }
  if(trails&&g.trail?.isle){
    const way=atRiver?'Explore woods → Fast travel → Twinlight.':'Visit Twinlight.'
    const {lit,glass}=g.trail.isle
    if(lit===3)return {title:'Boat Calls · practice',clue:atRiver?way+' Try Boat Calls in practice.':
      way+' Can you get three boats home? Practice ends when you leave.',island:true}
    const post=posts.find(p=>!(lit&p.bit))
    const name=post.stone+' post'
    const crew=g.trail.crew
    const goal=lit===0?'Choose the Sun or Moon post.':!(glass&post.bit)?'Find the gem for the '+name+'.':
      crew.lights.includes(post.id)?'Light the '+name+'.':
      crew.plan?.to===post.id?'Check the delivery to the '+name+'.':'Bring a log to the '+name+'.'
    return {title:'Light Twinlight',clue:way+' '+goal,island:true}
  }
  if(trails&&q.dock){
    const t=g.trail
    if(t?.crew)return {title:'Find the ferry',clue:'Explore, then fast travel to Riverbend. Sail from the east flag.',explore:true}
    if(t?.bank)return {title:'Light east camp',clue:'Explore, then fast travel to Riverbend. Bring one log to the east flag.',explore:true}
    return {title:'Explore the woods',clue:t?.beacon?'Explore the woods. Walk from the lookout to Riverbend.':
      t?.stars===7?'Explore the woods. Light the red lookout.':'Explore the woods. Tap a gold spark to walk there.',explore:true}
  }
  return null
}

export function buildClue(g,q,trails) {
  const low=suppliesHint(g)
  if(low)return low+(!rescued(q)?' Or try Guide now.':'')
  const move=nextMove(g,trails,true)
  if(move)return move.clue
  if(q.dock)return 'Open Map to try another crossing.'
  if(q.bridge&&q.post)return rescued(q)?'Open Map for the second landing.':'Try Guide to lead the courier home.'
  const job=q.bridge?'build a watch post':q.post?'patch the footbridge':'patch the footbridge or build a watch post'
  if(g.wood>=2)return 'Spend two logs to '+job+'.'
  if(g.wood+onShore(g)<2)return 'Low on wood. Try Guide and flash Tower to go around the bridge.'
  return 'Gather logs, then teach Pip. Spend two to '+job+'.'
}
