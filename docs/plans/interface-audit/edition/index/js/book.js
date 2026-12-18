// book — mockup.html main script lines 643-649
function book(s){
 const b=s.b,r=db.reading,here=b===r.b
 const action=s.for==='card'?'Choose a chapter to learn':s.for==='read'?'Choose a chapter':'Chapters'
 return bar(names[b])+scroll(`<div class="viewtop">${jacket(b)}<div><h2>${names[b]}</h2>${note(`${chapters(b)} ${chapters(b)===1?'chapter':'chapters'} · WEB`)}</div></div>`+
 (here&&!s.for?btn('chapter:'+r.c,'Continue '+label(r),'','read'):'')+
 section(action)+`<div class="grid">${join(chapters(b),i=>el('chapter:'+(i+1),String(i+1),here&&r.c===i+1?'selected':''))}</div>`+credit)
}
