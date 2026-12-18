// recallPrint — mockup.html main script lines 1040-1049
function recallPrint(c,ans,long){
 const r=c.r,b=r.b==='psalms'?'Psalm':names[r.b]
 return `<div class="recall print-recall${long?' long':''}">
 <div class="clip-art">${weaveCut}</div>
 <div class="card-body">
 <p class="ref"><i>${b}</i> ${r.c}:${r.a}${r.z>r.a?'–'+r.z:''}</p>
 <blockquote aria-live="polite">${masked(c,ans)}</blockquote>
 <p class="credit">World English Bible</p>
 </div></div>`
}
