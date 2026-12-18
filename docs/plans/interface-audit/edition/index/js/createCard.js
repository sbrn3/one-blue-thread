// createCard — mockup.html main script lines 722-728
function createCard(s){
 const dup=existing(s.r),blocking=dup&&dup.id!==s.id
 return bar(s.id?'Edit card':'Add to Memory')+scroll(`<div class="detail"><h2>${label(s.r)}</h2><p class="quotation">${esc(passage(s.r))}</p>${credit}</div>`+row('changerange','Change passage','','range')+
 (blocking?note('This passage is already in Memory.'):`${section('Recall style')}${tabs(['Fill gaps','Full recall'],+s.whole,'style','cap')}`+
 (s.whole?note('See the reference, then recite the whole passage.'):note('Tap words to hide them during recall.')+`<div class="picks">${tokens(passage(s.r)).map((w,i)=>i%2?el('hole:'+i,esc(w),'',`aria-pressed="${s.holes.includes(w)}"`):esc(w)).join('')}</div>`)))+
 foot(blocking?btn('detail:'+dup.id,'View existing card'):btn('commit',s.id?'Save changes':'Start learning','','',!s.whole&&!s.holes.length?'disabled':'')+(s.id||blocking?'':btn('defer','Save for later','quiet')))
}
