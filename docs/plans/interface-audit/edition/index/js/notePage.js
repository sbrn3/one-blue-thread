// notePage — mockup.html main script lines 702-707
function notePage(s){
 if(s.key==='readnote')return bar('Headnote',ib('editnote','pen','Edit headnote'))+scroll(`<div class="detail"><h2>${label(s.r)}</h2><p class="note">${esc(s.text)}</p><p class="quotation">${esc(passage(s.r))}</p>${credit}</div>`+btn('openread','Open chapter','outline','read')+row('removeNote','Delete headnote','','trash','danger'))
 return bar('Write a headnote')+scroll(`<div class="detail"><h2>${label(s.r)}</h2><p class="quotation" style="max-height:155px;overflow:auto">${esc(passage(s.r))}</p>${credit}</div>`+row('changerange','Change passage','','range')+`<label class="field">Your headnote<textarea data-input="draft" placeholder="What would you like to remember?">${esc(s.text)}</textarea></label>`+small('Sample session only. Reset clears your writing.'))+foot(btn('savenote','Save headnote','','check',s.text?.trim()?'':'disabled'))
}


