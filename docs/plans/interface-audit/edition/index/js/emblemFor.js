// emblemFor — mockup.html main script lines 65-94
function emblemFor(book){
 const theme=bindings[book][1]
 let emblem=''
 const engrave=path('M-30 51h60M-25 54h50M-19 57h38','stroke-width=".65"')
 const rays=rotated(48,i=>path(`M0 -35V-${i%2?38:42}`,'stroke-width=".85"'))
 if(theme==='harp'){
  const arms=join(2,i=>group(path('M0 31C-15 31-28 23-23 4S-15-17-24-26Q-31-35-22-35Q-18-35-19-31C-28-32-18-25-15-21C-6-5-29 13-9 20L0 22','stroke-width="1.6"')+path('M-23 -28C-7 -14 -34 11-14 23L-5 26M-4 27l-7-1'),`transform="scale(${i?1:-1} 1)"`))
  emblem=arms+path('M-18-15H18M-18-12H18M-12 34H12M-7 31v3M7 31v3')+join(7,i=>path(`M${(i-3)*3.9} -15v${36-0.7*Math.abs(3-i)}`,'stroke-width=".82"'))+circ(0,26,2)+sprig(-8,47,-48,.89)+group(sprig(-8,47,-48,.89),'transform="scale(-1 1)"')+star(0,-40,5)+star(0,-57,2.4)+star(-9,-34,1.7)+star(9,-34,1.7)+path('M0 -49v-6M0-30v5')+join(2,i=>group(path('M-45 6q1-30 11-38M-40-9l4-4m-5-5-3-4m8-3 5-3')+star(-41,14,2.6),`transform="scale(${i?-1:1} 1)"`))
 }
 if(theme==='boat'){
  emblem=path('M-32 10Q0 17 33 5L22 19H-21ZM-22 14Q3 20 29 9M0 10V-40l15 5L0-30M-3-29Q-14-7-29 5L-3 7ZM4-25Q25-8 27 2L4 6Z','stroke-width="1.6"')+join(7,i=>path(`M${6+i*2.7} ${-21+i*3.1}q4 12 2 ${25-i*3.6}M-6 ${-19+i*3}l${-13+i*1.5} ${24-i*3}`,'stroke-width=".72"'))+join(6,i=>path(`M${i*4-42} ${i*5+22}q5-4 10 0t10 0 10 0 10 0 10 0 10 0${i<3?' 10 0':''}`))+star(-26,-30,5)+star(26,-25,2.5)+star(-10,-50,2)+star(23,-49,3)
 }
 if(theme==='wheat'){
  emblem=join(3,i=>group(path('M0 51Q2 31 0 -26M-1 50Q1 30 -1 -22')+join(7,j=>group(path('M0 0Q-10 -2 -8 -13Q1 -7 0 0ZM-2 -2l-5 -8 -2 -12'),`transform="translate(0 ${16-6*j}) scale(${j%2?1:-1} 1)"`))+path('M0 -24q-5 -6 0-17 6 9 0 17V-53'),`transform="translate(0 26) rotate(${(i-1)*30}) scale(.87) translate(0 -26)"`))+star(-25,-40,3)+star(25,-40,3)+path('M-20 43q16 -16 36 -13M-14 31q14-1 28 10')
 }
 if(theme==='arch'){
  emblem=path('M-32 34v-38a32 32 0 0 1 64 0v38h-8v-38a24 24 0 0 0-48 0v38zM-36 35h72M-40 40h80M-44 45h88M-36 -4h15m42 0h15M-28 0v31M28 0v31')+join(13,i=>group(path('M0 -25v-7'),`transform="translate(0 -4) rotate(${i*15-90})"`))+circ(0,0,8)+rotated(16,()=>path('M0 -12v-7'))+path('M-22 22q10-10 25 0l19-11M-20 28l40 1M-15 34h31')+star(0,-53,4)
 }
 if(theme==='vine'){
  const tendril=path('M-3 52C-1 20 -38 -2 -14 -29C3 -45 25 -32 27 -16C29 -3 11 0 12 -10Q14 -16 20 -12Q24 -7 19 -6M-6 39C-4 23 21 23 20 7M-16 10Q-23 -7 -33 -6Q-43 -4 -37 3Q-32 5 -33 0M-16 -26Q-35 -29 -31 -39M-23 -15Q-3 -23 1 -5M-5 -34Q0 -45 -7 -50')
  emblem=tendril+sprig(4,34,58,.87)+sprig(-9,32,-55,.86)+sprig(-12,-30,-43,.6)+star(4,-51,3.5)+star(25,-37,2.5)+star(-37,18,2)
  for(let i=0;i<4;i++)emblem+=join(4-i,j=>circ(2+(j-(3-i)/2)*7,-3+i*6.6,3.5,'fill="var(--ground)"'))
 }
 if(theme==='star')emblem=rays+circ(0,0,30)+rotated(8,()=>path('M0 -28Q20 0 0 28Q-20 0 0 -28'))+star(0,0,8)

 if(theme==='summit')emblem=path('M-45 24L-12 -33L3 -9L19 -21L44 24ZM-33 5L-18 -9L-10 0L-5 -11L7 4L17 -5L27 2M-42 31H41M-31 37H29M-20 43H19')+star(17,-39,6)+join(12,i=>path('M'+(-39+3*i)+' 23l'+(i*1.6)+' -'+(3*i)))
 if(theme==='olive')emblem=details(olive(),0,0,.9)
 if(theme==='palm')emblem=details(palm(),0,-13,.92)+path('M-26 45Q-4 41 28 46M-17 50H17')+star(28,12,4)
 return emblem
}
