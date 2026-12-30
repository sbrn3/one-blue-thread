// 1 Peter. A lakeside pasture, the flock, and the threshold.
function pasture(p, D, night, print, picks) {
  const {sin,cos,PI} = Math, {seed,cypress} = Loom, r=seed(7103), skySeed=seed(1120);
  const [sky, air, haze, sun, ink, pine, grass, clay, honey] = D;
  const milk=print ? haze : '#fff0be', light=print ? haze : '#ffe299';
  const {line,rect,path,dot,place,trace,clip,gradient,leaf} = p;
  const stroke=(d,c,w=1)=>path(d,null,c,w);
  rect(0,41,760,205,gradient(41,169,[sky,air,haze]));
  if (!print) p.light(155,120,140,night?'#a3f7ff43':'#fff0a5bf');
  for(let i=0;i<135;i++){
    const x=r()*720,y=45+r()*150;
    line(x,y,x+6+r()*56,y,haze+'52',.6);
    if (night && i%3===0) p.star(x,y,1+skySeed()*2.4,milk);
  }
  if(night){
    path('M168 80A43 43 0 1 0 194 145A44 44 0 0 1 168 80',milk);
    p.star(187,103,8,milk);
  } else {
    for(let i=0;i<64;i++)place(155,120,1,i*PI/32,()=>line(46,0,i%2?50:58+skySeed()*13,0,print?pine:milk,i%2?.8:1.55));
    dot(155,120,43,null,print?ink:milk,1.5);
    const disc=new Path2D(); disc.arc(155,120,39,0,PI*2);
    path(disc,print?sun:gradient(86,74,[milk,light,sun]));
    clip(disc,()=>{for(let y=115;y<168;y+=3.9)line(110,y,205,y,print?haze:milk,1)});
  }
  // Long bands of fleecy cloud above the shoreline.
  for(const [x,y,k] of [[-10,115,.8],[246,136,1.1],[365,88,.82],[642,72,1.3]]){
    place(x,y,k,0,()=>{
      path('M0 2Q14-3 27-2Q39-13 49-9Q68-27 82-11Q100-12 103-6Q132-5 143 0Z',haze+'b0');
      line(-9,5,108,4,haze,1);line(60,8,159,7,haze,.8);
    });
  }
  for(const [x,y,k] of [[276,90,1.1],[300,81,.71],[313,101,.58],[337,93,.8],[260,108,.45]]){
    place(x,y,k,-.1,()=>path('M-14-4Q-6-7 0-1Q6-9 15-6Q7-5 0 3Q-7-3-14-4',ink));
  }
  function hill(f,fill,edge,rows,dy,weight=1) {
    const d=p.below(f); path(d,fill,edge,1.65);
    clip(d,()=>{for(let j=1;j<=rows;j++) {
      const curve=x=>f(x+j*.62)+dy*j+sin(x*.036+j*.21)*1.7;
      path(trace(curve),null,edge+(j%4?'99':'da'),j%4?weight:weight*1.4);
    }});
  }
  hill(x=>173+12*sin(x*.011)+9*cos(x*.031)+2*sin(.119*x)+3*sin(.081*x),grass,light,14,3.45,.75);
  hill(x=>189+15*sin(.016*x-1.3)+4*sin(.071*x),pine,milk,13,3,.72);
  hill(x=>205+6*sin(.041*x)+4*sin(.07*x),ink,light,8,3,.8);
  rect(0,214,760,135,gradient(214,94,[air,print?haze:pine,ink]));
  line(0,214,676,214,milk,2.3);
  for(let i=0;i<450;i++){
    const y=216+101*r(),x=543*r(),w=4+30*r();
    line(x,y,x+w,y,i%3?light+'9d':ink+'80',.46+r()*.96);
  }
  for(let j=0;j<31;j++){
    const y=215+j*3.3,u=155+r()*38-19,w=9+r()*38;
    line(u-w,y,u+w,y,j%3?milk:sun,1.1+r()*1.8);
  }
  if(picks.has('boat')) flotilla(p,D);
  // A narrow point behind the wall. Keep the left 480 units of water clear.
  path('M400 228Q474 222 521 210L760 166V300L519 291Q494 243 400 228Z',pine,light,1.5);
  for(let i=0;i<3;i++)line(400-i*17,230+i*3,490,230+i*3,light,1);
  for(const [x,y,h] of [[426,228,48],[441,226,77],[453,228,58],[482,222,107],[502,230,157],[686,201,157],[716,196,120],[745,216,148]]){
    cypress(p,x,y,h,r,false,D,print ? {ink,ground:haze} : null);
  }
  function block(x,y,w,h,c) {
    const cut=1+r()*2;
    const d=new Path2D();
    d.moveTo(x+cut,y);d.lineTo(x+w-2,y);d.lineTo(x+w,y+2);d.lineTo(x+w-1,y+h);
    d.lineTo(x+cut,y+h);d.lineTo(x,y+h-3);d.closePath();
    path(d,c,ink,1.2);
    line(x+2,y+1.4,x+w-4,y+1.4,milk,1.25);
    line(x+3,y+3,x+3,y+h-3,light,.9);
    line(x+w-2,y+h-1,x+w-2,y+3,ink+'91',1.7);
    for(let i=0;i<4;i++){
      const u=x+5+r()*(w-12),v=y+4+r()*(h-7);
      line(u,v,u+2+r()*3,v,ink+'79',.8);
    }
  }
  // Broken masonry steps up to the arch. The central voussoir catches the sun.
  for(let j=0;j<7;j++){
    const y=301-j*17;
    for(let x=455+j*10;x<555;x+=32)block(x,y,32,17,[clay,honey,honey,light][Math.floor(4*r())]);
    for(let x=649-j%2*13;x<767;x+=34)block(x,y,34,17,[clay,honey,clay,grass][Math.floor(4*r())]);
  }
  place(598,213,1,0,()=>{
    path('M-73 95V0A73 73 0 0 1 73 0V95Z',ink,ink,3);
    path('M-45 94V0A45 45 0 0 1 45 0V94Z',gradient(-43,125,[sun,haze,milk,honey]),ink,2);
    path('M-46 6Q-40-45 3-45Q41-44 46-3Q30-45-6-33Q-34-26-35 3V95H-46Z',clay,ink,1.3);
    path('M-35 55Q-3 28 46 41V95H-35Z',grass,ink,1);
    path('M-35 48Q-4 40 46 65V95H-35Z',pine,light,1.3);
    path('M-22 95Q25 63 2 52Q42 64 13 95Z',honey,light,1.5);
    cypress(p,22,56,72,r,false,D,print ? {ink,ground:haze} : null);
    cypress(p,34,58,47,r,false,D,print ? {ink,ground:haze} : null);
    for(let i=0;i<13;i++)place(0,0,1,PI*(i-6)/13,()=>{
      const stone=path(i===6?'M-10 -80H10L6-43H-6Z':'M-8.9-72H8.9L5.6-46H-5.6Z',
        i===6?milk:[honey,light,clay,honey][i%4],ink,1.6);
      clip(stone,()=>{for(let y=-69;y<-45;y+=3.1)line(1+r()*3,y,11,y-2,ink+'85',.95)});
      line(-6,-69,-4,-49,milk,1);
    });
    for(let i=0;i<5;i++)for(const x of [-72,45])block(x,i*18+3,27,18,i%2===0?honey:light);
    for(const x of [-76,42]){
      block(x,-3,34,9,honey); block(x,85,34,10,light);
    }
    for(let i=0;i<3;i++)block(-49-6*i,91+i*5.3,98+12*i,6,i%2?honey:light);
  });
  const shore=x=>308+11*sin(x*.011-.7)+5*cos(.018*x);
  hill(shore,grass,milk,16,3.4,.9);
  if (picks.has('stones')) {
    for(const [x,y,w] of [[350,315,16],[367,311,13],[383,313,10],[395,318,15],[415,317,8],[366,321,11]]){
      place(x,y,w/12,0,()=>{
        path('M-12 2Q-10-6-3-7Q9-9 12 2L8 5H-9Z',honey,ink,1.4);
        stroke('M-9-1Q0-9 6-4',milk,1.1);line(-9,3,10,3,ink,.9);
      });
    }
  }
  hill(x=>340+13*sin(x*.013-1)+5*sin(x*.023),pine,light,18,3.55,.85);
  hill(x=>377+11*sin(x*.017+1.9)+5*sin(x*.03),ink,grass,18,3.2,1.05);
  const road=path('M570 299C458 349 625 362 354 424H513C695 358 512 355 613 299Z',honey,ink,2);
  clip(road,()=>{
    for(let i=0;i<36;i++){
      const d=new Path2D();d.moveTo(561+i*2,298);
      d.bezierCurveTo(438+i*3,357,627+i*3,362,329+i*6,425);
      path(d,null,i%4?milk:clay,.7+r()*1.35);
    }
  });
  for(const [x,y,k,grazing] of [[253,368,.73,1],[315,360,.84,0],[359,374,.62,1],[280,388,.95,0],[404,359,.68,0]]){
    place(x,y,k,0,()=>{
      for(const u of [-19,-12,10,17]){line(u,-15,u-2,0,ink,4.3);line(u-1,-11,u-2,-2,light,1.25)}
      path('M-23-20Q-29-29-18-31Q-14-37-6-34Q0-38 7-34Q15-36 17-31Q27-31 24-21Q27-14 19-12Q15-7 7-9Q-3-6-9-10Q-19-7-20-14Q-28-16-23-20Z',milk,ink,2.5);
      stroke('M-19-16Q-16-11-11-15Q-8-11-4-14M-11-26q3-5 7-1M5-20q4-6 8-1',clay,1.3);
      place(20,grazing?-14:-29,.96,grazing?.26:-.25,()=>{
        path('M-3-1Q-4-10 5-9Q15-9 15-3L13 9Q9 16 4 10Z',ink,milk,1.3);
        path('M3-6Q-8-11-11-7L2-1M12-6L22-9Q22-4 14-2',ink,milk,1);
        dot(10,0,1.55,milk);
      });
    });
  }
  // Leaves and flower heads in the selvage.
  function stem(x,y,h,a,bloom) {
    place(x,y,h/70,a,()=>{
      stroke('M0 3Q-7-27 0-69',ink,4);stroke('M0 3Q-7-27 0-69',light,1.9);
      for(let j=0;j<5;j++){
        const s=j%2?1:-1;
        leaf(-3,-6-j*10,s>0?-.78:-2.38,34-j*3,10-j*.85,j%2?grass:honey,ink);
      }
      if(bloom){
        for(let j=0;j<5;j++)place(0,-67,1,2*PI*j/5,()=>dot(6,0,6,bloom,ink,1));
        dot(0,-67,4,ink,milk,1.2);dot(0,-67,1.6,honey);
      }
    });
  }
  for(let i=0;i<26;i++){
    const x=i<10?i*9:592+(i-10)*12;
    stem(x,427,40+85*r(),r()*.9-.5,i%5===0?clay:null);
  }
  for(let i=0;i<50;i++){
    const x=r()*760;if(x>335&&x<518)continue;
    line(x,420,x-7+14*r(),405-19*r(),grass,1.4);
  }
  if(picks.has('flowers'))for(const [x,h,k] of [[94,40,-.18],[119,53,.12],[150,47,-.22],[169,55,.16],[195,42,.3]])stem(x,413,h,k,x%2?milk:honey);
}

