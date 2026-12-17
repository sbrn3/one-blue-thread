// pending — mockup.html main script lines 234-239
function pending(){
 const a=waiting()
 const soon=db.cards.filter(c=>!c.paused&&c.due>now()).sort((x,y)=>x.due-y.due)[0]
 if(!db.cards.length)return '<h2>Your first card</h2>'+note('Choose a verse in Read or add a passage here.')+btn('add','Choose a passage','','plus')
 return a?`<h2>Learning break</h2>${note(`The next card returns in <span class="clock">${duration(a.due-now())}</span>.`)}${btn('advance','Skip wait in preview','outline','time')}`:`<h2>Caught up</h2>${note(soon?'Your next review is in '+duration(soon.due-now())+'.':'All your cards are paused.')}`
}
