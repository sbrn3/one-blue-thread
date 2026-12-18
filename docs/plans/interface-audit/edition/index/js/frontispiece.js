// frontispiece — mockup.html main script lines 1432-1438
function frontispiece(){
 const thread=join(24,i=>group(path('M0 -42C-12 -55 -12 -71 0 -82C12 -71 12 -55 0 -42ZM0 -45Q-14 -65 0 -76Q14 -65 0 -45','stroke-width=".68"')+star(0,-89,i%2?1.4:2.8)+path('M0 -77v-11'),`transform="rotate(${i*15})"`))
 const edge=circ(0,0,46)+circ(0,0,43)+circ(0,0,84)+circ(0,0,86,'stroke-width=".5"')+join(4,i=>group(path('M0 -91v-14M-7 -98H7')+star(0,-98,4),`transform="rotate(${i*90})"`))
 const mark=group(join(4,i=>group(path('M7 20Q-2 10 7 5Q12 2 17 7L33 23M9 22Q3 15 7 11Q10 7 15 12L27 24'),`transform="rotate(${i*90} 20 20)"`)),'transform="scale(1.47) translate(-20 -20)" stroke-width="2.1" stroke-linecap="round"')
 const sprays=join(4,i=>group(sprig(59,-68,35,.94)+sprig(69,-59,56,.94)+path('M65 -65q-2 -16 19 -19q0 17-19 19l19-19')+star(91,-91,3),`transform="rotate(${i*90})"`))
 return svg('-118 -112 236 224',thread+edge+sprays+mark,'plate','stroke="currentColor" stroke-width=".88" fill="none"')
}
