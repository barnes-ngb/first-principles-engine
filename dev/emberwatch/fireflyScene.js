// A miniature night stage. Only the firefly, light and reflections move.
export const stops = {home:[60,72],bridge:[180,72],tower:[300,72]}

export function stage(canvas,plots) {
  const {width,height}=canvas
  const backdrop=document.createElement('canvas')
  backdrop.width=width
  backdrop.height=height
  let c=backdrop.getContext('2d')
  const {sin,cos,round,PI}=Math
  const box=(x,y,w,h,color)=>{
    c.fillStyle=color
    c.fillRect(round(x),round(y),round(w),round(h))
  }
  const glow=(x,y,r,color)=>{
    const g=c.createRadialGradient(x,y,0,x,y,r)
    g.addColorStop(0,color)
    g.addColorStop(1,'transparent')
    box(x-r,y-r,r*2,r*2,g)
  }
  const star=(x,y,r,color)=>{
    box(x-r,y,2*r+1,1,color)
    box(x,y-r,1,2*r+1,color)
  }
  let seed=3007
  const rand=n=>Math.floor((seed=seed*16807%2147483647)*n/2147483647)
  const sky=c.createLinearGradient(0,0,0,105)
  sky.addColorStop(0,'#101941')
  sky.addColorStop(.58,'#584588')
  sky.addColorStop(1,'#ff9264')
  box(0,0,width,height,sky)
  for(let i=0;i<112;i++)star(rand(width),rand(66),i%13?0:1,i%3?'#ffdca793':'#c5fcff')
  for(let i=0;i<3;i++) {
    const horizon=['#4a417e','#343566','#222a4b'][i]
    for(let x=0;x<width;x++){
      const y=52+i*13+sin(x/20+i)*10+sin(x/9+i*2)*4+rand(3)
      box(x,y,1,90,horizon)
    }
  }
  function fir(x,y,h) {
    for(let k=0;k<h;k++){
      const w=round(k*.26*(.72+k%10/26))
      box(x-w,y-h+k,w*2+1,1,'#12273e')
      box(x-w,y-h+k,w,1,k%10<5?'#16444b':'#215359')
    }
  }
  for(let x=0;x<width;x+=6)fir(x,99,rand(32)+14)
  box(0,97,width,48,'#163449')
  for(let y=97;y<145;y++) {
    const edge=30+(y-97)*.45+sin(y/5)*3
    box(180-edge,y,edge*2,1,'#24587b')
    box(180-edge+3,y,edge*2-6,1,'#183f64')
    box(180-edge+rand(18),y,rand(8)+1,1,'#428098')
  }
  // Mail cottage with amber windows and a tiled roof.
  box(17,66,36,32,'#713e43')
  box(19,69,32,25,'#aa6049')
  for(let x=19;x<51;x+=6)box(x,69,2,26,'#583343')
  for(let i=0;i<22;i++) {
    box(35-i,46+i,i*2+1,2,'#542745')
    box(35-i,46+i,i+1,1,i%4?'#c24553':'#ee7458')
    box(35,46+i,i,1,i%4?'#913151':'#b44a4f')
  }
  for(const x of [24,39]){
    glow(x+3,82,15,'#ff8622c0')
    box(x,78,8,10,'#ffb347')
    box(x+1,79,6,7,'#fff296')
    box(x+3,78,1,9,'#bd582e')
    box(x,82,8,1,'#bd582e')
  }
  box(58,91,5,17,'#603748')
  box(59,92,2,14,'#d99157')
  box(48,81,25,14,'#631c43')
  box(49,79,22,12,'#ec4c43')
  box(51,82,17,10,'#fff4ba')
  for(let i=0;i<9;i++)box(51+i,82+i/2,17-2*i,1,'#bb6948')
  box(69,73,2,13,'#fbd493')
  box(71,73,8,5,'#ff534d')
  // Bridge and lantern posts.
  box(137,99,86,10,'#482631')
  for(let x=139;x<=217;x+=6)box(x,99,5,6,'#ba7450')
  for(const x of [141,215]) {
    box(x-2,87,5,29,'#67364b')
    box(x-1,86,2,20,'#e39357')
    glow(x,85,18,'#ffc44bb5')
    box(x-2,82,5,6,'#ffc03e')
    box(x-1,82,3,4,'#fff9a9')
  }
  // Stone watchtower.
  for(let j=0;j<11;j++)for(let k=0;k<4;k++) {
    const x=309+k*7
    box(x,49+j*5,7,5,'#303257')
    box(x,49+j*5,6,4,k<2?'#8285a6':'#555a84')
  }
  for(let i=0;i<4;i++)box(308+i*8,43,6,8,'#9496b0')
  box(323,28,2,19,'#a56b53')
  box(325,28,14,7,'#ff5945')
  box(338,30,4,6,'#cc3450')
  glow(321,65,22,'#ffad4b91')
  box(318,59,7,12,'#ffc655')
  box(319,60,5,7,'#fffea0')
  box(319,85,8,15,'#242744')
  for(const x of [0,9,95,118,249,262,350,359])fir(x,106,rand(25)+39)
  for(let i=0;i<290;i++){
    const x=rand(width)
    if(Math.abs(x-180)>45)box(x,99+rand(40),rand(5)+1,2,i%4?'#1d5252':'#337764')
  }
  for (const bed of ['bridge','tower']){
    const [x]=stops[bed]
    box(x-21,99,42,8,'#66394a')
    box(x-21,99,42,2,'#e5934e')
    for(const flower of plots[bed]){
      const moon=flower==='moon', cx=x+(plots[bed].length===2?(moon?-10:10):0)
      box(cx-1,87,2,12,'#7ddf89')
      box(cx-5,94,4,3,'#3bc28c')
      box(cx,92,5,3,'#69d47f')
      glow(cx,87,17,moon?'#9b9bffdf':'#ffb240ae')
      const petals=moon?5:8
      for(let i=0;i<petals;i++) {
        const angle=i*2*PI/petals
        box(cx+5*sin(angle)-2,85-5*cos(angle),5,5,moon?'#d8ceff':'#ffbb2c')
      }
      box(cx-3,84,7,7,moon?'#7854cf':'#8b4129')
      box(cx-1,85,3,3,moon?'#fffed7':'#fff658')
    }
  }
  c=canvas.getContext('2d')
  return (step,progress,t)=>{
    c.drawImage(backdrop,0,0)
    for(let i=0;i<19;i++)box(148+(i*33+t*7)%60,110+i*7%33,4+i%5,1,'#98f8ff66')
    const [x,y]=stops[step?.from??'home']
    const [X]=stops[step?.to??'home']
    const pulse=step?.command==='flash'
    const p=Math.min(1,progress*1.28)
    const leap=step&&!pulse ? sin(PI*p) : 0
    const cx=x+(X-x)*p*p*(3-2*p)+(x===X?leap*8:0)
    const cy=y-8-(x===X?12:32)*leap+sin(t*3)*1.5
    if(pulse&&progress<.8){
      const r=6+progress*41
      glow(cx,cy,42,'#fff886')
      c.beginPath()
      c.arc(cx,cy,r,0,PI*2)
      c.strokeStyle='#fffdb1'
      c.lineWidth=3
      c.stroke()
      for(let k=0;k<6;k++)star(cx+cos(k*PI/3)*r,cy+sin(k*PI/3)*r,2,'#fff')
    }
    glow(cx,cy,21,'#d6fc55ce')
    for(const dir of [-1,1]){
      box(cx+dir*5-2,cy-6+sin(t*22)*2,6,4,'#c1ffff')
      box(cx+dir*5-1,cy-7+sin(t*22)*2,4,2,'#fcffff')
    }
    box(cx-4,cy-5,9,11,'#312541')
    box(cx-3,cy,7,5,'#ffdf32')
    box(cx-2,cy+1,5,3,'#ffffbe')
    for(const d of [-2,2])box(cx+d,cy-3,1,2,'white')
  }
}
