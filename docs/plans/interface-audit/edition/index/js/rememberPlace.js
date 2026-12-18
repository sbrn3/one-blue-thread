// rememberPlace — mockup.html main script lines 1110-1122
function rememberPlace(box,s,p,node){
 if(!node.isConnected||cur(p)!==s)return
 syncPlace(box,s,node)
 if(!s.spot||s.r||s.key!=='read'||s.spot.chapter!==tag(db.reading))return
 db.place=s.spot
 s.scroll=box.scrollTop
 const caption=placeName()
 qa('.resume-label').forEach(t=>{
 if(t.textContent!==caption)t.textContent=caption
 })
 clearTimeout(saveScroll)
 saveScroll=setTimeout(save,160)
}
