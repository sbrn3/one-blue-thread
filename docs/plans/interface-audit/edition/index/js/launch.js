// launch — mockup.html main script lines 549-555
function launch(){
 let saved
 try{saved=JSON.parse(sessionStorage.getItem(key))}catch{}
 if(saved?.reduced)document.body.classList.add('reduce')
 const r=saved?.reading&&bindings[saved.reading.b]?saved.reading:current
 stage.innerHTML=`<div class="loading run-book">${coverScreen(r,true)}</div>`
}
