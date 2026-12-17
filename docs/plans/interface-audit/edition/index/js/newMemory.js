// newMemory — mockup.html main script lines 1054-1057
function newMemory(){
 const n=db.queue.length
 return title('Memory',ib('add','plus','Add passage')+settings())+scroll((n?`<div class="memory-leaf"><div class="memory-seal">${weaveCut}</div><p class="lede"><em>${n}</em> ${n===1?'card':'cards'} due</p>${counts()}${el('review',`<span>${db.started?'Resume review':'Review now'}</span>`+flowArrow(),'btn review-go')}</div>`:`<div class="heroMem">${lace()}${pending()}</div>`)+section('Your passages')+row('browse','Browse cards',`${db.cards.length} ${db.cards.length===1?'card':'cards'}`,'memory')+row('later','Saved for later',`${db.later.length} waiting`,'save')+row('add','Add a passage','Choose a book and verses','plus'))
}
