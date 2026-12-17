// fringe — mockup.html main script lines 503-509
function fringe(w,h,depth,under=false){
 const R=seed(194)
 return group(join(Math.floor(w/2),i=>{
 const x=i*2+1,j=rnd((R()-.5)*5),dy=rnd(depth*(.69+R()*.31))
 return stroke(`M${x} ${h}q0 6 ${j} ${dy}`,1.45,.86,'none',under?(i%2?'#ae9b80':'#cbbca2'):(i%4?'#ead0a1':'#aa8353'))
 }),`class="fringe"`)
}
