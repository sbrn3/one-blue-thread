// syncPlace — mockup.html main script lines 1079-1109
function syncPlace(box,s,node){
 const r=s.r||db.reading
 const chapter=q('.chapter',box)
 if(!chapter)return
 const line=q('.running',node)
 const y=box.scrollTop
 const verses=q('.verses',box).children
 if(!verses.length)return
 const top=box.offsetTop
 let left=0,right=verses.length-1
 while(left<right){
 const mid=(left+right)>>1,el=verses[mid]
 if(el.offsetTop-top+el.offsetHeight<=y+.5)left=mid+1
 else right=mid
 }
 let v=verses[left],visible=y>chapter.offsetHeight+chapter.offsetTop-top-2
 let curr=Number(v.dataset.do.split(':')[1])
 const fraction=(y+top-v.offsetTop)/Math.max(1,v.offsetHeight)
 const needed=visible&&fraction>.78&&left+1<verses.length?Number(verses[left+1].dataset.do.split(':')[1]):curr
 if(line){
 const display=label(ref(r.b,r.c,needed))
 const date=q('.bar .date',node)
 line.hidden=!!date&&!visible
 if(date)date.hidden=visible
 const text=visible?display:label(ref(r.b,r.c))
 if(line.textContent!==text)line.innerHTML=`<span>${text}</span>`+icon('down',15)
 }
 if(s.key==='read'&&!s.r){
 s.spot={chapter:tag(r),v:visible?needed:0,anchor:curr,ratio:fraction,lead:y/(verses[0].offsetTop-top||1)}
 }
}
