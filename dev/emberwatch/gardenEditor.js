import { applyGarden, beds, deliver, plantings, stamps, starter, undoGarden } from './gardens.js'
import styles from './gardens.css?raw'

const names = {moon:'Moon',sun:'Sun',bridge:'Bridge',tower:'Tower'}
const art = {
  moon:'<path fill="#574c99" d="M1 1h22v22H1z"/><path fill="#fff4c6" d="M14 4a8 8 0 1 0 6 12A8 8 0 0 1 14 4Z"/><path fill="white" d="M18 4l1 3 3 1-3 1-1 3-1-3-3-1 3-1z"/>',
  sun:'<path fill="#953e32" d="M1 1h22v22H1z"/><path fill="#ffae28" d="M12 1l3 5 5-2-2 5 5 3-5 3 2 5-5-2-3 5-3-5-5 2 2-5-5-3 5-3-2-5 5 2z"/><circle cx="12" cy="12" r="5" fill="#fff17b"/>',
  bridge:'<path fill="#48d1ca" d="M0 15h24v7H0z"/><path fill="#683928" d="M0 9h24v7H0zM2 4h4v16H2zm16 0h4v16h-4z"/><path fill="#ffbd68" d="M1 10h22v3H1zM2 5h4v3H2zm16 0h4v3h-4z"/>',
  tower:'<path fill="#485977" d="M5 7h14v15H5z"/><path fill="#d9dadd" d="M3 2h4v4h3V2h4v4h3V2h4v8H3zm2 10h9v10H5z"/><path fill="#273848" d="M10 15h5v7h-5z"/>',
}
const picture = key => '<svg aria-hidden="true" viewBox="0 0 24 24">'+art[key]+'</svg>'
const tile = key => picture(key)+names[key]
export function gardenInvitation(applied) {
  return '<span>'+stamps.map(picture).join('')+'</span><span><b>Mailbox</b>'+
    (applied?'My gardens':'Plant seeds')+'</span>'
}

// Draw the same plots on the practice map and in the village.
const locations = {bridge:[273,108],tower:[371,84]}
export function drawBeds(ctx, plots, night, time=0) {
  const rect = (x,y,w,h,fill) => {
    ctx.fillStyle = fill
    ctx.fillRect(x,y,w,h)
  }
  for (const bed of beds) {
    const [x,y] = locations[bed]
    rect(x-16,y-4,32,9,'#342438')
    rect(x-15,y-3,30,6,night?'#623d45':'#ab6241')
    rect(x-15,y+1,30,2,night?'#956054':'#ffba69')
    for (const offset of [-14,12]) rect(x+offset,y-5,2,9,'#794231')
    for (const stamp of plots[bed]) {
      const sun = stamp==='sun'
      const cx = x+(plots[bed].length===1?0:sun?7:-7)
      const cy = y-(sun?21:14)
      rect(cx-1,cy,3,y-cy,'#173f37')
      rect(cx,cy,1,y-cy,'#9edd5a')
      for (const dir of [-1,1]) {
        rect(cx+dir*3-2,y-7+dir,5,4,'#145334')
        rect(cx+dir*4-1,y-8+dir,4,2,night?'#39936b':'#a7eb4f')
      }
      if (!sun && night) {
        const halo = ctx.createRadialGradient(cx,cy,2,cx,cy,21)
        halo.addColorStop(0,'#c0fbff')
        halo.addColorStop(1,'#57baff00')
        rect(cx-21,cy-21,42,42,halo)
        const sy = cy-10+Math.round(Math.sin(time*3)*2)
        rect(cx-7,sy-2,1,5,'white')
        rect(cx-9,sy,5,1,'white')
      }
      const petals = sun ? [[0,-5],[4,-4],[5,0],[4,4],[0,5],[-4,4],[-5,0],[-4,-4]]
        : [[0,-5],[5,-1],[3,4],[-3,4],[-5,-1]]
      for (const [dx,dy] of petals) rect(cx+dx-3,cy+dy-3,6,6,sun?'#85352a':'#53458f')
      for (const [dx,dy] of petals) rect(cx+dx-2,cy+dy-2,4,4,
        sun?(night?'#c07a39':dy>0?'#ffae22':'#ffe13b'):(night?'#e2ffff':'#dfccff'))
      rect(cx-3,cy-3,6,6,sun?'#612d29':'#8c71d9')
      rect(cx-2,cy-2,3,2,sun?'#bc6436':'#fff9ba')
    }
  }
}

