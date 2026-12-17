// rate — mockup.html main script lines 138-147
function rate(i){
 if(!active()||!db.answer||!grades[i])return
 snapshot()
 const c=active(),wait=waits(c)[i]
 c.kind=wait<86400?'Learning':'Review'
 c.due=now()+wait
 c.last=grades[i]
 db.done++;db.queue.shift();db.answer=false
 refresh()
}
