// waiting — mockup.html main script lines 127-127
const waiting=()=>db.cards.filter(c=>!c.paused&&c.due>now()&&c.due-now()<86400&&c.kind==='Learning'&&!c.buried).sort((a,b)=>a.due-b.due)[0]
