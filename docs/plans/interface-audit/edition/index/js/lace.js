// lace — mockup.html main script lines 50-56
function lace(size=122){
 let leaves=join(12,i=>group(path('M0 -9C-11 -12 -23 -30 0 -49C23 -30 11 -12 0 -9ZM0 -12C-7 -19 -15 -28 0 -46C15 -28 7 -19 0 -12Z','stroke-width=".85"')+path('M0 -17Q-9 -29 0 -39Q9 -29 0 -17','stroke-width=".55"')+circ(0,-54,1.3,'fill="currentColor" stroke="none"')+path('M0 -57v-4M0 -7v-4M0 -47v-5'),`transform="rotate(${i*30})"`))
 let rays=join(12,i=>group(star(0,-54,2.1)+path('M0 -42v7M0 -50v4'),`transform="rotate(${15+i*30})"`))
 return svg('-88 -65 176 130',leaves+rays+circ(0,0,6)+star(0,0,2.5)+star(73,0,2.4)+star(-73,0,2.4),'rosette',`stroke="currentColor" stroke-width=".85" fill="none" width="${size}"`)
}


