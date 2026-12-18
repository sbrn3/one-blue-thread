// setRail — mockup.html main script lines 542-547
function setRail(box){
 const bar=box.nextElementSibling
 if(!bar?.matches('.margin-thread'))return
 let k=box.scrollTop/Math.max(1,box.scrollHeight-box.clientHeight)
 bar.style.setProperty('--read',Math.min(1,Math.max(0,k))*100+'%')
}
