// olive — mockup.html main script lines 325-334
function olive(){
 const R=seed(55)
 const twigs=stroke('M-6 48Q4 21 -3 3L-21 -15 -7 -8 -12 -25 0 -9 12 -29 6 -10 34 -23 6 2Q-4 19 6 48Z',1.35,1,ink)+stroke('M0 46q-5 -29 1 -38M-2 30q4 -21 -3 -32',.9,1,'none',paper)
 let canopy=''
 for(const [x,y,w] of [[-22,-16,15],[0,-27,19],[26,-19,14],[6,-12,15],[-31,-8,11],[34,-11,9],[-12,-8,8]]){
 canopy+=stroke(points(56,i=>{const a=i*pi/27.5,j=w*(.84+R()*.28);return [x+j*cos(a),y+j*sin(a)*.75]}),1,1,paper)
 canopy+=join(54,i=>{const a=R()*pi*2,len=R()**.5*w*.9;return stroke(`M${rnd(x+len*cos(a))} ${rnd(y+len*sin(a)*.69)}l${i%2?1.9:-2} ${i%3?1.2:2.6}`,i%3?1:1.4,.78)})
 }
 return twigs+canopy
}
