// painted — mockup.html main script lines 604-623
function painted(node,p,s){
 const r=s.r||db.reading
 let fingerprint=[s.key,r.b,r.c,light(),db.art].join('.')
 const newView=p.shown!==fingerprint
 const revealed=s.key==='review'&&db.answer&&p.reveal!==active()?.id
 if(newView&&s.key==='open')node.classList.add('run-book')
 if(newView&&p.shown?.startsWith('open.')&&s.key==='read')node.classList.add('opened-book')
 if(s.key==='finish'&&s.animate&&s.proof)node.classList.add('proof')
 if(p.illumination&&p.illumination!==light())node.classList.add('relit')
 p.illumination=light()
 if(newView&&['read','chapter','book','first','welcome'].includes(s.key))node.classList.add('enter-view')
 if(s.animate&&s.key==='finish'){node.classList.add('stitch-now');s.animate=false}
 if(revealed)node.classList.add('revealing')
 p.shown=fingerprint
 p.reveal=s.key==='review'&&db.answer?active()?.id:null
 const box=q('.reading',node)
 if(box){attachRail(box,node,s,p);setRail(box);box.addEventListener('scroll',()=>setRail(box),{passive:true})}
}


