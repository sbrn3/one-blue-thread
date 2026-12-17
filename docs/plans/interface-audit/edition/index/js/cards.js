// cards — mockup.html main script lines 708-718
function cards(s){
 if(s.key==='later')return bar('Saved for later')+scroll(db.later.map((r,i)=>row('learn:'+i,label(r),esc(passage(r).slice(0,100)),'memory')).join('')||note('Select a verse and choose Add to Memory, then Save for later.'))
 if(s.key==='browse'){
 const list=db.cards.filter(c=>!s.tab||(s.tab===1?db.queue.includes(c.id):s.tab===2?c.paused:c.buried))
 return bar('Browse cards',ib('add','plus','Add passage'))+tabs(['All','Due','Paused','Buried'],s.tab||0)+scroll(list.map(c=>letterpress?studySlip(c):row('detail:'+c.id,label(c.r),stateText(c),'memory')).join('')||note('No cards here.'))
 }
 let c=loadCard(s.id)
 if(!c)return bar('Card details')+scroll(note('This card was removed.')+btn('back','Back'))
 return bar('Card details',ib('edit','pen','Edit card'))+scroll(`<div class="detail"><div class="eyebrow">${stateText(c)}</div><h2>${label(c.r)}</h2><p class="quotation">${esc(passage(c.r))}</p>${credit}${small(c.whole?'Recite from reference':'Fill in the gaps')}</div>`+
 row('edit','Edit card','Passage and recall style','pen')+row('openread','Open chapter','','read')+row('pause',c.paused?'Resume card':'Pause card','',c.paused?'play':'pause')+(c.buried?row('unbury','Unbury now','','time'):'')+row('delete','Delete card','','trash','danger'))
}
