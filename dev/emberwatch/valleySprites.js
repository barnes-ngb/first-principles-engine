export const hood=[
'      ######     ',
'    ##rrrrrr##   ',
'   #roooorrrrr#  ',
'  #roorrrrdddd#  ',
'  #rrr######dd#  ',
' #rrr#vvvvvv#dd# ',
' #rr#vvyvvyvv#d# ',
' #rd#vvyvvyvv#d# ',
' #dd#vvvvvvvv#d# ',
'  #dd########d#  ',
'   #roorrrrrr#   ',
'  #adrrdddadba#  ',
'  #aabbggbbbaa#  ',
'  #p#bbgygbb#p#  ',
'   ##bbbbbbb##   ',
'    #aa###aa#    ',
'    #### ####    '];
export const imp=[
' #         # ',
' #l#     #l# ',
' #pl#####lp# ',
' #ppplllppp# ',
'#pppppppppdd#',
'#pd##ppp##dd#',
'#ddyydddyydd#',
'#ddyydddyydd#',
' #ddddddddd# ',
'#lpddfffddpl#',
' #pdddddddp# ',
'  ###ddd###  ',
'   ##   ##   '];
export const colors={'#':'#241f33',r:'#e94730',o:'#ff9952',d:'#922c36',v:'#33263b',y:'#fff1a4',b:'#328299',a:'#925337',g:'#f6ae34',p:'#ffcd90'};

// Emit each colour as one pixel path, retaining the canvas sprite palette.
export function character(data,palette,x,y) {
  const paths=Object.entries(palette).map(([key,fill])=>{
    let d=''
    data.forEach((line,j)=>Array.from(line).forEach((c,i)=>{
      if(c===key)d+='M'+(i-Math.floor(line.length/2))+' '+(j-data.length)+'h1v1h-1Z'
    }))
    return '<path fill="'+fill+'" d="'+d+'"/>'
  }).join('')
  return '<g transform="translate('+x+' '+y+') scale(1.7)" shape-rendering="crispEdges">'+paths+'</g>'
}
