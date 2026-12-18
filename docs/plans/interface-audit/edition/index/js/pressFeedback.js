// pressFeedback — mockup.html main script lines 1155-1168
function pressFeedback(node,action,oldCount){
 if(!letterpress)return
 if(/^book:/.test(action))node.classList.add('open-volume')
 if(/^rate:/.test(action))node.classList.add('next-verse')
 if(action==='resumePlace'){
 node.classList.add('return-place')
 const v=storedPlace()?.v
 if(v)q(`[data-do="verse:${v}"]`,node)?.classList.add('at-place')
 }
 if(action==='show')node.classList.add('reveal-words')
 if(action==='bookmark'||action==='commit'||action==='savenote')node.classList.add('record-placed')
 if(action.startsWith('go:'))node.classList.add('changed-tab')
 if(oldCount!==db.queue.length)qa('.edition-nav sup').forEach(s=>s.classList.add('due-change'))
}
