// Static browser comparison. Controls construct synthetic snapshots in memory.
const Study = (() => {
  const { W,H,Y0,Y1, mkCanvas,makePen,drawWarp,drawBorder,drawGrain,chapterDiamonds } = Loom;
  const { sin, PI } = Math;
  const prints = {
    dawn:['#fcf1e1','#373575','#db5530'],day:['#faf5e8','#1b3884','#e0502a'],
    dusk:['#f3e6d3','#47254e','#c03d22'],night:['#141f3a','#becde6','#f9d391']
  };
  function palette(light) {
    const [ground,ink,accent] = prints[light];
    const night=light==='night', soft=night?'#263c5a':'#e2dece', shade=night?'#1b304b':'#f1e4cb', mid=night?'#8ca2be':'#abb5d0';
    return [ground,shade,ground,accent,ink,mid,soft,mid,shade];
  }
  function landscape(book,light,picks,print=false) {
    const {cv,ctx}=mkCanvas(W,H);
    const draw=book.id==='1peter' ? pasture : mountain;
    draw(makePen(ctx), print?palette(light):book.dyes[light], !print && light==='night', print, picks);
    return cv;
  }
  function toCanvas(canvas,w,h) {
    canvas.width=w*2; canvas.height=h*2;
    const out=canvas.getContext('2d'); out.scale(2,2); out.imageSmoothingQuality='high';
    return out;
  }
  const boundary=(i,n,x)=>Y1-(Y1-Y0)*i/n+sin(PI*i/n)*(5*sin(x*.017)+2.4*sin(x*.029));
  function mask(i,n) {
    const path=new Path2D();
    for(let x=0;x<=W;x+=4)path.lineTo(x,boundary(i+1,n,x));
    for(let x=W;x>=0;x-=4)path.lineTo(x,boundary(i,n,x));
    path.closePath();
    return path;
  }
  function mend(p,book) {
    const [x,y,w,h]=book.gap;
    p.place(x,y,1,0,()=>{
      for(let j=0;j<h;j++) {
        const d=new Path2D(),e=j===0||j===h-1;
        for(let i=0;i<=w;i+=3)d.lineTo(i,Math.sin(i*.024)*4+j+Math.sin(i*1.1)*.46);
        p.path(d,null,e?'#ffc45c':j%2?'#eaddbd':'#feefd0',e?2:1.2);
      }
      for(let i=0;i<w;i+=3) {
        const u=sin(i*.024)*4;
        p.line(i,u,i,u+h,i%2?'#85623877':'#fffee1dc',.9);
      }
    });
  }
  function map(p,book) {
    const {ctx}=p;
    function outline(d,x,y,name,col) {
      ctx.setLineDash([6,4]);p.path(d,null,'#081734',4.5);p.path(d,null,col,2);ctx.setLineDash([]);
      ctx.font='bold 14px Arial';p.rect(x-5,y-13,ctx.measureText(name).width+11,19,'#101a33');
      ctx.fillStyle=col;ctx.fillText(name,x,y+1);
    }
    const sites = book.id==='1peter' ?
      [['Water','M1 214H442L481 257V295L0 299Z',15,237],['Bank','M293 301H444V328H293Z',309,322],['Field','M58 348H218V418H58Z',83,408]] :
      [['Open sky','M36 49H222V151H36Z',68,67],['Ridge','M83 210H258V302H83Z',99,297]];
    for(const [label,d,x,y] of sites)outline(d,x,y,label,'#93ffe8');
    for(const [name,x,y,w,h] of book.areas) {
      const d=new Path2D();d.rect(x,y,w,h);outline(d,x+8,y+18,name,'#ffaf92');
    }
  }
  function cloth(canvas,book,{light='day',count=book.views.length,details=true,gap=false,sites=false}={}) {
    const n=book.views.length,ctx=toCanvas(canvas,W,H),p=makePen(ctx);
    const picks=new Set(details?book.picks.filter(a=>a.from<=count).map(a=>a.key):[]);
    const layers=new Map();
    ctx.drawImage(drawWarp(),0,0,W,H);
    ctx.save();ctx.beginPath();ctx.rect(0,Y0,W,Y1-Y0);ctx.clip();
    for(let i=0;i<count;i++) {
      const mode=light==='mixed'?book.lights[i]:light;
      if(!layers.has(mode))layers.set(mode,landscape(book,mode,picks));
      p.clip(mask(i,n),()=>ctx.drawImage(layers.get(mode),0,0,W,H));
    }
    if(count>0&&count<n){
      const d=p.trace(x=>boundary(count,n,x));
      p.path(d,null,'#132348',4.2);p.path(d,null,'#ffd489',1.85);
    }
    if(gap && count>=2)mend(p,book);
    ctx.restore();ctx.drawImage(drawBorder(),0,0,W,H);chapterDiamonds(p,n,count);
    ctx.globalAlpha=.52;ctx.drawImage(drawGrain(),0,0,W,H);ctx.globalAlpha=1;
    if(sites)map(p,book);
  }
  function engraving(canvas,book,index,light) {
    const [x,y,w]=book.views[index],h=w*292/W;
    const out=toCanvas(canvas,380,146);
    out.drawImage(landscape(book,light,new Set(),true),x*2,y*2,w*2,h*2,0,0,380,146);
  }
  function detail(canvas,book,pick) {
    const src=document.createElement('canvas');cloth(src,book);
    const [x,y]=pick.center,w=pick.span,h=w*156/216;
    const top=Math.min(Y1-h,Math.max(Y0,y-h/2));
    toCanvas(canvas,216,156).drawImage(src,2*x-w,top*2,w*2,h*2,0,0,216,156);
  }
  return {cloth,engraving,detail,prints};
})();