export function gardenEditor({world, menu, panel, closePanel, commit, speak, valley, icon}) {
  const draft = {...(world.garden ?? starter)}
  const sample = {stamp:'sun', then:'tower', else:'tower'}
  const button = (id,text,style='') => '<button id="garden-'+id+'" class="'+style+'">'+text+'</button>'
  const get = id => menu.querySelector('#garden-'+id)
  let night = false

  function show(example=false) {
    const rule = example ? sample : draft
    const row = (field,label,choices) => '<div id="garden-'+field+'" class="ruleRow" role="group" aria-label="'+label+'"><b>'+
      label+'</b>'+choices.map(key=>button(field+'-'+key,tile(key))).join('')+'</div>'
    const line = stamp => '<div id="garden-run-'+stamp+'" class="delivery">'+tile(stamp)+'<span></span></div>'
    const undo = Object.hasOwn(world,'undoGarden')
    const controls = example ? button('back','Back to my rule','gold') :
      button('help',icon('sound')+' Hear clue') + button('example','See example')+
      (undo ? button('undo',world.undoGarden?'Undo planting':'Undo to mailbox') : '')
    panel('Courier’s Gardens','',[], '<style>'+styles+'</style><div id="garden">'+
      '<div class="gardenMain"><section><div class="when">'+icon('mail')+' When mail arrives</div>'+
      row('stamp','If stamp is',stamps)+row('then','Plant at',beds)+row('else','Otherwise at',beds)+
      '<div class="gardenButtons">'+button('try',example?'Replay':'Try both','gold')+
      (example?'':button('apply','Apply'))+'</div></section>'+
      '<section><canvas id="garden-map" width="184" height="124" aria-label="Practice gardens"></canvas>'+
      '<div class="gardenButtons">'+button('day',icon('sun')+' Day')+button('night',icon('moon')+' Night')+'</div>'+
      '<div aria-live="polite">'+stamps.map(line).join('')+'</div></section></div>'+
      '<div id="garden-note" role="status"></div>'+
      '<div class="gardenButtons">'+controls+button('close','Leave')+'</div></div>',
      example?'Example · Both at the tower':'Practice · My rule')
    const map = get('map')
    const ctx = map.getContext('2d')
    let tested, run, delivered=[], active
    function paint() {
      ctx.setTransform(1,0,0,1,-246,-25)
      ctx.drawImage(valley,0,0)
      if (night) {
        ctx.fillStyle = 'rgba(15,19,72,.69)'
        ctx.fillRect(246,25,184,124)
      }
      drawBeds(ctx,plantings(rule,delivered),night)
      for (const bed of beds) {
        const [x,y] = locations[bed]
        ctx.fillStyle = active===bed?'#ffda83':'#142333e6'
        ctx.fillRect(x-18,y+6,36,13)
        ctx.fillStyle = active===bed?'#362415':'#fff4ce'
        ctx.font = 'bold 10px sans-serif'
        ctx.textAlign = 'center'
        ctx.fillText(names[bed],x,y+16)
      }
      get('day').setAttribute('aria-pressed',!night)
      get('night').setAttribute('aria-pressed',night)
    }
    function highlight(field) {
      for (const key of Object.keys(rule)) get(key).classList.toggle('current',key===field)
    }
    function reset() {
      clearTimeout(run)
      tested = null
      active = null
      delivered = []
      highlight(null)
      for (const [field,value] of Object.entries(rule)) {
        for (const key of field==='stamp'?stamps:beds) {
          const choice = get(field+'-'+key)
          choice.setAttribute('aria-pressed',value===key)
          choice.disabled = example
          choice.onclick = () => {
            if (example || rule[field]===key) return
            rule[field]=key
            reset()
          }
        }
      }
      for (const stamp of stamps) get('run-'+stamp).lastElementChild.textContent = 'Ready'
      get('try').disabled = false
      if (!example) get('apply').disabled = true
      get('note').textContent = 'Choose a stamp and two beds. Try both letters.'
      paint()
    }
    function play() {
      reset()
      const copy = {...rule}
      get('try').disabled = true
      function step() {
        if (!menu.open || !menu.contains(map)) return
        const stamp = stamps[delivered.length]
        if (!stamp) {
          active = null
          highlight(null)
          get('try').disabled = false
          if (!example) {
            tested = copy
            get('apply').disabled = false
          }
          get('note').textContent = example?'Two paths can lead to the same bed.':'See them at night, change a choice or Apply at home.'
          paint()
          return
        }
        const result = get('run-'+stamp).lastElementChild
        const {branch,bed} = deliver(copy,stamp)
        highlight('stamp')
        active = null
        paint()
        result.innerHTML = 'Is it '+tile(copy.stamp)+'?'
        get('note').textContent = names[stamp]+' letter · Check the stamp.'
        run = setTimeout(()=>{
          if (!menu.open || !menu.contains(map)) return
          highlight(branch)
          const match = branch==='then'
          result.innerHTML = (match?'Yes':'Otherwise')+' → '+tile(bed)
          get('note').textContent = (match?'It matches! Plant':'Different stamp. Plant')+' at the '+bed+'.'
          delivered.push(stamp)
          active = bed
          paint()
          run = setTimeout(step,1250)
        },1050)
      }
      step()
    }
    reset()
    get('try').onclick = play
    get('day').onclick = () => {night=false;paint()}
    get('night').onclick = () => {night=true;paint()}
    get('close').onclick = () => {clearTimeout(run);closePanel()}
    if (example) {
      get('back').onclick = () => show()
      play()
    } else {
      get('example').onclick = () => show(true)
      get('help').onclick = () => {
        const clue = 'If the stamp is '+names[rule.stamp]+', plant at the '+rule.then+'. Otherwise, plant at the '+rule.else+'.'
        get('note').textContent = clue
        speak(clue)
      }
      get('apply').onclick = () => {
        if (tested) commit(applyGarden(world,tested),'Your gardens are planted!')
      }
      if (undo) get('undo').onclick = () => commit(undoGarden(world),world.undoGarden?'Previous gardens restored.':'Seeds back in the mailbox.')
    }
  }
  show()
}
