// Detail plates from the original One Blue Thread concept. Drawn locally at twice
// design resolution so the hairlines hold up when a reader opens the hanging.
const tapestryLoom = (() => {
  'use strict';
  const W=760,H=504,Y0=41,Y1=420,PI=Math.PI,TAU=PI*2;
  let c,style={dark:'#0c2641'};
  const {sin,cos,abs,floor,round,min,max,pow,sqrt} = Math;
  const clamp = (x,a=0,b=1) => min(b,max(a,x));
  const mix = (x,y,t) => x+(y-x)*t;
  const ease = t => (1-cos(clamp(t)*PI))/2;
  function seed(n) {
    let i=n>>>0;
    return () => { i=(Math.imul(1664525,i)+1013904223)>>>0; return i/4294967296; };
  }
  const paper='#ffdfa1', shadow='#0b1c44';
  function buffer(draw,scale=2){
    const item=document.createElement('canvas');
    item.width=W*scale;item.height=H*scale;
    const old=c;
    c=item.getContext('2d');
    c.scale(scale,scale); c.lineCap='round'; c.lineJoin='round';
    draw();
    c=old;return item;
  }
  function stamp(img){ c.drawImage(img,0,0,W,H); }
  function alpha(a,fn){c.save();c.globalAlpha*=a;fn();c.restore()}
  function path(d,fill,stroke,width=1) {
    const shape=typeof d==='string'?new Path2D(d):d;
    if(fill){c.fillStyle=fill;c.fill(shape)}
    if(stroke){c.strokeStyle=stroke;c.lineWidth=width;c.stroke(shape)}
    return shape;
  }
  function line(x,y,u,v,col,w=1){c.strokeStyle=col;c.lineWidth=w;c.beginPath();c.moveTo(x,y);c.lineTo(u,v);c.stroke()}
  function rect(x,y,w,h,col){c.fillStyle=col;c.fillRect(x,y,w,h)}
  function dot(x,y,r,fill,stroke,w=1){
    c.beginPath();c.arc(x,y,r,0,TAU);
    if(fill){c.fillStyle=fill;c.fill()}
    if(stroke){c.strokeStyle=stroke;c.lineWidth=w;c.stroke()}
  }
  function diamond(x,y,w,h,col,edge,l=1){
    const p=new Path2D();p.moveTo(x,y-h);p.lineTo(x+w,y);p.lineTo(x,y+h);p.lineTo(x-w,y);p.closePath();
    path(p,col,edge,l)
  }
  function star(x,y,r,col,w=.64){
    const p=new Path2D();
    p.moveTo(x,y-r);p.quadraticCurveTo(x+r*.065,y-r*.09,x+r*w,y);
    p.quadraticCurveTo(x+r*.065,y+r*.09,x,y+r);p.quadraticCurveTo(x-r*.065,y+r*.09,x-r*w,y);
    p.quadraticCurveTo(x-r*.065,y-r*.09,x,y-r);path(p,col);
  }
  function gradient(y,h,colours){
    const g=c.createLinearGradient(0,y,0,y+h);
    colours.forEach((col,i)=>g.addColorStop(i/(colours.length-1),col));return g
  }
  function light(x,y,r,col){
    const glow=c.createRadialGradient(x,y,0,x,y,r);
    glow.addColorStop(0,col);glow.addColorStop(1,col.slice(0,7)+'00');
    rect(x-r,y-r,2*r,2*r,glow)
  }
  function clip(p,fn){c.save();c.clip(p);fn();c.restore()}
  function frame(fn){const p=new Path2D();p.rect(0,Y0,W,Y1-Y0);clip(p,fn)}
  function trace(fn,step=2,start=-2,end=W+2){
    const p=new Path2D();p.moveTo(start,fn(start));
    for(let i=start+step;i<=end;i+=step)p.lineTo(i,fn(i));
    return p
  }
  function below(fn){
    const p=trace(fn);p.lineTo(W+2,Y1+3);p.lineTo(-2,Y1+3);p.closePath();return p
  }
  function tree(x,y,h,r,lit,print){
    const wide=h*(.084+r()*.032),lean=(r()-.5)*h*.064;
    const turn=t=>x+sin(5*t)*wide*.085+lean*(1-t);
    const outer=t=>wide*pow(max(0,sin(t*PI)),.62)*(.48+.78*t);
    const ground=print?.ground??style.dark,edge=print?.ink??paper;
    const ink=lit?ground:edge, bark=lit?edge:ground;
    const p=new Path2D();p.moveTo(turn(0),y-h);
    for(const side of [1,-1]){
      for(let i=0;i<=84;i++){
        const t=side===1?i/84:1-i/84;
        p.lineTo(turn(t)+side*outer(t)*(.86+r()*.26),y-h+t*.93*h);
      }
    }
    p.closePath();
    line(x,y,x,y-h*.51,ground,max(2.2,h*.044));
    line(x,y,x,y-h*.52,edge,max(1.1,h*.018));
    path(p,bark,lit?(print?.bright??'#edc987'):edge,h>60?1.32:.76);
    if(h<35)return;
    clip(p,()=>{
      for(let i=0;i<round(h*.34);i++){
        const t=r()*.85+.08, u=turn(t),v=y-h+.93*t*h,s=i%2?-1:1;
        line(u-.2,v,u+s*outer(t)*1.25,v-h*(.047+r()*.112),ink+(s<0?'52':'a0'),.35+r()*.75);
      }
      for(let i=-3;i<4;i+=2) {
        const q=new Path2D();
        for(let j=0;j<=50;j++){
          const t=j/50;
          q.lineTo(turn(t)+i*outer(t)*.185,y-h+t*h*.96)
        }
        path(q,null,ink+(i<0?'40':'9b'),.56)
      }
    });
    line(turn(.66),y-h*.075,turn(.27),y-h*.63,ink,.85);
  }
  function flower(x,y,k,r){
    c.save();c.translate(x,y);c.scale(k,k);c.rotate((r()-.5)*.56);
    const q='M0 0Q-3 -16 0 -39M-1 -14Q-8 -29 -14 -29M-1 -8Q8 -20 11 -27';
    path(q,null,shadow,3.9);path(q,null,'#ffda89',1.62);
    for(let s of [-1,1]){
      c.save();c.scale(s,1);
      path('M0 -8 Q7 -19 16 -18 Q12 -9 0 -8Z M0 -20Q2 -33 9 -34Q10 -27 0 -20Z',paper,shadow,.9);
      c.restore();
    }
    for(const [a,b,z] of [[-14,-30,3.5],[0,-40,6],[12,-27,3.8]]){
      dot(a,b,z,shadow);
      for(let i=0;i<5;i++)dot(a+cos(i*TAU/5)*z*.78,b+sin(i*TAU/5)*z*.78,z*.54,'#ffedb8',shadow,.42);
      dot(a,b,z*.47,'#fc9450',shadow,.92)
    }
    c.restore()
  }
  function border(){
    const r=seed(194), pitch=W/23;
    // Twisted ends of the warp, bound in little bundles.
    for(let i=0;i<76;i++){
      const x=5+i*10,h=22+10*r(),s=(r()-.5)*6;
      for(let j=0;j<6;j++){
        const z=x+(j-2.5)*1.55, v=456+h+r()*10;
        const p=new Path2D();p.moveTo(z,451);
        p.quadraticCurveTo(x,464,z+s,v);
        path(p,null,'#0b142b',2.5);path(p,null,['#d9b77e','#8e7760','#f6d6a2','#c3a682'][j%4],1.34+r()*.62);
      }
      for(let j=0;j<3;j++)line(x-2.7,459+j*1.25,x+2.8,460+j*1.23,j%2?'#ca9d5d':paper,.9)
    }
    for(let top of [true,false]){
      const y=top?22:439;
      rect(0,y-19,W,38,top?'#10224b':'#172e61');
      for(let s of [-1,1]){
        line(0,y+18*s,W,y+18*s,'#ffda94',1.9);
        line(0,y+15.5*s,W,y+15.5*s,'#f2d08f',.74);
        line(0,y+14*s,W,y+14*s,'#7ea1cb',.93)
      }
      for(let j=0;j<23;j++){
        const x=(j+.5)*pitch;
        if(top){
          diamond(x,y,pitch/2,12.6,null,paper,1.77);
          diamond(x,y,pitch/2-4.4,9,null,'#bd945b',.89);
          if(j%2===1){
            star(x,y,7.2,paper,1);diamond(x,y,2.5,2.42,shadow)
          }else{
            diamond(x,y,5.8,3.4,paper);line(x-2.5,y,x+2.5,y,shadow,1);
          }
          diamond(x+pitch/2,y-9,3,3,paper);diamond(x+pitch/2,y+9,3,3,paper);
        }else{
          diamond(x,y,pitch/2,12,null,'#ddad70',1.5);
          diamond(x,y,12,8,null,'#8995ae',.82);
          for(let s of [-1,1]){
            line(x+1,y+12.5*s,x+pitch/2,y+12.5*s,paper,1);
            line(x-1,y+12.5*s,x-pitch/2,y+12.5*s,paper,1);
            diamond(x+pitch/2,y+s*8,3,3,'#e6bd80')
          }
        }
      }
    }
    for(let i=0;i<380;i++)line(i*2,456,i*2,458,i%3===0?'#ffd990':'#b79161',1.47);
  }
  function grain(){
    const r=seed(566);
    // Two-ply warp. Highlights alternate over and under each crossing.
    for(let i=0;i<330;i++){
      const x=1.15+i*2.31;
      line(x,3,x,456,'#040d2f42',1.18);
      line(x+.77,3,x+.77,456,'#ffe6af30',.63);
      c.setLineDash([1.92,2.7]);c.lineDashOffset=i%2?0:2.31;
      line(x,3,x,456,'#ffecc040',1.14);c.setLineDash([]);
    }
    for(let i=0;i<196;i++){
      const y=3+i*2.31;
      line(0,y,W,y,'#060d2238',.9);
      line(0,y+.83,W,y+.83,'#ffebb523',.88)
    }
    for(let i=0;i<49000;i++){
      let x=r()*W,y=4+450*r();
      rect(x,y,.54+r()*1.4,.54+r(),r()>.48?'#ffedc22d':'#0808192c')
    }
  }
  const skyDyes=[
    ['#145c83','#81c7bb','#ffd18a','#fb8234','#042940','#03657c','#209b9b','#c97721','#fac052'],
    ['#101e4e','#1d4084','#73609c','#f69b6c','#101e48','#244688','#4e7ab1','#bb713e','#eab660'],
    ['#933d50','#ef8d5a','#f9bf65','#ffdf94','#2c2347','#663f70','#9f6682','#ce6236','#fead4d'],
    ['#181441','#483882','#bd4772','#fa8846','#151b44','#433470','#9c4671','#c75635','#ffb33d'],
    ['#050f44','#103286','#514698','#c2577d','#0a1138','#102e78','#3756af','#d74a54','#f3ab57'],
  ];
  const ivory='#fff1bd',gold='#ffcc6a',ink='#102742';
  let D,edge,fabric;
  function place(x,y,k,angle,draw){
    c.save();c.translate(x,y);c.rotate(angle);c.scale(k,k);draw();c.restore()
  }
  function stitches(curve,num,dy,col,weight,offset=0){
    for(let i=1;i<=num;i++)path(trace(x=>curve(x+offset*i)+i*dy+.56*sin(x*.15+i*.8)),null,col,weight+(i%5===0?.47:0))
  }
  function sky(r,night=false,x=195,y=150,radius=57){
    rect(0,Y0,W,Y1-Y0,gradient(Y0,210,D.slice(0,4)));
    for(let i=0;i<1300;i++){
      const a=W*r(),b=Y0+205*r();
      line(a,b,a+r()*63,b+.2,r()>.45?'#fff4c934':'#1a1d3d20',.36+r())
    }
    if(night)for(let i=0;i<166;i++){
      const a=r()*W,b=49+r()*151;
      if(Math.hypot(x-a,y-b)<radius+14)continue;
      if(i%6===0)star(a,b,3+r()*4,ivory);
      else dot(a,b,.5+r(),paper)
    }
    light(x,y,radius*2.54,night?'#7ea5ff4c':'#ffde85c2');
    for(let i=0;i<116;i++){
      const a=i*TAU/116,s=radius+9,t=s+(i%4===0?29:i%2===0?16:7)+r()*5;
      line(x+cos(a)*s,y+sin(a)*s,x+cos(a)*t,y+sin(a)*t,ivory+'d2',i%2?1.12:1.73)
    }
    dot(x,y,radius+5,null,ivory,1.43);
    const p=new Path2D();p.arc(x,y,radius,0,TAU);
    clip(p,()=>{
      const disk=new Path2D(p);
      if(night){disk.moveTo(x+radius*1.4,y-radius*.32);disk.arc(x+radius*.45,y-radius*.32,radius*.9,0,TAU,true)}
      c.fillStyle=gradient(y-radius,2*radius,['#fffac9','#ffe49a','#ffbe59']);
      c.fill(disk,'evenodd');c.save();c.clip(disk,'evenodd');
      for(let i=0;i<radius*2;i+=3.5)line(x-radius,y-radius+i,x+radius,y-radius+i,'#b75b3266',1.27);
      c.restore()
    });
    if(night)star(x+radius*.46,y-radius*.2,10,ivory);
    else for(let i=0;i<4;i++){
      const a=x+99+38*i;
      if(a>W-15)continue;
      place(a,108+21*cos(i*2.4)+r()*16,.75+r()*.48,r()*.4-.22,()=>path('M-15 -5Q-5 -6 0 0Q5 -6 18 -5Q6 -3 0 5Q-6 -2 -15 -5',D[4]))
    }
  }
  // Keep the field contours and the mountains registered across both media.
  function hills(r,base=210,print){
    for(let j=0;j<3;j++){
      const p=r()*6,v=r()*3,fn=x=>base+(j-2)*13+11*sin(x*.017+p)+6*cos(x*.033+v)+2.3*sin(x*.13+p)+.88*sin(x*.32);
      path(below(fn),print?.ground??[D[6],D[5],D[4]][j],print?.ink??paper,1.26);
      if(print)stitches(fn,17,3.23,print.ink+'bc',.95,.79);
      else stitches(fn,17,3.15,ivory+'88',1.04,.79)
    }
  }
  function water(r,y=230,sun=160){
    rect(0,y,W,Y1-y,gradient(y,Y1-y,[D[6],D[5],D[4]]));
    line(0,y,W,y,paper,2);
    for(let i=0;i<1650;i++){
      const x=r()*W,q=r(),b=y+q*(Y1-y);
      const lit=abs(x-sun+11+sin(b*.17)*15)<11+r()*(27+q*54);
      line(x,b,x+r()*(13+q*24),b-.6,lit?ivory+'f2':r()>.4?'#c9f5e979':'#0017377a',.4+r()*1.7)
    }
    for(let j=0;j<6;j++){
      const p=r()*6,fn=x=>y+24+j*34+(4+j*1.44)*sin(.036*x+p)+3*sin(.090*x+j);
      path(below(fn),j%2?D[4]+'a4':D[5]+'9c',j%3?ivory:'#9ce0d7',2);
      stitches(fn,12,3.95,j%2?'#82c9c6d9':'#ffe3abbb',1.52,1.28);
      for(let k=0;k<41;k++){
        const x=r()*W;line(x,fn(x)-2,x+7,fn(x+7)-2,paper,1.2)
      }
    }
  }
  function field(r,y=273,coast=false,m,print){
    const phase=r()*3;
    const surface=j=>x=>y+42*j+14*sin(x*.012+phase-j*1.34)+6*sin(x*.024+phase*.5)+(coast?max(0,357-x)*(.47-j*.08):0);
    for(let j=0;j<5;j++){
      const fn=surface(j);
      if(print){
        path(below(fn),print.ground,print.bright,1.92);
        stitches(fn,15,4.37,j%2?print.ink:print.ink+'cf',j%2?1.2:.84,1.4);
        for(let x=0;x<W;x+=5.62){
          const h=fn(x);line(x,h,x+r()*9,h+5+26*r(),print.ink+'6a',.8);
          if(!j&&r()>.4)line(x,h,x-4*r(),h-12*r(),print.ink,1.14)
        }
        continue
      }
      if(j===2&&m?.days&&(m.phase==='open'||m.treatment!=='flowers')){
        terrace(m,fn,surface(j+1));continue
      }
      const col=[D[7],D[8],D[5],D[7],D[4]][j];
      const tone=j===1||j===3?D[4]:ivory;
      path(below(fn),col,ivory,2.8);
      stitches(fn,20,4.21,tone+'dc',1.51,1.4);
      for(let x=0;x<W;x+=3.9){
        const b=fn(x);line(x,b,x+r()*12,b+6+r()*30,tone+'76',.97);
        if(j===0)line(x,b,x-3+r()*5,b-r()*11,tone,1.25)
      }
    }
  }
  function building(x,y,k,print){
    const wall=print?.ground??'#ebb96a',outline=print?.ink??D[4],edge=print?.ink??paper;
    place(x,y,k,0,()=>{
      path('M-48 0V-40L-27 -55H20L47 -41V0Z',wall,outline,print?1.6:3.1);
      path('M-48 0V-40L-24 -56 -2 -39V0Z',print?.mid??ivory,print?.bright??outline,print?1.6:2.4);
      path('M-55 -38L-26 -60H22L55 -39H-2L-25 -54Z',print?.ground??'#bc5733',outline,print?1.6:2.8);
      const tiles=print?12:10;
      for(let i=0;i<tiles;i++)line(-19+i*45/tiles,-57,3+i*46/tiles,-41,edge,print ? .94 : 1.46);
      for(let i=0;i<8;i++)line(1,-36+i*4.2,45,-36+i*4.2,print?edge+'ae':'#7f421d9e',1.15);
      path('M-34 1V-21a9 9 0 0 1 18 0V1Z',print?.ground??D[4]);
      for(let i of [9,27]){rect(i,-28,10,14,outline);line(i+3,-25,i+3,-17,print?.accent??gold,2.1)}
      path('M-57 0Q-45 -5 0 -2L56 -3 62 4H-59Z',print?.ground??D[4],edge,1.75)
    })
  }
  function cottage(r,print){
    tree(456,268,91,r,false,print);tree(477,269,69,r,true,print);tree(309,276,64,r,false,print);
    building(375,270,1.02,print);
    const fn=x=>268+(x-410)**2*.0012+2.8*sin(x*.06);
    clip(below(fn),()=>{
      path(trace(fn),null,print?.ink??ivory,print?1.5:3);
      stitches(fn,4,3.2,print?.ink??D[4],print ? .82 : 1.41)
    })
  }
  function leaf(x,y,a,length,width,fill,vein){
    place(x,y,1,a,()=>{
      const p=new Path2D();p.moveTo(0,0);p.quadraticCurveTo(length*.36,-width,length,0);
      p.quadraticCurveTo(length*.5,width*.84,0,0);path(p,fill,vein,.75);
      line(1,0,length*.83,0,vein,.72)
    })
  }
  function olive(x,y,k,r,print){
    const ground=print?.ground??D[4],edge=print?.ink??paper,trim=print?.ink??gold;
    const leaves=print?[ground,ground,print.shade,print.soft,print.mid]:[ground,'#245a50','#3c7665','#74956d',edge];
    place(x,y,k,0,()=>{
      const branches=[
        [-3,-3,-1.92,105,23,4],[-15,-71,-2.81,86,12,3],[-13,-56,-.82,94,16,4],[9,-33,-.51,65,11,3]
      ];
      const tips=[];
      function limb(a,b,angle,len,w,n){
        const t=angle+(r()-.5)*.36;
        const dx=cos(t)*len,dy=sin(t)*len,X=a+dx,Y=b+dy;
        const u=a+dx*.44-dy*.23,v=b+dy*.52+dx*.21;
        const p=new Path2D();p.moveTo(a,b);p.quadraticCurveTo(u,v,X,Y);
        path(p,null,edge,w+2.5);path(p,null,ground,w);
        if(w>7){
          for(let i=-1;i<=1;i++){
            const q=new Path2D();q.moveTo(a+i*w*.24,b);q.quadraticCurveTo(u+i*w*.27,v,X+i*w*.13,Y);path(q,null,print?.mid??'#cf9153',1.76)
          }
        }
        if(n<=1)tips.push([X,Y,t]);
        if(!n)return;
        for(let s of [-1,1]){
          let dir=t+s*(.4+r()*.69);
          if(dir< -3.46)dir=-3.2+r()*.54;if(dir>.32)dir=-.13-r()*.63;
          if(X< -80&&Y> -166)dir=max(-2.53,dir);
          limb(X,Y,dir,len*(.57+r()*.22),w*.58,n-1)
        }
      }
      path('M-57 1Q-2 -13 -20 -74Q-17 -98 -33 -118L-2 -107Q-9 -55 16 -30Q13 -11 56 5Q9 -2 -57 1Z',ground,trim,print?1.9:2.8);
      branches.forEach(q=>limb(...q));
      for(const [u,v,a] of tips){
        const count=7+floor(r()*5);
        for(let j=0;j<count;j++){
          const t=a-2.73+j*5.5/count,dx=u+6*cos(t),dy=v+6*sin(t);
          const fill=leaves[floor(r()*5)],length=r(),width=r();
          if(!print)leaf(dx,dy,t,17+length*20,7+width*9,fill,fill===edge?ground:'#f5d896');
          else if(j%4!==2)leaf(dx,dy,t,15+length*17,6+width*7,fill,fill===print.mid?ground:print.bright)
        }
        if(r()>.26){dot(u,v+5,4.8,print?.ground??'#17283b',trim,print?1.2:1.8);dot(u-1.4,v+3.4,1.2,edge)}
      }
      path('M-67 4Q-31 -8 3 -7T68 4Q23 10 -67 4Z',ground,trim,print?1.45:2);
      line(-42,4,46,2,edge,1.64)
    })
  }
  function wheat(x,y,k,tilt,r,print){
    const vein=print?.ink??D[4];
    place(x,y,k,tilt,()=>{
      path('M0 2Q-3 -44 1 -123',null,print?.ground??vein,5);path('M0 2Q-3 -44 1 -123',null,print?.ink??gold,print?1.5:2.5);
      for(let s of [-1,1]){
        leaf(0,-11+s*7,-PI/2+s*.51,59,11,print?.ground??gold,vein);
        for(let j=0;j<6;j++){
          const v=-57-j*9;
          line(14*s,v-15,20*s,v-40,print?.ink??paper,.88);
          leaf(0,v,-PI/2+s*(.64+(.5-r())*.2),23,12,print?.ground??'#ffda7d',vein)
        }
      }
      leaf(0,-109,-PI/2,27,11,print?.ground??ivory,vein)
    })
  }
  function harvest(r){
    const slope=x=>404+16*sin(x*.009-1.6);
    path(below(slope),D[4],paper,2.9);
    stitches(slope,9,4.21,gold,1.63);
    for(let i=0;i<26;i++){
      let x=r()*W,y=slope(x)+5;
      wheat(x,y,.19+r()*.31,(r()-.5)*.6,r)
    }
    for(const [x,k,a] of [[28,.87,-.19],[50,1.1,.19],[95,.74,.5],[158,.52,.19],[725,1.1,.2],[705,.89,-.4],[668,.71,-.51],[615,.63,-.4]])wheat(x,422,k,a,r)
  }
  function vapour(r){
    for(const [x,y,w,k] of [[-12,184,332,1],[134,213,260,.83],[338,159,210,.76],[612,207,211,.71]]){
      const shift=r()*9-5;
      place(x,y+shift,k,0,()=>{
        const haze=new Path2D();
        haze.moveTo(0,5);haze.bezierCurveTo(w*.22,-34,w*.62,34,w,0);
        haze.bezierCurveTo(w*.7,49,w*.4,-9,0,15);
        path(haze,'#d0ecdca6');
        for(let j=0;j<6;j++){
          const p=new Path2D(),u=w-j*j*1.9;
          p.moveTo(j*5,5+j*2.75);p.bezierCurveTo(w*.22,-36+j*2.3,w*.62,38+j*3,u,j*3.8);
          path(p,null,j%2?'#e2faefb9':'#fff3d5f2',j%2?1.63:2.7)
        }
        path('M16 -5Q42 -24 87 -13T154 -6M137 24Q198 36 242 25',null,'#fffadabe',2)
      })
    }
  }
  // A terrace has two edges. The weft runs between the edges of the actual
  // field, including the foreshortening where it passes below the olive tree.
  function terrace(m,upper,lower){
    const {days:n,treatment}=m,flax=treatment==='linen';
    const r=seed(55067+13*n);
    const row=(x,v)=>mix(upper(x),lower(x),v);
    const courses=n>4?.94:n===3?.73:.28;
    const a=.48-courses*.46,b=a+courses;
    const weft=(x,v)=>row(x,v+.009*sin(x*.104+v*5)+.004*sin(x*.53+v));
    const stitch=(v,color,width)=>path(trace(x=>weft(x,v),1),null,color,width);
    const between=(p,q,colour)=>{
      const cloth=trace(x=>weft(x,p),1);
      for(let x=W+1;x>=-2;x--)cloth.lineTo(x,weft(x,q));
      cloth.closePath();path(cloth,colour)
    };
    const dim=m.phase==='open';
    const fieldShade=m.book==='james'?D[5]:D[4];
    const ink=m.book==='james'?D[4]:'#101635';
    const pale=m.book==='james'?'#f6db9f':'#a6b6de';
    // The weaver changes the colour of these rows only. Unworked rows
    // keep their original ground and fibres, above and below the repair.
    between(0,1,fieldShade);
    for(let j=0;j<15;j++){
      const v=(j+.5)/15;
      if(v>a-.012&&v<b+.012)continue;
      stitch(v,pale+'c4',1.38)
    }
    stitch(0,pale,1.55);
    if(dim){
      between(a,b,'#10243d');
      for(let x=0;x<W;x+=4.6){
        const y=weft(x,a),v=weft(x,b);
        const bend=r()*1.8-.9;
        const p=new Path2D();p.moveTo(x,y);p.quadraticCurveTo(x+bend*2,(v+y)/2,x,v);
        path(p,null,'#907359',1.8);path(p,null,'#ffe0a7',.77)
      }
      for(let j=0;j<=n;j++){
        const v=mix(a,b,j/n);
        stitch(v,ink,3.5);stitch(v,pale,j===0||j===n?1.65:.7)
      }
      return
    }
    // Gold is couched at alternating angles. On linen the picks alternate
    // over and under the warp with small changes in thickness and twist.
    const sheen=c.createLinearGradient(0,0,W,0);
    const colors=flax?['#bfae8d','#eee3bd','#ebd7ae','#fff6de','#d0b287','#f4ebd6']:
      ['#b06019','#ffe78e','#d48013','#ffef96','#d6810c','#ffcf3f','#9e5514','#fff4a3'];
    for(let j=0;j<32;j++)sheen.addColorStop(j/31,colors[(j*3+floor(j/5))%colors.length]);
    const warpColor=flax?'#e6dabe':'#cc7b20';
    between(a,b,fieldShade);
    for(let i=0;i<=n;i++)stitch(mix(a,b,i/n),ink+'bd',1);
    for(let j=0;j<n;j++){
      const pitch=(b-a)/n;
      const start=a+pitch*j;
      const spread=n===1?.56:n===3?.58:.63;
      const v0=start+(.5-spread/2)*pitch,v1=start+(.5+spread/2)*pitch,mid=(v0+v1)*.5;
      const dye=flax?'#c1a883':'#91501e';
      between(v0,v1,dye);
      between(mix(v0,v1,.1),mix(v0,v1,.85),sheen);
      for(let x=-6,idx=0;x<W+6;idx++,x+=flax?2.31:1.68){
        const y=weft(x,v0),z=weft(x,v1);
        const height=z-y, twist=(j%2?1:-1);
        if(flax){
          // Slubs run with the local grain, including loose flax near the hem.
          line(x,y,x+.5,z,idx%2===0?'#fbf4dfb3':'#70533362',.64+r()*.5);
          if(idx%2===0){
            const n=3+round(height/6);
            for(let k=0;k<n;k++){
              const v=mix(v0,v1,(k+.42+r()*.17)/n);
              const u=x+(k%2)*2.31;
              line(u,weft(u,v),u+2+r()*2.3,weft(u+3,v),'#ffffefe0',.91)
            }
          }
        }else{
          // Twist two plies together, lighting the crest of each crossing.
          const d=min(5,height*.63)*twist;
          const glint=.48+.52*cos(.085*x+j*1.3);
          line(x,y,x+d,weft(x+d,mid),idx%2?'#80340aae':'#ffed779c',.82);
          line(x+d,weft(x+d,mid),x,z,idx%2?'#fdf3bea8':'#81431990',.86);
          if(idx%3===0)alpha(.34+glint*.66,()=>line(x,y,x+d,weft(x+d,mid),ivory,.95))
        }
      }
      stitch(v0,flax?'#fff7dc':'#fff081',.93);
      stitch(v1,warpColor,.72);
      if(flax){
        for(let q=1;q<(n===1?7:n===3?4:2);q++)stitch(mix(v0,v1,q/(n===1?7:n===3?4:2)),q%2?'#fffdf1b8':'#76614369',.73);
        for(let k=0;k<104;k++){
          const x=r()*W,v=mix(v0,v1,r());
          path(trace(u=>weft(u,v),.8,x,x+3+22*r()),null,r()>.5?'#fffef4c2':'#9b794a70',.3+.77*r())
        }
      }else{
        // Short runs of twisted gold flash between fine silk couching
        // stitches. The binding is intermittent so the slope shows through.
        const spacing=23.1;
        for(let x=-spacing;x<W;x+=spacing){
          const u=x+(j%2)*spacing*.48;
          const gap=2.2+1.7*sin(u*.06+3*j);
          const inlay=t=>weft(t,mid-.13*pitch*sin((t-u)*PI/(spacing-gap)));
          const thread=trace(inlay,.65,u+gap,u+spacing-1.3);
          path(thread,null,'#ba5d12',2.1);
          path(thread,null,'#fff3a1',1.34);
          const top=u+1.1;
          line(top-1.5,weft(top-1.5,v0),top+.6,weft(top+.6,v1),fieldShade,1.26);
          line(top+.1,weft(top,v0),top+2.2,weft(top+2.2,v1),'#fff7bd',.74);
          if(cos(u*.114+j*1.2)>.73){
            const z=u+9;
            line(z-3.4,inlay(z-3.4),z+3.4,inlay(z+3.4),'#fffcd6',1.8);
            dot(z,inlay(z),1.5,'#fff6b0')
          }
        }
      }
    }
    stitch(a,pale,.87);stitch(b,pale,.77)
  }
  // The meadow lives at the foot of the scene. Each day seeds a different
  // plant, with a branching stalk, leaves, seed pods and one fully open bloom.
  function wildMeadow(m){
    const james=m.book==='james',n=m.days;
    const seeds=james?[304,367,488,203,552,444,267]:[190,567,127,644,260,483,316];
    const dark='#0a3737',warm='#ffe4a5',green='#348176';
    function sprout(x,y,k,a,r,lit){
      place(x,y,k,a,()=>{
        const blade=new Path2D('M0 0Q6 -26 45 -39Q36 -34 32 -26L28 -26L28 -21L22 -21L22 -17L18 -17Q12 -7 0 0Z');
        path(blade,lit?'#427c5d':'#124858',dark,2.2);
        path(blade,null,lit?warm:'#bbcc91',1.12);
        clip(blade,()=>{
          for(let j=0;j<18;j++){
            const u=j*2;line(u,-u-7,u+2+r()*2,-u+6,j%2?'#c1d89ca3':'#042c3c97',1.22)
          }
        });
        path('M-1 1Q10 -11 37 -33',null,warm,1.12)
      })
    }
    function stem(a,b,d,e,bend,width,col){
      const s=new Path2D();s.moveTo(a,b);
      s.bezierCurveTo(a+bend,b-(b-e)*.42,d-bend*.25,e+(b-e)*.35,d,e);
      path(s,null,dark,width+2.5);path(s,null,col,width+.7);
      path(s,null,warm,.67)
    }
    function bloom(x,y,k,j,r){
      // Side-facing skirts, oblique daisies and folded cornflower petals.
      const kind=j%3;
      const [outline,base,lit,shadow,tips]=[
        ['#68262b','#c9331e','#ff8650','#8f1825','#ffe098'],
        ['#4f492b','#fff3c6','#fffee0','#cb9150','#fff8cb'],
        ['#101754','#3552ba','#adcafb','#113085','#ccdfff']
      ][kind];
      place(x,y,k,[-.31,.29,-.51,.2,.3,.13,-.12][j],()=>{
        const ring=(count,radius,spread,start)=>{
          for(let i=0;i<count;i++){
            const h=radius*(.81+r()*.29),w=spread*(.7+.52*r());
            const angle=start+TAU*(i+.17*r())/count;
            place(0,0,1,angle,()=>{
              const petal=new Path2D();
              petal.moveTo(-.5,1);
              petal.bezierCurveTo(-w*.5,-h*.28,-w*1.5,-h*.87,-w*.65,-h);
              if(kind===2){
                petal.lineTo(-w*.27,-h*.77);petal.lineTo(.1,-h*1.12);
                petal.lineTo(.23*w,-h*.78);petal.lineTo(w*.76,-h*.97)
              }else{
                petal.bezierCurveTo(-w*.32,-h*1.11,-w*.13,-h*.98,.1,-h*.99);
                petal.bezierCurveTo(.21*w,-h*.95,.5*w,-h*1.19,w*.81,-h*.98)
              }
              petal.bezierCurveTo(w*1.37,-h*.8,w*.62,-h*.33,.4,0);
              const pigment=gradient(-h,h,[lit,base,base,shadow]);
              path(petal,pigment,outline,2.38);
              clip(petal,()=>{
                for(let a=-w;a<w;a+=.87){
                  const v=new Path2D();v.moveTo(0,-2);
                  v.quadraticCurveTo(a*1.15,-h*.48,a*.88,-h*.71-r()*h*.43);
                  path(v,null,r()<.52?lit+'ac':shadow+'87',.4+.38*r())
                }
                for(let a=0;a<8;a++)line(r()*w-w*.5,-1,r()*w*1.5-w*.75,-(h*.21+r()*h*.3),outline,.65)
              });
              path(petal,null,tips,.7)
            })
          }
        };
        c.save();c.scale(1,kind===0?.64:kind===1?.87:.72);
        if(kind===0){ring(5,25,16,.18);ring(4,18,14,.77)}
        else if(kind===1){ring(17,23,4.25,0);ring(14,17,3.65,.2)}
        else{ring(12,24,6,.03);ring(11,15,4.58,.14)}
        dot(0,0,kind===1?8.5:7,kind===1?'#913c14':outline,dark,1.4);
        for(let a=0;a<35;a++){
          const t=a*2.4,d=1+sqrt(a)*1.17;
          const u=d*cos(t),v=d*sin(t);
          line(u*.72,v*.72,u,v,kind===1?'#924326':dark,.88);
          dot(u,v,.38+r()*.87,r()<.36?'#faaa2b':kind===1?'#fff0a6':r()<.53?dark:tips)
        }
        c.restore()
      })
    }
    const slope=u=>james?404+16*sin(u*.009-1.6):424+10*cos(u*.024);
    // Fine grasses hand the colour of the field through to the flower stalks.
    for(let j=0;j<n;j++){
      const r=seed(9813+j*761),x=seeds[j],y=slope(x);
      const tall=[102,76,92,63,77,55,75][j]*(james?1:.81);
      const s=[-.08,.23,-.18,.15,.09,-.28,-.23][j];
      const head=x+tall*s,top=y-tall;
      for(let i=0;i<32;i++){
        const a=x+(r()-.5)*105,b=slope(a)+7;
        const h=(.22+.7*r())*tall*(1-abs(a-x)/95);
        const tip=a+(r()-.49)*40,stemPath=new Path2D();
        stemPath.moveTo(a,b);stemPath.quadraticCurveTo(a-5,b-h*.59,tip,b-h);
        path(stemPath,null,dark,1.7);path(stemPath,null,i%2?paper:'#8db692',.94);
        if(i%3===0){
          for(let z=0;z<5;z++){
            const end=tip+4.5*(r()-.5),base=b-h+z*2.7;
            line(tip,base,end,base-4,warm,.8);dot(end,base-4,.75+r()*.72,warm)
          }
        }
      }
      stem(x,y+7,head,top,-12,2.6,green);
      for(let i=0;i<5;i++){
        const side=i%2?1:-1,t=.12+i*.113;
        const u=mix(x,head,t)-sin(t*PI)*4,v=mix(y,top,t);
        place(u,v,1,0,()=>{
          c.scale(side,1);
          sprout(0,0,.48+.29*r(),r()*.89-.28,r,i%2===0)
        })
      }
      for(let i=0;i<2;i++){
        const sign=i?1:-1,v=y-tall*(.54+.22*r()),u=x+sign*(15+23*r());
        stem(x-4,y-tall*.19,u,v,sign*20,1.1,green);
        place(u,v,.42+.36*r(),sign*(.4+i*.35),()=>{
          path('M0 0Q-11 -6 -3 -16Q5 -19 6 -12Q9 -5 0 0Z',green,warm,1.2);
          path('M0 0Q-3 -7 -3 -14M0 0Q5 -6 3 -15M0 0L0 -16',null,warm,.82);
          for(let h=-2;h<=2;h++)line(h,-13,h*2,-17-r()*3,paper,.82)
        })
      }
      bloom(head,top,[1.14,.95,.91,.75,.87,.72,.77][j]*(james?1:.83),j,r)
    }
  }

  // The almond in bloom, the turn of the seasons and water returning to the sea.
  function almond(x,y,k,angle,print){
    place(x,y,k,angle,()=>{
      for(let i=0;i<5;i++){
        place(0,0,1,TAU*i/5,()=>{
          path('M0 0Q-13 -10 -5 -15Q-1 -18 0 -14Q4 -19 8 -13Q12 -6 0 0',print?(i%2?print.ground:print.shade):(i%2?'#ffc8ab':'#ffedbd'),print?.bright??'#7d344b',1.2);
          path('M0 -1L-2 -10M1 -2L4 -10',null,print?.ink??'#cf6472',1.1)
        })
      }
      dot(0,0,5,print?.ground??'#a93442',print?.accent??gold,1);
      for(let i=0;i<8;i++)dot(3*cos(i*PI/4),3*sin(i*PI/4),1.12,print?.bright??ivory);
      dot(0,0,1.7,print?.accent??gold)
    })
  }
  function bough(r,blossom,print){
    const stem='M-20 430Q22 377 29 321C47 192 56 126 213 92M24 354Q102 336 152 209M84 154Q37 137 14 65M120 267Q189 253 215 187M75 171Q140 148 186 163';
    path(stem,null,print?.ground??D[4],10);path(stem,null,print?.ink??gold,4);path(stem,null,print?.ground??'#7b302a',1.8);
    for(const [x,y,dir,s] of [[34,310,-1,1],[45,248,1,1],[55,199,-1,.85],[96,144,1,.77],[147,111,-1,.71],[180,102,1,.55],[65,336,1,.84],[113,282,-1,.72],[136,245,1,.73],[179,234,1,.67],[54,123,-1,.64],[30,91,1,.72],[142,158,1,.53]]){
      for(let j=-1;j<=1;j++){
        const a=-1.34+dir*.97+j*.56;
        leaf(x,y,a,(44+r()*27)*s,(15+r()*15)*s,print?(j===0?print.soft:print.ground):(j===0?'#178282':'#114d58'),print?.ink??paper)
      }
      if(blossom||x%3===0)almond(x,y,s*(.76+.58*r()),r()*2,print);
      else dot(x,y,6,'#bd3c44',paper,2)
    }
    for(const [x,y] of [[195,96],[219,92],[159,160],[150,211],[217,185],[23,78]]){
      if(blossom)almond(x,y,.55+r()*.38,r(),print);
      else dot(x,y,4.5,'#f16148',gold,1.5)
    }
  }
  function valley(r,night,blossom,m,print){
    const ground=print?.ground??D[4],rim=print?.accent??gold,shine=print?.bright??ivory;
    if(print)engravedSky(r,print,true);
    else sky(r,night,380,130,51);
    // A dial of sun and moon phases, cut into the night sky.
    for(let i=0;i<61;i++){
      const a=PI*(1+i/60),x=380+171*cos(a),y=179+119*sin(a);
      if(i%10===0){
        dot(x,y,9,ground,rim,1.5);
        const disk=new Path2D();disk.arc(x,y,7,0,TAU);
        clip(disk,()=>{
          dot(x,y,7,shine);
          if(i!==30)dot(x+(i<30?-1:1)*(1+11*(1-abs(i-30)/30)),y,7,ground)
        })
      }else if(i%5===0)star(x,y,4.8,rim);
      else dot(x,y,1.34,print?.ink??paper)
    }
    hills(r,205,print);
    const colors=print?null:[D[6],D[7],D[4],D[5],D[4]];
    const surface=j=>x=>195+43*j+39*sin(x*PI/W)+8*sin(x*.021+j*.85)+3*cos(x*.045-2*j);
    for(let j=0;j<5;j++){
      const f=surface(j);
      if(!print&&j===2&&m.days&&(m.phase==='open'||m.treatment!=='flowers')){
        terrace(m,f,surface(j+1));continue
      }
      if(print){
        path(below(f),ground,print.bright,1.7);
        stitches(f,14,4.2,print.ink+(j%2?'e7':'b6'),1.14,1.3)
      }else{
        path(below(f),colors[j],paper,2.4);
        stitches(f,16,3.41,j===1?'#ffe589c9':j%2?'#f5bd89a1':'#a4b9ff99',1.24,2)
      }
      for(let i=0;i<12;i++){
        const x=170+(i%6)*18+(i<6?0:312);
        if(j<2&&i%2===j)tree(x,f(x)+2,26+72*r(),r,j===1,print)
      }
    }
    const river=path('M379 220C474 235 334 237 361 250C385 261 537 249 523 284C512 316 292 289 292 326C290 361 539 334 573 431H303C347 389 186 379 214 323C238 273 493 293 491 277C489 262 342 270 346 252C351 234 452 238 373 221Z',print?.ground??'#167e99',shine,print?2.15:3.8);
    clip(river,()=>{
      if(print){
        for(let i=0;i<940;i++){
          const x=174+415*r(),y=217+210*r();
          line(x,y,x+6+41*r(),y-.35,i%11===0?rim:print.ink+(i%2?'cb':'70'),.53+1.05*r())
        }
        return
      }
      rect(201,211,400,223,gradient(210,217,['#ffd96c','#008994','#173a7a','#0e7b92']));
      for(let i=0;i<1780;i++){
        const x=174+415*r(),y=217+210*r();
        line(x,y,x+7+52*r(),y-.6,i%4===0?'#ffe09c':i%2?'#afe1c8af':'#111e5591',.58+1.53*r())
      }
    });
    if(!print&&m.days&&m.phase==='closed'&&m.treatment==='flowers')wildMeadow(m);
    for(const sign of [1,-1]){
      c.save();if(sign<0){c.translate(W,0);c.scale(-1,1)}
      for(let j=0;j<4;j++)tree(72+j*31,328+11*r(),60+r()*98,r,j%2,print);
      bough(r,blossom,print);c.restore()
    }
    if(print)return;
    for(let i=0;i<36;i++){
      const x=i%2?W-207*r():211*r();
      flower(x,431-27*r(),.34+.55*r(),r)
    }
  }

  // A seal contributes one curved band. The waiting edge follows the hills.
  function boundary(b,count,x){
    const n=b==='james'?5:12;
    const t=count/n;
    const ripple=b==='james'?26*cos((x-385)*.009)+6*sin(x*.023):11*sin(x*.013-.5)+5*cos(x*.029);
    return mix(Y1,Y0,t)+sin(t*PI)*ripple
  }
  function gapFor(m){
    const james=m.book==='james',flowers=m.treatment==='flowers'&&m.sealed>=m.back;
    const x=james?(flowers?373:438):flowers&&m.days===1?182:482;
    const reach=james?402:flowers&&m.days===1?100:305;
    return {x,span:reach/m.days,ridge:()=>james?(flowers?341:371):flowers?362:339}
  }
  function embroidery(m){
    const r=seed(m.n*223);
    for(let j=1;j<=m.n;j++){
      const curve=x=>boundary(m.book,j,x)+5;
      const g=trace(curve);
      path(g,null,'#17214699',3.6);
      c.save();c.setLineDash([5,3]);path(g,null,ivory,2.3);c.restore();
      for(let x=21+r()*36;x<750;x+=54){
        place(x,curve(x),.6+r()*.37,0,()=>{diamond(0,0,11,8,D[4],gold,2);star(0,0,6,paper)})
      }
    }
  }
  const plates=new Map();
  function fabricFor(m,hour){
    const key=[m.book,hour,m.reread,m.verse,m.days,m.phase,m.treatment].join('.');
    if(plates.has(key))return plates.get(key);
    const morning=hour==='dawn',night=hour==='night';
    const james=m.book==='james',r=seed(james?181103:156202);
    D=skyDyes[night?(james?1:4):morning?0:james?2:3];style.dark=D[4];
    const plate=buffer(()=>frame(()=>{
      if(james){
        // Give each session its own seed so additions never move an earlier detail.
        sky(r,night,174,136,53);hills(seed(28),204);water(seed(321),221,174);
        vapour(seed(891));field(seed(410),265,true,m);cottage(seed(37));
        olive(610,349,.974,seed(31));
        if(m.days&&m.phase==='closed'&&m.treatment==='flowers')wildMeadow(m);
        harvest(seed(224));
      }else valley(r,night,m.verse.includes('almond'),m);
      for(const item of m.verse.split(',').filter(Boolean)){
        const [chapter,symbol]=item.split('/');
        landscapeDetail(symbol,m.book,+chapter);accessory(symbol,m.book,+chapter)
      }
      if(m.reread){
        c.save();c.globalCompositeOperation='multiply';alpha(.24,()=>rect(0,Y0,W,Y1-Y0,'#542469'));c.restore();
        embroidery(m)
      }
    }));
    if(plates.size>=8)plates.delete(plates.keys().next().value);
    plates.set(key,plate);
    return plate
  }
  function boat(x,y,k){
    place(x,y,k,0,()=>{
      path('M-110 -12Q-9 16 108 -15L80 12Q2 33-78 15Z',D[4],paper,3);
      path('M-89 0Q0 21 91 -1M-81 7Q0 28 85 6',null,gold,2);
      line(0,-136,0,2,D[4],6);line(0,-136,0,-1,paper,2);
      path('M-7 -128Q-92 -72 -94 -27Q-46 -6 -7 -21Z',ivory,D[4],3);
      path('M8 -103Q79 -53 86 -27L8 -20Z',D[7],paper,2.6);
      for(let i=0;i<12;i++){
        const t=i/12;
        const p=new Path2D();p.moveTo(-10,-122+t*98);p.quadraticCurveTo(-90+74*t,-66+42*t,-85+74*t,-25+4*sin(t*PI));
        path(p,null,D[7],1.82);
        line(10+i*4.4,-92+i*4.27,10+i*4.88,-23-i*.56,paper,1.15)
      }
      path('M2 -133l42 8-42 8Z','#d36641',paper,1.35);
      for(let j=0;j<8;j++)line(-99+j*6,25+j*4,105-j*8,25+j*4,paper+'a8',1.65)
    })
  }
  // Each viewfinder frames the actual stitches at the scale of a detail.
  // The last three numbers are the centre and width in the woven scene.
  function detail(symbol,book,ch){
    const james=book==='james';
    return ({
      waves:james?['Sea waves',126,375,125]:['River ripples',424,301,124],
      flowers:['Meadow flowers',332,393,93],crown:['Laurel crown',616,380,110],
      ring:['Gold ring',196,322,107],boat:['Sailing ship',108,275,164],
      olive:['Olive sprig',578,351,140],mist:['Veil of mist',191,315,156],
      moths:['Embroidered moths',321,128,149],flask:['Oil flask',541,328,133],
      door:['Lit doorway',358,263,125],rain:james?['Rainfall',101,114,156]:['Silver rain',499,127,159],
      wheat:james?['Ears of wheat',ch===2?224:424,355,175]:['Golden field',ch===5?617:144,342,156],
      songbird:james?['Songbird',513,267,148]:['Songbird',604,139,156],
      birds:['Birds in flight',244,142,156],cord:['Threefold cord',389,351,129],
      silver:['Silver cord',380,81,184],almond:['Almond blossom',111,135,140],
      autumn:['Autumn leaves',247,375,124],fire:james?['Forest fire',664,293,133]:['Thorn fire',665,238,116],
      village:james?['Coastal city',245,215,150]:['Hilltop city',435,236,132],
      stars:ch===5?['Starlight',390,319,128]:ch===8?['Stars',280,195,103]:['Stars',483,148,147],
      rays:ch===9?['Golden rays',380,191,160]:['Golden rays',380,116,170],light:['Glints of light',409,276,109],
      gleam:['Sun on water',395,408,49],current:['River current',394,408,51],
      grapes:ch===2?['Grapevine',596,400,75]:['Wine grapes',107,296,144],
      wind:['Windblown leaves',222,347,133],shadow:['Long shadows',295,315,126],
      stones:ch===3?['River stones',438,382,111]:['Carved stone',255,279,113],
      fish:['River fish',346,377,131]
    })[symbol]
  }
  function moth(x,y,k,turn){
    place(x,y,k,turn,()=>{
      for(const side of [-1,1])place(0,0,1,0,()=>{
        c.scale(side,1);
        const lower=path('M1 3Q26 -7 29 14Q22 30 12 25Q2 22 1 3Z','#bd4931',ink,2.2);
        clip(lower,()=>{
          for(let j=0;j<9;j++)line(0,1,8+j*3,28-j,ivory,1.3)
        });
        path('M5 14Q15 30 27 13',null,ink,3.2);
        const wing=path('M2 11Q-2 -16 42 -29Q48 -19 38 7Q28 21 2 11Z',ivory,ink,2.4);
        clip(wing,()=>{
          for(let j=0;j<13;j++)line(1,5,40+j,-28+j*4.2,'#c67927',1.4);
          path('M23 -27Q22 2 36 15',null,ink,6);
          path('M27 -27Q28 5 40 12',null,'#cc562d',3);
          for(let j=0;j<6;j++)dot(34+2*cos(j*.6),-18+j*5,1.5,ink);
          path('M10 -3Q24 -16 21 3Q16 9 10 -3Z','#167577',ink,1.7);
          star(17,0,4.8,ivory)
        });
        path('M0 -6Q3 -20 11 -22',null,ink,1.65);dot(11,-22,1.8,gold,ink,1)
      });
      path('M0 -10Q9 -5 0 21Q-9 -5 0 -10Z',ink,gold,1.2);
      for(let j=0;j<4;j++)line(-2,-3+4*j,2,-3+4*j,ivory,1);
      dot(0,-9,4,ink,paper,.9)
    })
  }
  function songbird(x,y,k){
    place(x,y,k,0,()=>{
      // The toes close over a twig, the long primaries follow the wing.
      path('M-47 31Q-8 18 37 31L80 19',null,ink,6);
      path('M-47 31Q-8 18 37 31L80 19',null,gold,2.1);
      leaf(37,31,.27,29,18,'#187660',paper);leaf(-27,26,3.68,29,15,'#125143',paper);
      for(const u of [-16,-5])path('M'+u+' 9l4 15 -8 4m8 -4 3 4',null,ink,2.1);
      path('M12 -6L60 10 51 12 58 20 5 9Z',ink,paper,1.6);
      line(15,1,50,13,'#63bbc4',2);line(20,-1,54,10,gold,1.4);
      path('M-31 -9Q-35 -32 -14 -31C-4 -30 -5 -19 10 -15L35 6Q-19 40 -31 -9Z','#df612e',ink,2.8);
      path('M-29 -4Q-19 14 13 7L18 13Q-19 33 -29 -4Z',ivory,ink,1.25);
      path('M-31 -13Q-31 -32 -13 -30L-3 -20 -10 -14Q-20 -23 -31 -13Z','#0a4758',gold,1.65);
      path('M-31 -18L-45 -12 -30 -11Z',gold,ink,1.4);dot(-23,-18,3.6,ink,ivory,1.15);dot(-24,-19,1,ivory);
      path('M-11 -9Q0 -23 35 6Q9 19 -11 -9Z','#09647b',ink,2);
      for(let i=0;i<6;i++)path('M-6 '+(-11+i*2)+'q9 '+(-3+i)+' '+(36-i*2)+' 16',null,i%2?gold:'#a8e4cd',1.3);
      for(let j=0;j<5;j++)dot(-11+j*4,-9+j*2,1.35,ivory);
      for(let j=0;j<3;j++)path('M-24 '+(-8+3*j)+'l2 3 2 -3',null,gold,1.4)
    })
  }
  function vessel(){
    place(541,367,1,0,()=>{
      path('M-47 0Q-12 -9 44 0Q29 10 -47 0Z',ink,gold,1.4);
      for(const side of [-1,1])place(0,0,1,0,()=>{
        c.scale(side,1);
        path('M7 -60C36 -77 33 -40 17 -33',null,ink,8);
        path('M7 -60C36 -77 33 -40 17 -33',null,paper,4);
        path('M7 -60C36 -77 33 -40 17 -33',null,'#c4672e',1.5)
      });
      const vase=path('M-10 -69H10L7 -49C38 -33 19 -15 10 -7L16 -2H-16L-10 -7C-19 -15 -38 -33 -7 -49Z','#0c4581',ink,3);
      clip(vase,()=>{
        for(let i=0;i<15;i++)path('M'+(i-7)+' -59 q'+(i-7)*4+' 31 0 58',null,i%2?'#31afaa':'#8ce4df',1);
        for(let i of [-64,-59,-51,-48,-38,-34,-19,-15,-8,-4])path('M-25 '+i+'q25 6 50 0',null,ivory,1.7);
        for(let j=-2;j<=2;j++){diamond(j*10,-24-j*j*.5,5,7,'#b8452d',gold,1.4);star(j*10,-24-j*j*.5,3,ivory)}
      });
      path('M-13 -70H13L11 -65H-11Z',gold,ink,1.8);
      for(let j=0;j<5;j++){
        leaf(22+j*4,-2-j*3,-1.3+j*.38,27-j,12,'#12554a',ivory);
        dot(19+j*5,-3-j*1.6,4.6,ink,gold,1.2)
      }
    })
  }
  function threshold(){
    // The light starts inside the existing arch and falls down the hillside.
    light(349,260,42,'#ffb633c2');
    path('M339 270V249A10 10 0 0 1 359 249V270Z',ivory,ink,2.5);
    path('M340 269V249Q340 242 348 241V263Z','#b54e27',ink,1.4);
    for(let i=0;i<3;i++)line(341+i*2.4,249-i*2,341+i*2.4,266-i,gold,1.2);
    path('M339 268H359Q296 293 378 310Q398 317 412 330L368 331Q283 300 339 268Z','#ed9530',ink,1.8);
    for(let j=0;j<12;j++){
      let t=j/12;
      path('M'+(340+t*18)+' 268Q'+(303-t*6)+' 294 '+(359+24*t)+' 313L'+(368+t*40)+' 330',null,j%3===0?'#aa4b27':ivory,1.3)
    }
    for(let j=0;j<4;j++)line(337-j*3,270+j*2.7,358-j*4,270+j*2.7,ink,1.3);
    for(let x of [384,403])rect(x,243,10,13,ivory)
  }
  function grapevine(x,y,k){
    place(x,y,k,0,()=>{
      path('M-56 -28C-24 -2 -9 -37 23 -27S42 -7 58 -21M-2 -26L-4 0',null,ink,5.4);
      path('M-56 -28C-24 -2 -9 -37 23 -27S42 -7 58 -21M-2 -26L-4 0',null,gold,2.1);
      for(const side of [1,-1]){
        place(side*16,-24,.92,side*.23,()=>{
          c.scale(side,1);
          for(let j=0;j<5;j++)leaf(0,0,.63*j-.76,29+(j===2?8:0),19,'#187363',paper);
          path('M7 -1C14 -25 38 -28 36 -18C34 -9 19 -13 27 -18',null,paper,1.55)
        })
      }
      for(let j=4;j>=0;j--)for(let i=0;i<5-j;i++){
        const u=(i-(4-j)/2)*10-2,v=-10+j*9+cos(i+j)*2;
        dot(u,v,6.85,['#4a2864','#832f56','#282953'][(i+j)%3],gold,1.4);
        dot(u-1.8,v-2,2.2,'#ffc49f');line(u+1,v+4,u+4,v+2,'#db7895',1)
      }
    })
  }
  function silverCord(){
    for(const sign of [-1,1]){
      place(380,0,1,0,()=>{
        c.scale(sign,1);
        const y=x=>54+36*sin(PI*x/207);
        for(let i=0;i<4;i++){
          const curve=trace(x=>y(x)+2.4*sin(x*.56+i*PI/2),.65,0,200);
          path(curve,null,i===0?ink:['#7c9ece','#d3e3f3','#fffbea'][i-1],i===0?9:1.9)
        }
        for(let j=1;j<=7;j++){
          const x=j*24;
          dot(x,y(x),3.7,'#9ebce9',ink,1);dot(x-1,y(x)-1,1.6,ivory)
        }
        for(const u of [0,199]){
          diamond(u,y(u),7,10,'#5576b3','#ecf5ff',2);
          star(u,y(u),6,ivory)
        }
      })
    }
  }
  function riverFish(x,y,k,a){
    place(x,y,k,a,()=>{
      path('M-14 2L-33 -10Q-28 0 -33 11Z','#ea642b',gold,1.5);
      path('M-13 -6Q-11 -14 10 -11L15 -6',null,gold,2);
      path('M-23 1Q0 -21 26 0Q1 21 -23 1Z','#de562b',ivory,2);
      path('M12 -6Q5 0 12 7M-16 5Q-6 9 7 7',null,ink,1.8);
      for(let j=0;j<3;j++)for(let i=0;i<4;i++)path('M'+(-11+5*i+(j%2)*2)+' '+(-5+j*4)+'q-4 2 0 4',null,gold,1.1);
      dot(17,-1.4,2.7,ink,paper,1)
    })
  }
  function waves(x,y){
    place(x,y,1,0,()=>{
      for(let j=0;j<3;j++)place(j*8-8,j*8-12,1-j*.08,0,()=>{
        const crest='M-62 4C-32 4 -28 -22 -15 -8Q-27 -10 -23 -4C-12 8 21 -23 36 -11C26 -10 21 0 53 -5Q36 9 -62 4Z';
        path(crest,j===1?'#11889a':'#153960',ivory,1.6);
        path('M-47 3Q-25 -4 -24 -7M-16 1Q6 0 24 -9Q17 0 33 0',null,'#91ede2',1.45);
        for(let i=0;i<5;i++)dot(-7+i*9,-6-6*sin(i*.66),1.7,ivory)
      })
    })
  }
  function plume(x,y,width){
    for(let j=0;j<3;j++){
      const curve=u=>y+j*8+6*sin(u*.042-j*.42);
      const start=x+j*13,stop=x+width-j*16;
      const p=trace(curve,1,start,stop);
      path(p,null,'#184360aa',5.5);path(p,null,'#faefd3',2.5);
      path(trace(u=>curve(u)-2,1,start+10,stop-10),null,'#d1f4eb',.87);
      for(let i=start+1;i<stop;i+=6)line(i,curve(i),i+2,curve(i)-1,'#629c9d',.84)
    }
  }
  function landscapeDetail(symbol,book,chapter){
    const james=book==='james',r=seed(351+chapter*11);
    const [,x,y]=detail(symbol,book,chapter);
    if(symbol==='moths'){
      moth(x+11,y,.96,.17);moth(x-44,y+20,.44,-.53);moth(x+53,y-31,.36,.35)
    }
    if(symbol==='songbird')songbird(x,y,1);
    if(symbol==='door')threshold();
    if(symbol==='flask')vessel();
    if(symbol==='grapes')grapevine(x,y,chapter===2?.57:1);
    if(symbol==='silver')silverCord();
    if(symbol==='fish'){riverFish(x-23,y-7,.92,.31);riverFish(x+30,y+12,.73,.22)}
    if(symbol==='waves')waves(x,y+6);
    if(symbol==='current')place(x,y,.60,0,()=>waves(0,5));
    if(symbol==='mist')plume(x-100,y-4,196);
    if(symbol==='crown'){
      for(let i=0;i<19;i++){
        const t=i/18,a=PI*(t*1.4-.2),u=x+36*cos(a),v=y+24*sin(a);
        leaf(u,v,a+1.22,17,9,'#e49832',ivory);
        leaf(u,v,a+.35,17,10,'#117568',gold);
        dot(u,v,2.6,ivory,ink,1.2)
      }
      diamond(x,y+25,9,7,'#a53622',gold,1.6);star(x,y+25,5.5,ivory)
    }
    if(symbol==='village'){
      for(let j=0;j<7;j++){
        const u=x+(j%4)*32-48+(j>3?13:0);
        const v=y+(j<4?0:15)+5*cos(j);
        tree(u-14,v,25+18*r(),r,true);
        building(u,v,.30+.13*r())
      }
    }
    if(symbol==='stones'){
      for(let i=0;i<6;i++){
        place(x+[-27,0,30,-14,13,1][i],y+14-12*(i<3?0:i<5?1:2),.81+r()*.25,r()*.2-.1,()=>{
          const p=path('M-18 0Q-18 -10 3 -9Q17 -9 18 4Q8 8 -14 6Z',i%2?'#376886':'#994932',ivory,1.7);
          clip(p,()=>{
            for(let j=-11;j<7;j+=3)path('M-19 '+j+'q11 4 36 0',null,j<0?paper:ink,1.15)
          })
        })
      }
    }
    if(symbol==='wind'){
      for(let j=0;j<11;j++){
        const u=x-70+j*14,v=y+12*sin(u*.05)+9*sin(j*2.5);
        leaf(u,v,1.7*sin(j+1),15+12*r(),12+j%4,'#d15a35',ivory)
      }
    }
    if(symbol==='shadow'){
      for(let j=0;j<3;j++){
        const u=x-59+j*26,v=y+9*cos(j*1.5);
        path('M'+u+' '+v+'q23 0 66 22q-36 -4 -66 -22',ink,gold,1.2);
        tree(u,v,34+j*6,r,true)
      }
    }
    if(symbol==='gleam'||symbol==='light'){
      for(let i=0;i<48;i++){
        const u=x+64*(r()-.5),v=y+27*(r()-.5);
        line(u,v,u+3+r()*18,v, i%2?gold:ivory,1.1+r());
        if(i%7===0)star(u,v,5+6*r(),ivory)
      }
    }
    if(symbol==='rays'){
      for(let j=0;j<37;j++){
        const a=PI*(j/36+.02)+(chapter===9?0:PI);
        const l=76+r()*22;
        line(380+56*cos(a),130+56*sin(a),380+l*cos(a),130+l*sin(a),paper,1.6);
        if(j%4===0)star(380+l*cos(a),130+l*sin(a),6,ivory)
      }
    }
  }
  function accessory(symbol,book,chapter){
    const r=seed(789+chapter*37);
    if(symbol==='autumn'){
      for(let i=0;i<15;i++){
        const x=153+i*31,y=360+24*sin(i*.54);
        leaf(x,y,4*r(),16+17*r(),12+r()*9,i%2?'#d65529':'#ffc146',ivory)
      }
    }
    if(symbol==='boat'){
      boat(108,301,.52);return
    }
    if(symbol==='ring'){
      place(196,325,1,0,()=>{
        dot(0,0,22,null,shadow,10);dot(0,0,22,null,gold,7);
        dot(0,0,20,null,'#b06024',1.8);
        for(let i=0;i<36;i++){
          const a=i*TAU/36;
          line(20*cos(a),20*sin(a),25*cos(a+.047),25*sin(a+.047),ivory,1.43)
        }
        diamond(0,-22,14,10,gold,ink,1.8);diamond(0,-22,9,7,'#10586c',paper,1.1);
        star(0,-22,7,ivory)
      })
    }
    if(symbol==='olive'){
      place(568,361,.98,-.12,()=>{
        path('M-39 35Q22 16 60 -59',null,shadow,6);
        path('M-39 35Q22 16 60 -59',null,paper,2.2);
        for(let j=0;j<5;j++){
          const x=-19+16*j,y=27-j*14;
          leaf(x,y,-1.93,35,20,'#0c5750',ivory);
          leaf(x,y,.18,39,22,'#258273',ivory);
          dot(x+4,y+3,6,shadow,gold,1.4)
        }
      })
    }
    if(symbol==='birds'){
      for(let i=0;i<5;i++)place(196+i*27,141+17*sin(i),.86+r()*.4,r()*.65-.35,()=>{
        path('M-14 -8Q-4 -8 0 0Q3 -8 16 -8Q4 -4 0 5Q-3 -5 -14 -8',ivory,shadow,1.4)
      })
    }
    if(symbol==='cord'){
      for(let j=0;j<3;j++){
        const strand=trace(x=>355+7*sin(x*.073+TAU*j/3),2,287,491);
        path(strand,null,shadow,6);path(strand,null,[ivory,'#f47349',gold][j],3.2)
      }
    }
    if(symbol==='fire'){
      const [,x,y]=detail(symbol,book,chapter);
      const forest=book==='james';
      place(x,y+32,1,0,()=>{
        if(forest)for(const u of [-43,-26,25,44])tree(u,-5,37+42*r(),r,u%2===0);
        for(let i=0;i<6;i++){
          const t=-31+12*i;
          path('M'+t+' 1l12 -14 -2 -8m2 8 6 -6',null,ink,3.7);
          path('M'+t+' 1l12 -14 -2 -8m2 8 6 -6',null,gold,1.2)
        }
        for(let j=-1;j<=1;j++)place(14*j,-5,(j===0?1:.64)*(forest?1:.72),j*.36,()=>{
          path('M0 0Q-33 -2 -15 -35L-11 -21Q-1 -29 -6 -47Q32 -7 0 0Z','#c44922',ink,2.7);
          path('M0 -2Q-21 -6 -3 -31Q1 -18 8 -24Q18 -9 0 -2Z','#ffa841',gold,1.32);
          path('M0 -2Q-10 -6 0 -18Q9 -7 0 -2',ivory)
        });
        for(let j=0;j<11;j++)star(r()*53-27,-29-r()*27,1+r()*3.2,gold);
        if(!forest){
          path('M-22 -63H22Q28 -37 0 -35Q-28 -37 -22 -63Z',ink,gold,2.1);
          path('M-24 -60H24M-21 -52H21M-18 -45H18',null,paper,2);
          for(let j=-2;j<=2;j++)diamond(j*8,-56,4,3,'#d46631',ivory,1)
        }
      })
    }
    if(symbol==='stars'){
      const [,x,y]=detail(symbol,book,chapter);
      for(let i=0;i<22;i++){
        const u=x+(chapter===8?89:129)*(r()-.5),v=y+(chapter===5?22:chapter===8?40:75)*(r()-.5);
        const k=4+8*r();
        if(i%4===0)light(u,v,21,'#ffba5898');
        star(u,v,k,ivory);if(i%3===0)star(u,v,k*.75,gold,1.43)
      }
    }
    if(symbol==='rain'){
      for(let i=0;i<112;i++){
        const x=r()*W,y=47+r()*150;
        if(Math.hypot(x-(book==='james'?174:380),y-136)<62)continue;
        const length=12+17*r(),u=x-length*.39,v=y+length;
        line(x+1.2,y,u+1.2,v,'#16316980',2);
        line(x,y,u,v,'#fffad4df',1.94);
        if(i%5===0)star(u,v,5.4,ivory);
        else if(i%3===0)dot(u,v+4,1.4,ivory)
      }
    }
    if(symbol==='wheat'){
      const [,x]=detail(symbol,book,chapter);
      for(let i=0;i<8;i++)wheat(x-84+24*i,book==='james'?420:377,.62+.26*r(),.51*r()-.23,r)
    }
    if(symbol==='flowers')for(let i=0;i<11;i++)flower(238+i*27,416+6*sin(i),.73+r()*.67,r);
  }
  const warp=()=>buffer(()=>frame(()=>{
    rect(0,Y0,W,Y1-Y0,gradient(Y0,Y1-Y0,['#142443','#253f59','#142448']));
    for(let x=1;x<760;x+=4){
      line(x,Y0,x,Y1,'#080e2266',2.2);line(x+1,Y0,x+1,Y1,x%12===1?'#f2d49b88':'#e3b98251',1.46)
    }
  }));
  let bare;
  const backing=document.createElement('canvas');
  backing.width=W*2;backing.height=H*2;
  function draw(canvas,m,amount=m.sealed,swatch){
    if(!edge){edge=buffer(border);fabric=buffer(grain);bare=warp()}
    c=backing.getContext('2d');c.setTransform(2,0,0,2,0,0);
    c.lineJoin='round';c.lineCap='round';c.clearRect(0,0,W,H);
    // Repair is part of scene generation. Re-weave only the part under
    // the shuttle as it crosses, leaving the rest on bare warp.
    const fraction=m.days?clamp((amount-m.back+1)*1.22):1;
    const plate=fabricFor({...m,phase:fraction===1?'closed':'open'},m.hour);
    const frontier=x=>boundary(m.book,amount,x);
    stamp(bare);
    clip(below(frontier),()=>{
      stamp(plate);
      if(fraction>0&&fraction<1){
        const finish=fabricFor({...m,phase:'closed'},m.hour);
        const shuttle=new Path2D();shuttle.rect(0,0,W*fraction,H);
        clip(shuttle,()=>stamp(finish))
      }
      // A pale thread on return then two progressively deeper dyes.
      for(let j=1;j<=m.n;j++){
        const recovering=j-m.back;
        const faded=m.days&&recovering>=0?max(0,min(.6,.18+.1*m.days)-.22*recovering):0;
        const tint=m.inks[j-1];
        if(!faded&&!tint)continue;
        const band=below(x=>boundary(m.book,j,x));
        band.addPath(below(x=>boundary(m.book,j-1,x)));
        c.save();c.clip(band,'evenodd');
        if(tint)alpha(tint.opacity,()=>rect(0,Y0,W,Y1-Y0,tint.color));
        if(faded)alpha(faded*.65,()=>rect(0,Y0,W,Y1-Y0,'#ffebbc'));
        c.restore()
      }
    });
    if(amount<m.n){
      const boundaryLine=trace(frontier);
      path(boundaryLine,null,shadow,4.5);path(boundaryLine,null,paper,2);
      if(amount%1>0){
        const x=W*(amount%1);
        light(x,frontier(x),40,'#ffc853e3');star(x,frontier(x),13,ivory,1)
      }
    }
    stamp(edge);
    for(let i=0;i<m.n;i++){
      const x=W*(i+.5)/m.n;
      diamond(x,439,17,12,amount>=i+1?'#ce7738':shadow,paper,2);
      diamond(x,439,11,8,shadow,ivory,1.5);
      if(i+1<=amount)star(x,439,6.4,ivory,1)
    }
    alpha(.53,()=>stamp(fabric));
    if(swatch){
      const [,x,y,w]=swatch,h=w*canvas.height/canvas.width;
      const top=clamp(y-h/2,Y0,Y1-h);
      const out=canvas.getContext('2d');
      out.imageSmoothingQuality='high';
      out.drawImage(backing,2*x-w,2*top,2*w,2*h,0,0,canvas.width,canvas.height);
      return
    }
    // Downsample before compositing the device preview to keep close threads
    // from creating interference patterns at fractional phone scales.
    const width=min(2*W,round(canvas.getBoundingClientRect().width*max(window.devicePixelRatio,1.55))||2*W);
    if(canvas.width!==width){canvas.width=width;canvas.height=round(width*H/W)}
    const out=canvas.getContext('2d');
    out.imageSmoothingQuality='high';out.clearRect(0,0,width,canvas.height);
    out.drawImage(backing,0,0,width,canvas.height)
  }
  // Read is a fixed impression of the same landscape. It takes a book,
  // chapter and the edition's paper/ink colours, never a reading history.
  function engravedSky(r,print,moon){
    const {ground,accent,bright,ink}=print;
    const cx=moon?380:174,cy=moon?130:139;
    for(let i=0;i<99;i++){
      const a=i*TAU/99,radius=52+8*r()+(i%3?7:26);
      line(cx+51*cos(a),cy+51*sin(a),cx+radius*cos(a),cy+radius*sin(a),i%3?ink+'95':accent+'ad',i%3 ? .66 : 1)
    }
    const disk=new Path2D();disk.arc(cx,cy,47,0,TAU);
    clip(disk,()=>{
      for(let j=-46;j<=46;j+=3)
        line(cx-48,cy+j,cx+48,cy+j,accent,.77+1.15*(j+46)/92);
      if(moon){
        dot(cx+21,cy-15,42,ground,accent,1.15);
        star(cx+22,cy-10,9,accent)
      }
    });
    path(disk,null,accent,1.37);
    for(let j=0;j<(moon?178:125);j++){
      const x=W*r(),y=(moon?42:71)+r()*(moon?145:102);
      if(Math.hypot(x-cx,y-cy)<78||(!moon&&x>490))continue;
      if(j%13===0)star(x,y,2.4+r()*2.5,bright);
      else dot(x,y,.43+r()*.62,ink+'af')
    }
    if(moon)return;
    for(let j=0;j<4;j++){
      const x=278+29*j,y=113+10*sin(j*2.7);
      place(x,y,.62+.45*r(),.25*r()-.1,()=>path('M-15 -6 Q-5 -6 0 0 Q5 -6 16 -6 Q5 -4 0 3 Q-6 -4 -15 -6',ink))
    }
  }

  function engravedCoast(print){
    const r=seed(181103),coast=seed(321);
    engravedSky(r,print,false);
    hills(seed(28),204,print);
    rect(0,221,W,200,print.ground);
    line(0,221,W,221,print.bright,1.8);
    for(let j=0;j<450;j++){
      const x=coast()*340,y=224+coast()*133;
      const glint=abs(x-174+14*cos(y*.08))<coast()*55;
      line(x,y,x+coast()*18+2,y,glint?print.accent+'be':print.ink+'7f',glint?1.5:.78)
    }
    for(let j=0;j<4;j++){
      const f=x=>246+j*25+(4+j)*sin(.032*x+j)+2.3*sin(.079*x+j);
      path(trace(f),null,print.ink,1.3);stitches(f,4,3.6,print.ink+'cb',1,.98)
    }
    field(seed(410),265,true,null,print);
    cottage(seed(37),print);olive(610,349,.974,seed(31),print);
    for(const [x,k,a] of [[18,.91,-.09],[58,1.08,.18],[101,.68,.42],[143,.57,.14],[738,1.15,.13],[704,.82,-.35],[674,.61,-.5],[620,.51,-.34]]){
      wheat(x,384,k,a,r,print)
    }
  }

  // Chapter windows [left, top, width] in the drawing's coordinate system.
  // The final chapter in each book pulls back to the whole panorama.
  const views={
    james:[
      [0,163,377], [159,133,424], [375,117,385], [32,53,590], [0,78,760]
    ],
    ecclesiastes:[
      [108,43,544], [0,123,386], [164,45,430], [304,154,456],
      [0,69,578], [139,118,500], [406,78,350], [204,62,378],
      [0,144,509], [264,52,496], [139,205,504], [0,45,760]
    ]
  };
  const impressions=new Map();
  function engrave(canvas,book,chapter){
    const css=getComputedStyle(canvas);
    const pigment=key=>css.getPropertyValue('--'+key).trim();
    const ground=pigment('paper'),accent=pigment('horizon'),etch=pigment('etch');
    const key=[book,ground,accent,etch].join('/');
    if(!impressions.has(key)){
      const dark=canvas.closest('.panel').classList.contains('light-4');
      const print=dark
        ? {ground,ink:'#afc3dc',accent,bright:'#dae3ec',mid:'#8ca2be',soft:'#263c5a',shade:'#1b304b'}
        : {ground,ink:etch,accent,bright:etch,mid:'#abb5d0',soft:'#e2dece',shade:'#f1e4cb'};
      const drawing=buffer(()=>{
        rect(0,0,W,H,ground);
        if(book==='james')engravedCoast(print);
        else valley(seed(156202),true,true,null,print)
      });
      if(impressions.size>=4)impressions.delete(impressions.keys().next().value);
      impressions.set(key,drawing)
    }
    const [left,top,span]=views[book][chapter-1];
    const w=min(1520,round(canvas.getBoundingClientRect().width*window.devicePixelRatio));
    if(!w)return;
    canvas.width=w;canvas.height=round(w*292/W);
    const ctx=canvas.getContext('2d');
    ctx.imageSmoothingQuality='high';
    ctx.drawImage(impressions.get(key),left*2,top*2,span*2,span*2*292/W,0,0,w,canvas.height)
  }
  return {draw,engrave,gapFor,detail,dimensions:[W,H]};
})();
