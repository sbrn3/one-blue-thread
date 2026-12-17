// palm — mockup.html main script lines 318-321
function palm(){
 const frond=stroke('M0 0q18 -12 38 10Q17 0 0 0Z',1,1,paper)+join(11,i=>stroke(`M${4+i*2.8} ${-1-i*.75+i*i*.11}l-3 ${4+i*.5}`,1.2))
 return stroke('M-6 62Q4 26 -2 0H2Q9 26 0 63Z',1.3,1,ink)+join(10,i=>stroke(`M${i<6?0:-1} ${9+5*i}l3 1`,.95,.84,'none',paper))+join(7,i=>group(frond,`transform="rotate(${i*42-212}) scale(${.86+.12*(i%2)})"`))
}
