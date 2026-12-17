// landscape — mockup.html main script lines 341-484
function landscape(r){
 if(letterpress&&r.b==='psalms'&&r.c===23){
 if(!gallery.has('relief'))gallery.set('relief',riverPrint())
 return gallery.get('relief')
 }
 const family=familyOf(r)
 const creation=r.b==='genesis'&&r.c===1,cityRiver=r.b==='revelation'&&r.c===22
 const slot=creation?'first-waters':cityRiver?'river-of-life':family
 if(gallery.has(slot))return gallery.get(slot)
 const R=seed(1226),sh=stroke,pts=points
 let s='',print=sky(family),foreground=''
 function mount(name){print+=layer(name,s);s=''}
 function ridge(y,rows,alpha,width,step){
  let d=pts(99,i=>[i*4,y(i*4)])
  s+=sh(d+'L400 153H0Z',.3,1,paper)
  let lines=''
  for(let j=0;j<rows;j++)lines+=pts(99,i=>[i*4,y(i*4)+j*step*(1+.17*sin(i*.1+j*.036))+.48*R()+.4*sin(i*2+j*.5)])
  s+=sh(lines,width,alpha)
 }
 function range(x){
  if(family==='peaks')return 24+Math.min(Math.abs(x-81)*.62,Math.abs(x-147)*.77+18,Math.abs(x-321)*.75+6)+1.4*sin(x*.33)+1.5*cos(x*.17)
  if(family==='desert')return 72+15*sin(x*.026)+1.5*sin(x*.1)
  if(family==='stars')return 78+13*cos(x*.046)+2*sin(x*.21)
  if(family==='sea')return 58+12*sin(x*.036)+4*cos(x*.045)+1.4*sin(x*.2)
  if(family==='fields'||family==='vines')return 67+9*cos(x*.03)+2*sin(x*.088)
  return 47+7*sin(x*.049)+3*sin(x*.12)+3*cos(x*.02)+Math.abs(193-x)*-.02+1.2*sin(x*.36)
 }
 ridge(range,18,.5,.68,2)
 if(!['desert','stars','fields','vines','peaks'].includes(family))ridge(x=>(family==='sea'?72:64)+8*sin(x*.031+2)+4*sin(x*.064)+1.5*sin(x*.19),15,.6,.77,2)
 if(family==='peaks')s+=join(160,i=>{
 const x=i*2.5
 return sh(`M${x} ${rnd(range(x))}l${rnd(-9+18*sin(x*.03))} ${rnd(9+R()*19)}`,.74,.7)
 })
 if(family!=='stars'&&family!=='desert')ridge(x=>(family==='sea'?81:family==='fields'||family==='vines'?82:68)+13*sin(x*.021-2.3)+2*sin(x*.041),17,.7,.94,1.93)
 if(family==='desert')ridge(x=>84+15*cos(x*.03),17,.56,.84,2.1)
 mount('hills')
 function town(x,y,k){
 let d=''
 for(let j=0;j<5;j++){
 let w=18+R()*19,h=15+R()*20
 let a=j*24,b=-h
 d+=sh(`M${a} ${b}h${w}V0h-${w}Z`,1,1,paper)+join(9,i=>sh(`M${a+w-i*.92} ${b}v${h}`,.68,.74))+sh(`M${a} ${b}v-3h${w+1}v3h-${w+1}ZM${a+5} -2v-7a3 3 0 0 1 6 0v7Z`,1,1,paper)
 }
 d+=sh('M28 -47h58v40H28ZM24 -47v-3l33 -16 32 16v3H24M30 -52h52L57 -63Z',1.25,1,paper)
 d+=join(7,i=>sh(`M${30+i*8} -45h5v31h-5ZM${32+i*8} -43v27`,1,1,paper))
 d+=sh('M25 -13H89v4H25ZM22 -9h71v4H22Z',1,1,paper)
 return details(d,x,y,k)
 }
 function tree(x,y,h){
  let w=h*(.066+.04*R()),d=`M${x} ${y-h}`
  for(let t of [1,-1]){
   for(let i=0;i<=48;i++){
    let f=t===1?i/48:1-i/48
    d+=`L${rnd(x+t*w*Math.pow(sin(pi*f),.63)*(.73+R()*.39)*(.56+f*.75)+sin(f*8)*w*.09)} ${rnd(y-h+f*h*.92)}`
   }
  }
  return sh(d,.65,1,ink)+sh(`M${x} ${y}v-${h*.7}`,1.5)+path(`M${x} ${y-h*.16}q${rnd(-w/3)} -${rnd(h*.31)} .2 -${rnd(h*.63)}`,'stroke="var(--ground)" stroke-width=".4" fill="none" opacity=".73"')
 }
 
 if(cityRiver){
 s+=town(20,91,.61)+town(265,87,.87)+town(336,90,.59)
 mount('stone')
 }
 if(family==='city'){
 s+=town(35,92,.57)+town(239,91,1.12)+town(165,98,.66)+tree(220,93,41)+tree(235,94,53)+tree(379,94,37)
 mount('stone')
 }
 if(creation){
 s+=sh('M0 82Q121 66 194 82T392 78V148H0Z',.86,1,paper)
 s+=join(24,j=>sh(pts(80,i=>[5*i,84+j*2.5+sin(i*.29+j*.43)*4+sin(i*1.5+j)*1.18+R()*.93]),.92,.91))
 s+=layer('water',join(69,i=>{const y=R()*51,x=246+(R()-.5)*(y+11)*1.41
 return sh(`M${rnd(x)} ${rnd(85+y)}l${rnd(5+R()*14)} -.6`,1.2,1,'none',sunInk)}))
 s+=join(8,i=>sh(pts(99,j=>[j*4,120+i*3.4+sin(j*.12+i*.1)*13+sin(j*.18)*4]),1.2,1))
 mount('waters')
 }else if(family==='sea'){
 s+=sh('M0 79Q93 88 216 80T390 82V153H0Z',1,1,paper)
 s+=join(14,j=>sh(pts(79,i=>[5*i,84+j*4.1+sin(i*.8+j*.75)*1.22+R()]),.8,.8))
 s+=layer('water',join(130,i=>sh(`M${rnd(R()*391)} ${rnd(86+R()*48)}l${rnd(2+R()*18)} -1`,i%4?.92:1.45,.86)))
 s+=details(sail(),66,91,.31)+details(sail(),306,87,.21)
 s+=layer('boat',details(sail(),215,96,.97))
 s+=join(13,i=>sh(`M${rnd(184+R()*45)} ${rnd(112+R()*16)}h${rnd(5+R()*21)}`,.96,.88))
 s+=sh('M0 95l16 5 14 7 14 -3 22 14 17 -1 35 21H0ZM390 98l-28 7 -14 -3 -20 15 -30 3 -28 20h120Z',1,1,ink)
 s+=join(26,i=>sh(`M${rnd(R()*54)} ${rnd(119+R()*23)}l12 -1M${rnd(347+R()*37)} ${rnd(111+R()*25)}l-10 7`,1,.83,'none',paper))
 mount('lake')
 }else{
 ridge(x=>91-7*cos(x*.025)+3*cos(x*.05),22,.83,1.1,2.18)
 if(['river','garden','lamp'].includes(family)){
 s+=sh('M214 78c-44 7 66 3 54 16s-100 8-103 21c-3 11 69 12 48 38H69c55-26 9-27 34-44s131-8 145-17c9-7-82-6-34-14Z',.95,1,paper)
 s+=layer('water',join(22,i=>{let x=118+R()*121,y=97+R()*29;return sh(`M${rnd(x)} ${rnd(y)}h${rnd(R()*14)}`,.57,.71)}))
 s+=sh('M200 82q3 2 28 3M220 90q22-1 21 2-1 3-43 5m-30 8q9-2 25-2m-62 11h16m-21 4h15m-10 6h36m-30 5h38',.76)
 
 if(family==='garden')s+=details(olive(),91,90,.99)+details(olive(),317,93,.55)
 if(family==='lamp')foreground+=details(oilLamp(),290,81,1.19)
 if(cityRiver){
 s+=details(olive(),87,96,.87)+details(olive(),289,95,.78)
 }else if(family==='river'){
 s+=join(35,i=>tree(271+i*2.5,82+4*sin(i*.16),3+R()*12))
 s+=tree(287,86,39)+tree(301,88,55)+tree(313,88,42)+tree(327,88,28)
 s+=tree(77,89,51)+tree(56,86,65)+tree(40,86,43)+tree(26,83,31)
 
 }
 }else if(family==='fields'||family==='vines'){
 s+=town(280,86,.44)+tree(263,86,32)+tree(254,86,23)+tree(344,88,21)
 s+=sh('M0 91Q130 70 212 89Q320 115 392 92V142H0Z',1.1,1,paper)
 s+=join(52,i=>{const x=-390+i*22;return sh(`M${90+i*4} ${83+sin(i*.141)*3}Q${rnd(x*.38+120)} 103 ${x} 139`,.8,.88)})
 s+=join(15,j=>sh(`M0 ${89+j*3}q97 -11 200 3t198 0`,.72,.85))
 if(family==='fields'){
 s+=join(65,i=>stroke(`M${5*i} 105l${i%3} -${rnd(2+R()*8)}`,.97,.78))
 foreground+=layer('grainheads',join(10,i=>details(wheat(),i<5?15+i*19:300+16*(i-5),101+R()*17,.65+R()*.52,i<5?-30+i*15:-26+(i-5)*13)))
 }else{
 s+=join(6,i=>details(group(sprig(0,0,0,1),'fill="var(--ground)" stroke="var(--etch)"'),14+i*17,119,1.22+R()*.57,i*13-36))
 foreground+=details(group(emblemFor('john'),'fill="none" stroke="var(--etch)" stroke-width="1.25"'),311,78,1.22)
 foreground+=details(group(sprig(0,0,0,1),'fill="var(--ground)" stroke="var(--etch)"'),310,67,1.35,57)
 }
 }else if(family==='desert'){
 s+=details(palm(),83,52,1.1,-8)+details(palm(),110,72,.7,7)+details(palm(),309,73,.4)
 ridge(x=>114+12*sin(x*.023+4),15,.85,.97,2.21)
 }else if(family==='stars'){
 s+=join(34,i=>tree(i*12,113+sin(i)*5,5+R()*24))
 }
 if(family==='peaks'||family==='lamp')s+=join(33,i=>tree(i*4,100+R()*10,10+R()*23))
 mount('valley')
 }
 function bank(right){
 let g=x=>right?149-69*Math.pow(x/400,.47)+51/(1+Math.exp((x-244)/20)):81+62*Math.pow(x/106,1.8)
 let field=pts(101,i=>[4*i,g(4*i)])+'V162H0Z'
 let hatches=join(102,i=>{
  let x=i*4,y=g(x)
  return join(4,j=>{let xx=x+j,yy=g(xx);return line(xx,rnd(yy),rnd(xx+(right?10:-9)),rnd(yy+8+R()*25))})
 })
 let vegetation=join(112,i=>{let x=R()*394,y=g(x)+R()*7,h=R()*6;return `M${rnd(x)} ${rnd(y)}l${rnd((R()-.5)*6)} -${rnd(h)}`})
 let strata=join(30,i=>pts(80,j=>[5*j,g(5*j)+i*1.95+sin(j*.15+i*.1)*2+R()*.5]))
 s+=sh(field,.8,1,paper)+sh(hatches,.66,.42)+sh(strata,.92,.94)+sh(vegetation,.86)
 }
 
 if(!creation&&!['sea','fields','vines','desert'].includes(family)){
 bank(true);bank(false)
 mount('banks')
 }
 if(foreground)print+=layer('foreground',foreground)
 print=group(print,`class="engraving scene-${family}" data-plate="${slot}" color="var(--etch)"`)
 gallery.set(slot,print)
 return print
}
