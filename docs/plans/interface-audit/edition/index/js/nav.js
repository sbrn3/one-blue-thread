// nav — mockup.html main script lines 189-194
function nav(root){
 if(letterpress)return pressNav(root)
 return `<nav class="nav" aria-label="Primary">${['read','memory','library'].map((k,i)=>el('go:'+k,`<span class="glyph">${icon(k,24)}${i===1&&db.queue.length?`<span class="dot">${db.queue.length}</span>`:''}</span>`+['Read','Memory','Library'][i],'',k===root?'aria-current="page"':'')).join('')}</nav>`
}


