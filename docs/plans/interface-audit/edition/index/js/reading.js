// reading — mockup.html main script lines 202-210
function reading(s){
 const r=s.r||db.reading,here=s.key==='read',today=same(db.reading,ref(r.b,r.c)),sample=scene===5&&s.r&&s.key==='read'
 let top=here?`<div class="bar">${letterpress?el('chapterjump','','running','hidden'):''}${el('lighting',icon('sky'+light(),20)+'Thu, 17 December','date','aria-label="Reading light and date" title="Reading light"')}<div class="both">${aa()+settings()}</div></div>`:bar(letterpress?el('chapterjump','Read','running'):'Read',aa())
 const long=label(ref(r.b,r.c)).length>10
 let heading=letterpress?chapterLine(r,long):(long?`<div class="bookline">${names[r.b]}</div>`:'')+`<div class="chapter${long?' long':''}">${el('pick',`<h1>${long?'Chapter '+r.c:label(ref(r.b,r.c))}</h1>`+icon('down',19))}${el('version','WEB'+icon('down',15),'version')}</div>`
 let end=sample?el('sampleSeal',`<span>${logo(22)}Seal today’s reading</span>`,'seal'):today?el('seal',`<span>${db.sealed?icon('check',21):logo(22)}${db.sealed?'Reading sealed':'Seal today’s reading'}</span>`,'seal'+(db.sealed?' done':'')):btn('place','Make this my reading','outline','save')
 if(r.c<chapters(r.b))end+=btn('next','Next chapter','quiet','arrow')
 return top+scroll(heading+(db.art?(letterpress?lightWindow(r):plate(r)):'<div style="height:24px"></div>')+verses(r,s)+credit+`<div style="padding:0 24px">${end}</div>`,'reading')+rail()
}
