// sprig — mockup.html main script lines 61-64
function sprig(x,y,rot,k=1){
 const leaf=path('M0 0Q-6 -5 -3 -12Q3 -7 0 0ZM0 0l-2 -8')
 return group(path('M0 0Q-7 -16 0 -34')+join(4,i=>group(leaf,`transform="translate(${i===0?-1:-2},${-i*7-1}) rotate(${-36+i*4}) scale(.75)"`)+group(leaf,`transform="translate(-2,${-i*7-3}) rotate(56) scale(-.75,.75)"`))+group(leaf,'transform="translate(0 -33) rotate(25) scale(.85)"'),`transform="translate(${x} ${y}) rotate(${rot}) scale(${k})"`)
}
