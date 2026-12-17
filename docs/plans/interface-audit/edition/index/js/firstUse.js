// firstUse — mockup.html main script lines 1439-1445
function firstUse(s){
 if(s.key==='welcome')return scroll(`<div class="front">${frontispiece()}<h1>One Blue<br>Thread</h1><p>Read Scripture at your own pace.<br>Keep verses in memory.</p></div>`,'intro')+`<div class="introfoot">${btn('begin','Choose a book')}${btn('sample','Try Psalm 23','quiet')}</div>`
 const b=s.b,c=s.c||1
 return bar('Your first reading')+scroll(`<div class="firstbook">${jacket(b)}<h2>${names[b]}</h2>${small('World English Bible · Offline')}</div><label class="field">Starting chapter<select data-input="firstChapter">${join(chapters(b),i=>`<option value="${i+1}" ${i+1===c?'selected':''}>${label(ref(b,i+1))}</option>`)}</select></label>`+row('version','Bible translation','World English Bible','read'))+foot(btn('openfirst','Open '+label(ref(b,c))))
}


