// counts — mockup.html main script lines 220-222
function counts(kind){
 return `<div class="counts">${kinds.map(k=>`<span class="${kind===k?'active':''}"><b>${db.queue.filter(id=>loadCard(id).kind===k).length}</b>${k}</span>`).join('')}</div>`
}
