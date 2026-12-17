// study — mockup.html main script lines 695-701
function study(s){
 const {r}=s
 const articles=resources[r.b].filter(o=>o.type==='StudyNote'&&(o.lookupRefs||o.refs||[]).some(x=>x.book===r.b&&x.startChapter<=r.c&&x.endChapter>=r.c&&(x.startChapter<r.c||x.startVerse<=r.z)&&(x.endChapter>r.c||x.endVerse>=r.a)))
 const span=o=>Math.min(...(o.lookupRefs||o.refs||[]).map(x=>(x.endChapter-x.startChapter)*1000+(x.endVerse||200)-(x.startVerse||0)))
 articles.sort((a,b)=>span(a)-span(b))
 return bar('Study notes',ib('dict','search','Look up a word'))+scroll(`<div class="detail"><h2>${label(r)}</h2><p class="quotation">${esc(passage(r))}</p>${credit}</div>`+btn('dict','Look up a word','outline','search')+section('Tyndale study notes')+(articles.map(articleText).join('')||note('No study note covers these verses.'))+source)
}
