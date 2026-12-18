// coverScreen — mockup.html main script lines 525-528
function coverScreen(r,live=false){
 const title=`<h1>One Blue Thread</h1>`
 return `<div class="binding-cover">${wovenMark(r)}${title}<p ${live?'role="status"':''}>${live?'Opening your reading…':label(r)}</p>${live?'':el('enterBook',`Open reading ${icon('arrow',20)}`,'cover-open')}</div>`
}