function flotilla(p,D) {
  const [,,,sun,ink,,,clay,gold]=D;
  p.place(300,268,.52,0,()=>{
    const paper='#ffdfa1';
    p.path('M-110 -12Q-9 16 108 -15L80 12Q2 33-78 15Z',ink,paper,3);
    p.path('M-89 0Q0 21 91 -1M-81 7Q0 28 85 6',null,gold,2);
    p.line(0,-136,0,2,ink,6);p.line(0,-136,0,-1,paper,2);
    p.path('M-7 -128Q-92 -72 -94 -27Q-46 -6 -7 -21Z','#fff1bd',ink,3);
    p.path('M8 -103Q79 -53 86 -27L8 -20Z',clay,paper,2.6);
    for(let i=0;i<12;i++){
      const t=i/12, d=new Path2D();d.moveTo(-10,-122+t*98);
      d.quadraticCurveTo(-90+74*t,-66+42*t,-85+74*t,-25+4*Math.sin(t*Math.PI));
      p.path(d,null,clay,1.82);p.line(10+i*4.4,-92+i*4.27,10+i*4.88,-23-i*.56,paper,1.15);
    }
    p.path('M2-133l42 8-42 8Z','#d36641',paper,1.35);
    for(let j=0;j<8;j++)p.line(-99+j*6,25+j*4,105-j*8,25+j*4,paper+'a8',1.65);
  });
}
