// chapterLine — mockup.html main script lines 1033-1038
function chapterLine(r,long){
 const b=r.b==='psalms'?'Psalm':names[r.b]
 const separate=long||b.length>6||b.length+String(r.c).length>8
 const composed=separate?`<i>Chapter</i> <span>${r.c}</span>`:`<i>${b}</i> <span>${r.c}</span>`
 return (separate?`<div class="bookline">${b}</div>`:'')+`<div class="chapter print-title${separate?' lengthier':b.length>5||r.c>=100?' medium-name':''}">${el('pick',`<h1>${composed}</h1>`+icon('down',18),'',`aria-label="Choose a chapter, ${label(ref(r.b,r.c))}"`)}${el('version','WEB'+icon('down',14),'version')}</div>`
}
