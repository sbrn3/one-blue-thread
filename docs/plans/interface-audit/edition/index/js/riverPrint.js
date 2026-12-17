// riverPrint — mockup.html main script lines 967-1018
function riverPrint(){
 const R=seed(1204),m=ink,g=paper,red=sunInk
 const fill=(d,c=m,o=1)=>path(d,`fill="${c}" opacity="${o}"`)
 const cut=(d,w=1,c=g,o=1)=>stroke(d,w,o,'none',c)
 const f=(fn)=>points(132,i=>[3*i,fn(i*3)])
 const bank=(fn,depth,step,opacity,direction=1)=>{
  const d=f(fn)+'V149H0Z'
  const striation=join(depth,i=>f(x=>fn(x+direction*.56*i)+1.4+(i*step)+R()*.64+.4*sin(x*.13+i*.5)))
  return fill(d,g)+fill(d,m,opacity)+cut(striation,step*.37,g,.85)
 }
 const cypress=(x,y,h)=>{
 const a=t=>h*.086*(.8+.2*R())*Math.pow(Math.max(0,sin(t*pi)),.6)*(.51+.78*t)
 let d=`M${x} ${y-h}`
 for(let flip of [1,-1])for(let i=0;i<=40;i++){
 const k=flip===1?i/40:1-i/40
 d+=`L${rnd(x+flip*a(k)+sin(k*8)*.38)} ${rnd(y-h+h*.91*k)}`
 }
 return fill(d)+cut(`M${x} ${y-1}v-${rnd(h*.4)}`,Math.max(.8,h*.035),m)+cut(`M${x-1} ${rnd(y-h*.23)}q-1 -${rnd(.36*h)} .2 -${rnd(h*.52)}`,.5,g,.67)
 }
 const bg=layer('sky',layer('sun',circ(267,37,23.5,`fill="${red}"`)+join(7,i=>cut(`M243 ${38+i*2}h${6+i*2}`,.7)))+
  layer('moon',path('M271 12a22 22 0 1 0 16 32 22 22 0 0 1-16-32',`fill="${red}"`)+star(278,25,3.5),`style="color:${red}"`)+
  layer('constellation',starfield(R,71,46),`style="color:${red}"`)+
  layer('swallows',cut('M109 31q6-2 10 3 1-6 9-8M131 23q6-2 10 3 1-7 11-10M148 30q5 0 7 3 2-5 8-6',1.45,m))+
  join(26,()=>cut(`M${rnd(390*R())} ${rnd(15+R()*34)}h${rnd(12+R()*45)}`,.54,m,.29)))
 let d=bank(x=>55+5.2*sin(.053*x+.3)+3.5*sin(x*.09)+1.5*sin(x*.21)+1.4*R()-Math.abs(x-200)*.059,19,1.45,.35)
 d+=bank(x=>62+6*cos(.038*x-1)+3.6*cos(x*.061)+1.1*sin(.41*x),21,1.72,.73)
 d+=bank(x=>75+10*sin(x*.027+2.4)+3.4*sin(.048*x),16,2.3,.96,-1)
 const horizon=layer('hills',d)
 d=fill('M0 81Q65 73 117 86T230 81Q343 67 390 90V143H0Z',g)
 d+=fill('M0 81Q65 73 117 86T230 81Q343 67 390 90V143H0Z',m,.9)
 d+=join(28,i=>cut(f(x=>83+5*sin(.03*x-1.6)+i*2+R()*.58),.9))
 d+=fill('M219 80C149 82 249 90 234 94C222 98 112 88 105 105C101 114 180 116 181 132L178 141H288C283 110 126 113 143 104C163 96 275 106 266 93C261 86 169 85 219 80Z',g)
 d+=layer('water',cut('M192 83h23m3 7h15m-35 9l41 .4m-120 8h9m10 3h16m23 9h29m-14 3h32m-4 2h17m-51 6h25',.93,m,.77))
 d+=join(31,i=>cypress(275+i*2.6,80+2*sin(i*.37),2+12*R()))
 d+=join(15,i=>cypress(i*3,84+3*cos(i*.4),6+13*R()))
 for(const [x,y,h] of [[9,95,50],[28,94,75],[46,94,58],[64,94,68],[82,96,39],[349,97,63],[365,97,81],[383,99,51],[330,97,38]])d+=cypress(x,y,h)
 for(let side of [0,1]){
 const shape=x=>side?79+Math.pow(Math.max(0,390-x)/116,1.57)*59:80+Math.pow(x/172,1.45)*61
 d+=fill(f(shape)+'V150H0Z')
 const grass=join(138,i=>{
 const x=side?390-i*.87:i*1.14
 const sy=shape(x)+R()*7,h=R()*8
 return `M${rnd(x)} ${rnd(sy)}l${rnd(R()*5-2.5)} -${rnd(h)}`
 })
 d+=cut(grass,.95,m)
 d+=join(14,i=>cut(f(x=>shape(x)+4+i*3.3+sin(i*2+x*.1)*.5+R()*.57),i%4===0?1:.54,g,.96))
 }
 return group(bg+horizon+layer('valley',d),`class="engraving scene-river" data-plate="river" color="${m}"`)
}


// Both treatments use the same panes, review queue, reading place and text.
