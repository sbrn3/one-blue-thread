// tell — mockup.html main script lines 812-816
function tell(p,msg,act='',cta=''){
 p.notice={msg,act,cta}
 clearTimeout(p.timeout)
 p.timeout=setTimeout(()=>{p.notice=null;qa('.notice').forEach(n=>{if(panes[n.closest('.panel').dataset.index]===p)n.remove()})},4200)
}
