// 2 Peter. Radial light, folded mountains, a winding river and a lamp on the near ledge.
function mountain(p,D,night,print,picks) {
  const {sin,cos,PI}=Math, {seed,mix}=Loom, r=seed(21919);
  const [sky,air,haze,star,ink,deep,rock,fire,gold]=D;
  const milk=print?star:'#fff3c8', ice=print?haze:night?'#89d3ee':'#d3caff';
  const {path,rect,line,clip,dot,place,gradient,trace,below}=p;
  const rule=(d,c,w=1)=>path(d,null,c,w);
  rect(0,41,760,285,gradient(41,225,[sky,air,haze,gold]));
  if(!print) p.light(466,111,175,night?'#82d3ff98':'#ffbb859c');
  // A sky woven in concentric threads and engraved rays.
  place(466,111,1,0,()=>{
    for(let i=0;i<41;i++)dot(0,0,35+i*4.8,null,ice+(i%7?'53':'99'),i%7?.55:1.1);
    for(let i=0;i<84;i++)place(0,0,1,i*PI/42,()=>{
      const l=i%7===0?182:48+r()*139;
      if(i%3===0)path('M16 0L'+l+' -6V6Z',star+'24');
      line(15+r()*15,0,l,0,star+(i%3?'8c':'db'),i%3?.72:1.6);
    });
  });
  for(let i=0;i<154;i++){
    const x=r()*760,y=44+r()*151;
    if((x-466)**2+(y-111)**2<49**2)continue;
    if(i%11===0) p.star(x,y,2+r()*3,star);
    else dot(x,y,r()*.95+.38,milk+'ce');
  }
  if(picks.has('stars')){
    const field=seed(789+37);
    for(let j=0;j<22;j++){
      const x=140+129*(field()-.5),y=104+75*(field()-.5),k=4+8*field();
      if(j%4===0)p.light(x,y,21,'#ffba5898');
      p.star(x,y,k,'#fff1bd');
      if(j%3===0)p.star(x,y,k*.75,'#ffcc6a',1.43);
    }
  }
  function morningStar(x,y) {
    place(x,y,1,0,()=>{
      dot(0,0,25,null,milk,1.4); dot(0,0,32,null,star,1);
      for(let i=0;i<8;i++)place(0,0,1,i*PI/4,()=>{
        const h=i%2?31: i%4===0?63:52;
        path('M-6 0L0 -'+h+' 6 0Z',star,milk,1);
        path('M0 0L0 -'+h+' 5 0Z',gold);
      });
      p.star(0,0,29,milk,1);dot(0,0,4.3,print?sky:'#fffff5');
    });
  }
  morningStar(466,111);
  // Rolled cloud banks with repeating incised contours.
  function storm(x,y,k,flip){
    place(x,y,k,0,()=>{
      if(flip)p.ctx.scale(-1,1);
      const d=path('M-14-84C54-103 77-83 80-54C117-86 169-48 158-27C184-34 219-30 227-9C265-6 305-4 337 7C276 6 243 27 194 21C120 12 51 57-14 43Z',deep,ice,1.6);
      clip(d,()=>{
        for(let j=0;j<12;j++)place(-4,42-4.3*j,1,0,()=>{
          rule('M0-4C70 1 105-32 199-23Q257-18 354-42',j%3===0?milk:rock,j%3?.92:1.2);
        });
        for(const [u,v,z] of [[22,-40,46],[115,-27,30],[196,-6,17]]){
          for(let i=0;i<6;i++)place(u,v,(z-2.5*i)/30,-.14,()=>{
            rule('M-63 7C-41 8-38-34-1-32C26-30 40 3 20 14Q5 22 1 7',ice+'d0',1.2);
          });
        }
      });
    });
  }
  storm(-5,158,.67,false);storm(765,153,.78,true);
  // Facets use a different stitch direction on each side of a summit.
  function peak(x,y,w,h,c,shade,top) {
    place(x,y,1,0,()=>{
      const side=(s,fill,thread)=>{
        p.ctx.save(); p.ctx.scale(s,1);
        const face=new Path2D();face.moveTo(0,0);
        const u=[0,.10,.23,.27,.44,.57,.68,.77,1.05];
        const v=[0,.14,.25,.35,.51,.69,.72,.86,1.04];
        for(let i=1;i<u.length;i++)face.lineTo(u[i]*w,(v[i]+r()*.07)*h);
        face.lineTo(w,h*1.4);face.lineTo(-3,h*1.4);face.lineTo(-8,h*.7);face.lineTo(5,h*.44);face.lineTo(-5,h*.36);face.lineTo(6,h*.19);face.closePath();
        path(face,fill,top,1.4);
        clip(face,()=>{
          for(let i=0;i<66;i++){
            let b=-w*.16+i*w/49;
            const start=r()*h*.4;
            const d=new Path2D();d.moveTo(b*.29,start);
            for(let j=1;j<=13;j++)d.lineTo(b*(.29+j*.065)+r()*6-3,start+h*.095*j);
            path(d,null,thread+(i%4?'a9':'ee'),i%4?.78:1.9);
          }
          path('M0 0L'+(w*.37)+' '+(h*.53)+'L'+(w*.16)+' '+(h*.28)+'L'+(w*.19)+' '+(h*.47)+'L'+(w*.06)+' '+(h*.24)+'L0 '+(h*.36)+'Z',top);
          for(let i=0;i<10;i++){
            const xx=r()*w*.75, yy=h*(xx/w+.13+r()*.28);
            const t=new Path2D();t.moveTo(xx,yy);t.lineTo(xx+w*.09,yy+h*.24);t.lineTo(xx-5,yy+8);t.closePath();
            path(t,thread+'bb');
          }
        });
        p.ctx.restore();
      };
      side(-1,shade,rock);side(1,c,top);
    });
  }
  peak(626,163,146,115,rock,deep,ice);
  peak(540,178,117,107,rock,deep,ice);
  peak(374,164,123,109,rock,deep,ice);
  peak(126,146,177,149,rock,deep,ice);
  peak(258,103,201,177,rock,ink,print?ice:milk);
  // Bright pass in the distance.
  if(!print)p.light(466,252,82,star+'cf');
  for(let i=0;i<10;i++)line(392+i*6,226+i*3.7,530-i*5,226+i*3.7,milk+'d0',1);
  const cliff=(f,fill,edge,n,phase)=>{
    const d=below(f);path(d,fill,edge,1.7);
    clip(d,()=>{
      for(let i=1;i<=n;i++)path(trace(x=>f(x+i*phase)+i*3.7+sin(x*.044+i*.14)*1.3),null,edge+(i%4?'88':'de'),i%4?.8:1.3);
    });
  };
  cliff(x=>248-51*Math.abs(x-466)/466+6*sin(x*.032)+3*sin(x*.048),deep,ice,23,1.2);
  // The river is a pale path in the rock. Its banks close behind each new bend.
  const river=path('M467 242C326 263 510 275 403 289C143 317 734 347 168 426H470C751 332 266 313 421 293C533 280 365 261 477 242Z',gradient(245,175,[gold,ice,air,rock]),milk,2);
  clip(river,()=>{
    for(let i=0;i<170;i++){
      const x=165+390*r(),y=242+r()*185;
      line(x,y,x+r()*101,y, i%4?milk:deep,.7+r()*1.6);
    }
    for(let j=1;j<=10;j++){
      const d=new Path2D();d.moveTo(469,242);d.bezierCurveTo(326+j*3,263,510+j*2,275,403+j*2,289);d.bezierCurveTo(143+j*13,317,734+j*2,347,168+31*j,426);
      path(d,null,deep+'bc',1);
    }
  });
  const leftBank=x=>x<256?277+1.5*sin(x*.034):277+(x-256)*.48+3*sin(x*.051);
  cliff(leftBank,ink,rock,52,1.1);
  if(picks.has('village')) {
    const town=seed(373);
    path('M101 293L175 278L252 290L259 303L96 305Z',ink,rock,1.6);
    for(let i=0;i<7;i++){
      const x=180+(i%4)*32-48+(i>3?13:0),y=leftBank(180)+3+(i<4?0:15)+5*cos(i);
      const h=20+town()*19;
      Loom.cypress(p,x-14,y,39+town()*15,seed(i+33),true,D,null);
      place(x,y,1,0,()=>{
        rect(-14,-h,29,h,ice);rect(2,-h,13,h,rock);
        path('M-17 0H17V-'+h+'H-17Z',null,ink,1.7);
        path('M-17 -'+h+'l18-11 17 11Z',fire,ink,1.8);
        rect(-9,-h+4,5,9,ink);rect(4,-h+5,4,7,ink);rect(-2,-10,6,10,ink);
      });
    }
  }
  // Wind-scoured rock to the left, lamp shelf to the right.
  cliff(x=>x<180?302+x*.17+8*sin(x*.027):329+(x-180)*.57+6*sin(x*.04),deep,rock,45,-1.5);
  cliff(x=>x>600?303-(x-600)*.47+9*sin(.033*x):303+(600-x)*.99+8*sin(.04*x),ink,rock,53,.9);
  const ledge=path('M462 368L511 354L685 351L764 333V431H391L456 401L493 393L480 387Z',ink,ice,2);
  clip(ledge,()=>{
    path('M445 370L494 342H771V356L623 368L536 374Z',rock,gold,1.8);
    for(let i=0;i<17;i++){
      place(-2*i,3.8*i,1,0,()=>rule('M423 373L577 383L666 372L797 365',i%3?rock:ice,i%3?.8:1.2));
    }
    rule('M551 381L573 383L548 404L512 420M681 367L665 394L597 402L582 422',ink,4);
  });
  if(!print)p.light(542,293,93,'#ffac4199');
  place(588,321,1.13,0,()=>{
    path('M23-5C75-55 83 5 39 14L28 16L29 9C76-2 56-26 34 0Z',gold,ink,2.7);
    path('M-66-13Q-42-11-21-17Q15-24 40-9Q45 14 14 26H-17Q-31 20-38 10Z',fire,ink,2.6);
    path('M-66-13Q-42-11-21-17Q15-24 40-9Q9 7-66-13Z',gold,ink,1.9);
    path('M-23 24Q-2 27 19 23L23 29Q-2 33-27 29Z',gold,ink,2.4);
    rule('M-47-1Q-6 9 38-2M-34 10Q3 20 34 8',ink,2);
    rule('M-45 1Q-1 11 36 0M-30 13Q0 22 29 12',milk,1.2);
    for(let i=-4;i<=4;i++)p.diamond(i*7,10-i*i*.17,2.4,2.6,gold,ink,.7);
    path('M-25-11Q-3-21 19-11Q-2-5-25-11',ink,milk,1.2);
    line(-59,-16,-50,-11,ink,4);
    path('M-59-14C-81-32-50-50-56-72Q-26-27-59-14Z',gold,fire,2.2);
    path('M-59-14Q-70-26-55-48Q-45-23-59-14Z',milk,star,1);
    for(let j=0;j<9;j++)place(-57,-37,1,PI*j/6+.51,()=>line(19,0,22+j%3*4,0,milk,1.1));
  });
  // Scrub clinging to the cliff edges.
  for(const [x,y,s] of [[30,381,1.1],[79,402,.7],[113,419,.91],[699,349,.73],[742,342,1.03]]){
    place(x,y,s,0,()=>{
      for(let j=0;j<13;j++){
        const a=r()*1.5-2.4,h=26+52*r();
        p.leaf(0,0,a,h,10,j%3?deep:rock,j%3?ice:gold);
      }
    });
  }
}
