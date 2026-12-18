// memory — mockup.html main script lines 249-258
function memory(){
 if(letterpress)return newMemory()
 let n=db.queue.length
 return title('Memory',ib('add','plus','Add passage')+settings())+scroll(`<div class="heroMem">${lace()}${n?`<h2>${n} ${n===1?'card':'cards'} due</h2>`+counts()+btn('review',db.started?'Resume review':'Review now'):pending()}</div>`+
 section('Your passages')+row('browse','Browse cards',`${db.cards.length} ${db.cards.length===1?'card':'cards'}`,'memory')+row('later','Saved for later',`${db.later.length} waiting`,'save')+row('add','Add a passage','Choose a book and verses','plus'))
}


// Geometry is chosen exclusively by a stable Scripture reference.
// Light is a separate set of pigments shared by the canvas and the drawing.
