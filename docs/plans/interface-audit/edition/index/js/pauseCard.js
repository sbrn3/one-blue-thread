// pauseCard — mockup.html main script lines 148-154
function pauseCard(c,bury=false){
 snapshot()
 if(bury){c.buried=true;c.due=now()+86400}
 else c.paused=!c.paused
 if(active()===c)db.answer=false
 refresh()
}
