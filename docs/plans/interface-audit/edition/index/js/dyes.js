// dyes — mockup.html main script lines 281-282
const dyes=['#263982','#97432d','#335948','#704731','#5e344b','#405879','#38555b','#744f2d']
canon.forEach(([b],i)=>{if(!bindings[b])bindings[b]=[dyes[(i*5+3)%dyes.length],motifs[byBook[b]]||'star']})
