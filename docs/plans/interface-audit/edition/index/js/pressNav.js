// pressNav — mockup.html main script lines 1028-1031
function pressNav(root){
 const k=['read','memory','library']
 return `<nav class="nav edition-nav" aria-label="Primary">${k.map((key,i)=>el('go:'+key,`<span>${['Read','Memory','Library'][i]}</span>`+(i===1&&db.queue.length?`<sup aria-label="${db.queue.length} cards due">${db.queue.length}</sup>`:''),'',key===root?'aria-current="page"':'')).join('')}</nav>`
}
