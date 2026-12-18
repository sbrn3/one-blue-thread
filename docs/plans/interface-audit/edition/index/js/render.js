// render — mockup.html main script lines 1286-1314
function render(){
 const focused=document.activeElement,wasInput=focused.dataset.input,caret=wasInput&&focused.tagName!=='SELECT'?[focused.selectionStart,focused.selectionEnd]:null
 const before=focused.closest('.panel')?.dataset.index
 const button=focused.matches(':focus-visible')&&focused.dataset.do
 save()
 document.body.classList.toggle('reduce',db.reduced)
 controls()
 lastSingle=single()
 stage.innerHTML=panes.map((p,i)=>lastSingle&&i!==solo?'':draw(p,i)).join('')
 qa('.panel').forEach(node=>{
 const i=Number(node.dataset.index),p=panes[i],s=cur(p),box=q('.scroller',node)
 if(box){
 box.scrollTop=s.scroll||0
 const target=s.jump&&q(`[data-do="verse:${s.jump}"],[data-do="select:${s.jump}"]`,box)
 if(target){box.scrollTop=target.offsetTop-55;delete s.jump}
 }
 if(p.sheet){
 const h=q('.sheet',node)
 h.scrollTop=p.sheet.scroll||0
 if(p.animate&&i===hot)h.focus({preventScroll:true})
 p.animate=false
 }
 painted(node,p,s)
 if(i===+before){
 let next=wasInput?q(`[data-input="${wasInput}"]`,node):button&&qa('[data-do]',node).find(x=>x.dataset.do===button&&!x.disabled&&!x.closest('[inert]'))
 if(next){next.focus({preventScroll:true});if(caret)next.setSelectionRange(...caret)}
 }
 })
}
