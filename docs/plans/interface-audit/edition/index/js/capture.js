// capture — mockup.html main script lines 1276-1285
function capture(){
 qa('.panel').forEach(node=>{
 let p=panes[node.dataset.index]
 if(!p)return
 const el=q('.scroller',node)
 if(el)cur(p).scroll=el.scrollTop
 if(p.sheet)p.sheet.scroll=q('.sheet',node)?.scrollTop||0
 })
}
let lastSingle
