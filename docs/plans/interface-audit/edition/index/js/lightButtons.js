// lightButtons — mockup.html main script lines 569-571
function lightButtons(){
 return `<div class="lights" role="group" aria-label="Reading light">${lightNames.map((n,i)=>el('light:'+i,icon('sky'+i,19)+`<span>${n}</span>`,'',`aria-pressed="${(db.light||0)===i}"`)).join('')}</div>`
}
