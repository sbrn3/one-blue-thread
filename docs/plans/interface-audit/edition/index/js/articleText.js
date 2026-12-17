// articleText — mockup.html main script lines 687-694
function articleText(x){
 return `<div class="study">${x.content.map((o,i)=>{
 if(i===0&&typeof o.c?.[0]==='string'&&o.c.length===1&&o.c[0].toLowerCase().trim()===x.title?.toLowerCase())return ''
 const t=o.t==='h'?'h3':'p'
 const content=(o.c||[]).map(c=>typeof c==='string'?esc(c):c.t==='em'?`<em>${esc(c.v)}</em>`:esc(c.v)).join('')
 return content?`<${t}>${o.t==='li'?'• ':''}${content}</${t}>`:''
 }).join('')}</div>`
}
