// wovenMark — mockup.html main script lines 513-524
function wovenMark(r){
 const w=156,h=270
 const gold='#efce8a',hem=(y,pitch=13)=>braid(w,pitch,y,gold)
 const field=path('M0 0h156v270H0Z',`fill="${bookDye(r)}"`)+path('M0 0h156v28H0ZM0 242h156v28H0Z','fill="#111b48"')+
 stroke('M2 3h152v264H2zM5 6h146v258H5zM3 23h150M3 27h150M3 243h150M3 247h150',1,.83,'none',gold)+hem(15)+hem(255)+
 stroke('M13 30h130v210H13zM78 40l63 94 -63 95 -63 -95zM78 50l56 84 -56 85 -56 -85z',.9,1,'none',gold)+
 join(4,i=>group(sprig(24,83,-10,1.18)+star(39,50,4)+star(43,67,2),`transform="translate(${i%2?156:0} ${i>=2?270:0}) scale(${i%2?-1:1} ${i>=2?-1:1})" fill="none" stroke="currentColor"`))+
 bookSeal(r.b,1.05,78,135)+star(78,67,4)+star(78,201,4)+textile(w,h)
 const under=stroke(join(52,i=>`M${i*3} 0v270`),1,.5,'none','#e3d5ba')
 const tip=group(join(7,i=>path(`M0 ${i*1.5}H156`,`stroke="${i%2?gold:'#f9e4b4'}" stroke-width="1.1" pathLength="1" class="pass pass${i%2}" style="--row:${i}"`)),'class="shuttle"')
 return svg('-11 -6 178 313',under+group(field,'class="make-fabric"')+tip+fringe(w,h,33),'bookmark',`style="color:${gold};--dye:${bookDye(r)};--etch:${gold};--ground:${bookDye(r)}"`)
}
