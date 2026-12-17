// refresh — mockup.html main script lines 128-134
function refresh(){
 const old=db.queue.join()
 db.queue=db.queue.filter(id=>{let c=loadCard(id);return c&&!c.paused&&c.due<=now()})
 for(const c of db.cards)if(!c.paused&&c.due<=now()&&!db.queue.includes(c.id)){c.buried=false;db.queue.push(c.id)}
 if(!active())db.answer=false
 return old!==db.queue.join()
}
