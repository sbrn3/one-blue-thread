// press — mockup.html main script lines 1315-1401
function press(p,a){
 capture()
 const oldCount=db.queue.length
 const closing=p.sheet&&(a==='dismiss'||a==='back')
 const keyClose=closing?p.sheet.opener:null
 const oldSheet=p.sheet
 handle(p,a)
 if(p.sheet&&p.sheet!==oldSheet)p.sheet.opener=a
 render()
 const node=q(`[data-index="${panes.indexOf(p)}"]`)
 if(node)pressFeedback(node,a,oldCount)
 if(keyClose){
 let opener=qa(`[data-index="${panes.indexOf(p)}"] [data-do]`).find(b=>b.dataset.do===keyClose)
 if(opener)opener.focus({preventScroll:true})
 }
}
document.addEventListener('click',e=>{
 const b=e.target.closest('[data-do]')
 if(!b)return
 const a=b.dataset.do,node=b.closest('.panel')
 if(a==='compare'){capture();switchPrint();render();return}
 if(node){hot=Number(node.dataset.index);press(panes[hot],a);return}
 capture()
 if(a==='close'){dialog.close();return}
 if(a==='guide'){guide();return}
 if(a==='reset'){resetPrompt();return}
 if(a==='welcome'){dialog.close();selectScene(4)}
 if(a==='confirmReset'){dialog.close();db=fresh();selectScene(0)}
 if(a==='focus'){focusMode=!focusMode;solo=scene===2?1:0;hot=solo}
 if(a==='prev'||a==='nextPane'){solo=(solo+(a==='prev'?2:1))%3;hot=solo}
 if(a.startsWith('scene:'))a==='scene:5'?openStudio():selectScene(+a.split(':')[1])
 if(scene===5)studioAction(a)
 render()
})
document.addEventListener('input',e=>{
 if(e.target.dataset.input==='sample'){
 swatch=Number(e.target.value);panes=studio();render();return
 }
 const node=e.target.closest('.panel')
 if(!node)return
 const i=Number(node.dataset.index),p=panes[i],s=cur(p)
 hot=i
 if(e.target.dataset.input==='firstChapter'){
 capture();s.c=Number(e.target.value);render()
 }else if(e.target.dataset.input==='query'){
 s.query=e.target.value
 q('.results',node).innerHTML=findResults(s)
 q('.scroller',node).scrollTop=0
 }else if(e.target.dataset.input==='draft'){
 s.text=e.target.value
 q('[data-do=savenote]',node).disabled=!s.text.trim()
 }else if(e.target.dataset.toggle){
 capture();db[e.target.dataset.toggle]=e.target.checked;render()
 }
})
document.addEventListener('keydown',e=>{
 if(e.defaultPrevented||dialog.open||e.repeat||e.altKey||e.ctrlKey||e.metaKey)return
 const t=e.target
 if(e.key==='Tab'&&t.closest('.sheet')){
 const h=t.closest('.sheet')
 const list=qa('button:not(:disabled),a[href],input,select,textarea',h)
 if((e.shiftKey&&(t===h||t===list[0]))||(!e.shiftKey&&t===list.at(-1))){
 e.preventDefault();(e.shiftKey?list.at(-1):list[0])?.focus()
 }
 return
 }
 if(t.closest('input,textarea,select,[contenteditable]'))return
 const k=e.key.toLowerCase()
 if((k===' '||k==='enter')&&t.closest('button,a'))return
 let i=single()?solo:Number(t.closest('.panel')?.dataset.index??hot),p=panes[i]
 if(!p)return
 if(k==='escape'){
 if(p.sheet||p.trail.length>1){e.preventDefault();press(p,'back')}
 return
 }
 if(!single()&&!p.sheet&&cur(p).key!=='review'&&t===document.body){
 const j=panes.findIndex(o=>cur(o).key==='review'&&!o.sheet)
 if(j>=0){p=panes[j];i=j}
 }
 if(p.sheet||cur(p).key!=='review')return
 const act=k==='z'?'undo':k===' '||k==='enter'?(db.answer?'rate:2':'show'):/^[1-4]$/.test(k)&&db.answer?'rate:'+(+k-1):''
 if(act){hot=i;e.preventDefault();press(p,act)}
})
window.addEventListener('resize',()=>{
 if(!panes)return
 if(lastSingle!==single()){capture();render()}else controls()
})
