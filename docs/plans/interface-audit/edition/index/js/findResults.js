// findResults — mockup.html main script lines 650-679
function findResults(s){
 const k=(s.query||'').trim().toLowerCase()
 if(s.key==='dict'){
 const found=lexicon.map((x,i)=>[i,x.title,x.aliases||[]]).filter(([,t,a])=>[t,...a].some(x=>x.toLowerCase().includes(k))).sort((a,b)=>Number(b[1].toLowerCase().startsWith(k))-Number(a[1].toLowerCase().startsWith(k)))
 return (k?found.slice(0,45).map(([i,t])=>row('article:'+i,esc(t),'','read')).join(''):note('Try “shepherd”, “water” or “Jerusalem”.'))||note('No entries found. Try a shorter term.')
 }
 const m=k.match(/^(.*?)\s+(\d+)(?:[.:](\d+))?$/),bookQuery=m?m[1]:k
 const results=canon.filter(([b,n])=>!k||n.toLowerCase().includes(bookQuery)||b.includes(bookQuery.replace(/\s/g,''))).map(([b,n])=>{
 if(m){
 let c=+m[2],v=+m[3]
 if(!rows(b,c)||v&&!rows(b,c).some(x=>x.v===v))return ''
 return row(`direct:${b}:${c}:${v||''}`,label(ref(b,c,v||null)),v?esc(passage(ref(b,c,v))):'WEB','read')
 }
 return row('book:'+b,n,`${chapters(b)} ${chapters(b)===1?'chapter':'chapters'}`,'read')
 }).join('')
 let found=''
 if(s.key==='search'){
 const matches=db.notes.map((n,i)=>k&&[n.text,label(n.r)].some(x=>x.toLowerCase().includes(k))?row('readnote:'+i,esc(n.text.slice(0,96)),label(n.r),'pen'):'').join('')
 if(matches)found+=section('Headnotes')+matches
 if(k.length>=3&&!m){
 let verses=[]
 for(const [b] of canon){
 for(let c=1;c<=chapters(b)&&verses.length<25;c++)for(const v of rows(b,c))if(v.t.toLowerCase().includes(k)&&verses.length<25)verses.push(row(`direct:${b}:${c}:${v.v}`,label(ref(b,c,v.v)),esc(v.t),'read'))
 if(verses.length>=25)break
 }
 if(verses.length)found+=section('Bible text')+verses.join('')+(verses.length===25?note('Showing the first 25 matches. Narrow your search for more specific results.'):'')
 }
 }
 return (results+found)||note('No matches. Try a book name or a reference like Mark 4:39.')
}
