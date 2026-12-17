// library — mockup.html main script lines 624-642
function library(s){
 const t=s.tab||0
 const vols=[...new Set([...(letterpress?[db.reading.b]:[]),...mainBooks,...Object.keys(db.history),db.reading.b])]
 let books=vols.map(b=>{
 let here=b===db.reading.b,n=db.history[b]||0
 const sub=here?(letterpress?placeName():label(db.reading)):`${chapters(b)} ${chapters(b)===1?'chapter':'chapters'}`
 const mark=here?'save':n===chapters(b)?'check':''
 if(here&&letterpress&&!s.list){
 const cover=el('book:'+b,jacket(b),'open-cover',`aria-label="Open ${names[b]} chapters"`)
 const mark=el('resumePlace',`<span class="voltitle">${names[b]}</span><span class="volinfo current">${icon('save',14,true)}<span class="resume-label">${sub}</span></span>`,'resume-book','title="Resume reading"')
 return `<div class="volume reading-volume">${cover}${mark}</div>`
 }
 return s.list?row('book:'+b,names[b],sub,mark||'read'):el('book:'+b,jacket(b)+`<span class="voltitle">${names[b]}</span><span class="volinfo${here?' current':''}">${mark?icon(mark,14,here):''}${sub}</span>`,'volume')
 }).join('')
 const headnotes=db.notes.map((n,i)=>row('readnote:'+i,esc(n.text.slice(0,89))+(n.text.length>89?'…':''),label(n.r),'pen')).join('')
 const saved=db.bookmarks.map((r,i)=>row('saved:'+i,label(r),esc(passage(r).slice(0,85))+(passage(r).length>85?'…':''),'save')).join('')
 const body=t===0?`<div class="${s.list?'':'shelf'}">${books}</div>`+row('pick','All 66 books','World English Bible','read'):t===1?`<div class="noteList">${headnotes||note('Write a headnote from a verse or a sealed reading.')}</div>`:saved||note('Select a verse in Read and tap Save bookmark.')
 return title('Library',ib('search','search','Search library')+(t===0?ib('list',s.list?'grid':'list',s.list?'Show covers':'Show list'):settings()))+tabs(['Books','Headnotes','Saved'],t)+scroll(body)
}
