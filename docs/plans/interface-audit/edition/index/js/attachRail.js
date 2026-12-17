// attachRail — mockup.html main script lines 1123-1142
function attachRail(box,node,s,p){
 if(s.key!=='chapter'&&s.key!=='read')return
 if(!s.r&&s.key==='read'&&s.restoreSpot){
 const at=storedPlace(),entry=at&&q(`[data-do="verse:${at.anchor}"]`,box)
 if(entry){
 const start=entry.offsetTop-box.offsetTop
 box.scrollTop=at.lead<1?(q('.verse',box).offsetTop-box.offsetTop)*at.lead:start+at.ratio*entry.offsetHeight
 }
 delete s.restoreSpot
 }
 syncPlace(box,s,node)
 // A render restores scrollTop on all three panels. Only actual movement
 // after restoration can change the shared bookmark.
 let previous=box.scrollTop
 box.addEventListener('scroll',()=>{
 if(previous===box.scrollTop)return
 previous=box.scrollTop
 rememberPlace(box,s,p,node)
 },{passive:true})
}
