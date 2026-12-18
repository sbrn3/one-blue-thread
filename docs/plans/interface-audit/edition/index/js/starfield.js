// starfield — mockup.html main script lines 289-294
function starfield(rng,n,depth=53){
 return join(n,i=>{
 let x=rnd(8+rng()*375),y=rnd(4+rng()*depth)
 return i%7===0?star(x,y,1+rng()*1.35):circ(x,y,.38+rng()*.65,'fill="currentColor"')
 })
}
