// sky — mockup.html main script lines 295-312
function sky(family){
 const R=seed(108)
 const starry=family==='stars'
 const x=family==='lamp'||family==='sea'||family==='city'||family==='vines'?121:247
 const rays=join(42,i=>path(`M${x} 20V${rnd(18-R()*12)}`,`transform="rotate(${i*360/42} ${x} 40)" stroke="${sunInk}" stroke-width=".7" opacity=".6"`))
 const disk=circ(x,40,17,`fill="${sunInk}"`)+join(12,i=>path(`M${x-17} ${34+i*1.36}h${i<5?5:i+2}`,`stroke="${paper}" stroke-width=".5"`))
 const moon=path(`M${x+2} 23a16 16 0 1 0 13 23 15 15 0 0 1-13-23`, `fill="${sunInk}"`)+star(x+8,33,2.6)
 let s=layer('air',join(38,()=>stroke(`M${rnd(R()*380)} ${rnd(12+R()*43)}h${rnd(5+R()*43)}`,.55,.2)))
 s+=layer('constellation',starfield(R,starry?128:90,starry?76:48),`style="color:${sunInk}"`)
 s+=layer('sun',rays+disk)+layer('moon',moon,`style="color:${sunInk}"`)
 if(starry){
 s+=layer('firmament',join(9,i=>stroke(`M${94+i*8} 6q-21 29 -98 54`,.55,.62,'none',sunInk))+star(89,24,7)+star(123,42,4)+star(49,40,3)+star(303,22,4)+star(337,10,2),`style="color:${sunInk}"`)
 }else{
 const birds=stroke('M137 18q7-1 10 4 2-6 9-8M161 26q4 0 6 3 2-5 6-5M123 28q3-1 6 2 1-3 5-4',1.25)
 s+=layer('swallows',x===121?details(birds,135,0,.95):birds)
 }
 return layer('sky',s)
}
