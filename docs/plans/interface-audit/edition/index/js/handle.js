// handle — mockup.html main script lines 819-966
function handle(p,action){
 let [a,x,y,z]=action.split(':'),i=Number(x),s=cur(p),t=p.sheet,r=t?.r||s.r||db.reading,c=s.key==='review'?active():loadCard(s.id)
 p.notice=null
 if(a==='resumePlace')resumeReading(p)
 else if(a==='lighting'||a==='skyLight')sheet(p,'light',{r})
 else if(a==='tryart'){
 let base=p.trail.find(o=>o.key==='read'||o.key==='chapter')?.r||db.reading
 let n=samples.findIndex(o=>o.b===base.b&&o.c===base.c)
 if(n!==-1)swatch=n
 openStudio()
 }
 else if(a==='light'){db.light=i}
 else if(a==='enterBook'){back(p)}
 else if(a==='sampleSeal'){push(p,'finish',{r,proof:true,animate:true})}
 else if(a==='go'){
 if(p.trail[0].key===x&&s.key==='chapter')home(p,x)
 else changeTab(p,x)
 }
 else if(a==='back'){
 if(!t&&s.key==='note'&&(s.text||'')!==(s.initial||''))warned(p,'Discard draft?','Your changes will be lost.','discard','Discard draft')
 else back(p)
 }
 else if(a==='dismiss')dismiss(p)
 else if(a==='discard'){dismiss(p);back(p)}
 else if(a==='tab'){s.tab=i;s.scroll=0}
 else if(a==='list'){s.list=!s.list;s.scroll=0}
 else if(['settings','sources','search','dict','browse','later'].includes(a))push(p,a)
 else if(['more','version','appearance'].includes(a))sheet(p,a)
 else if(a==='size')db.type=[.88,1,1.15,1.35][i]
 else if(a==='pick'||a==='chapterjump'||a==='add')push(p,'pick',{for:a==='add'?'card':'read'})
 else if(a==='begin')push(p,'pick',{for:'first'})
 else if(a==='book')s.for==='first'?push(p,'first',{b:x,c:1}):push(p,'book',{b:x,for:s.for})
 else if(a==='sample'||a==='openfirst'){
 db.place=null
 db.reading=a==='sample'?current:ref(s.b,s.c)
 db.sealed=false
 home(p,'read')
 }
 else if(a==='chapter')goChapter(p,s.b,i,0,s.for)
 else if(a==='direct')s.for==='first'?push(p,'first',{b:x,c:+y}):goChapter(p,x,+y,+z,s.for)
 else if(a==='openread')goChapter(p,r.b,r.c,r.a)
 else if(a==='saved'){const b=db.bookmarks[i];goChapter(p,b.b,b.c,b.a)}
 else if(a==='next'){if(s.key==='chapter')back(p);goChapter(p,r.b,r.c+1)}
 else if(a==='place')warned(p,'Read '+label(ref(r.b,r.c))+' today?','Your Read tab will open here. Your headnotes and cards will stay in place.','setplace','Change reading')
 else if(a==='setplace'){
 db.reading=ref(r.b,r.c);db.place=null;db.sealed=false
 for(let q of panes){if(q.trail[0].key==='read')q.trail[0].scroll=0;delete q.tabs.read}
 home(p,'read')
 }
 else if(a==='verse')sheet(p,'verse',{r:ref(r.b,r.c,i)})
 else if(a==='study')push(p,'study',{r})
 else if(a==='article')push(p,'article',{i})
 else if(a==='seal'){
 const animate=!db.sealed
 db.sealed=true;db.history[r.b]=Math.max(db.history[r.b]||0,r.c);push(p,'finish',{r,animate})
 }
 else if(a==='bookmark'){
 let old=bookmarked(r)
 if(old)db.bookmarks=db.bookmarks.filter(b=>!same(b,r))
 else db.bookmarks.unshift(r)
 dismiss(p);tell(p,old?'Bookmark removed':'Saved to Library')
 }
 else if(a==='changerange'||a==='addhere'){
 push(p,'range',{r,open:!!r.a&&r.z===r.a,for:a==='addhere'?'card':t?'verse':s.key,jump:r.a})
 }
 else if(a==='select'){
 s.r=s.open?ref(r.b,r.c,Math.min(i,r.a),Math.max(i,r.a)):ref(r.b,r.c,i)
 s.open=!s.open
 }
 else if(a==='use'){
 back(p)
 if(s.for==='verse')sheet(p,'verse',{r})
 if(s.for==='card')startCard(p,r)
 if(s.for==='create'||s.for==='note'){
 let o=cur(p);o.r=r;o.scroll=0
 if(s.for==='create'){o.holes=holesFor(r);if(!o.holes.length)o.whole=true}
 }
 }
 else if(a==='note')push(p,'note',{r,text:''})
 else if(a==='editnote')push(p,'note',{r,text:s.text,initial:s.text,id:s.id})
 else if(a==='readnote')push(p,'readnote',{...db.notes[i],id:i})
 else if(a==='savenote'){
 if(s.text?.trim()){
 const n={r,text:s.text.trim()};back(p)
 if(s.id!=null){db.notes[s.id]=n;Object.assign(cur(p),n)}
 else db.notes.push(n)
 tell(p,'Headnote saved')
 }
 }
 else if(a==='removeNote')warned(p,'Delete headnote?','This will remove the note from your sample library.','eraseNote','Delete headnote')
 else if(a==='eraseNote'){db.notes.splice(s.id,1);dismiss(p);back(p);tell(p,'Headnote deleted')}
 else if(a==='create')startCard(p,r)
 else if(a==='learn')startCard(p,db.later[i])
 else if(a==='style')s.whole=!!i
 else if(a==='hole'){
 const w=tokens(passage(r))[i]
 s.holes=s.holes.includes(w)?s.holes.filter(x=>x!==w):s.holes.concat(w)
 }
 else if(a==='defer'){
 if(!db.later.some(x=>same(x,r)))db.later.push(r)
 back(p);tell(p,'Saved for later','later','View')
 }
 else if(a==='commit'){
 if(!s.whole&&!s.holes.length)return
 let data={r,holes:s.holes,whole:s.whole}
 db.undo=null
 if(c){
 Object.assign(c,data);if(c===active())db.answer=false
 back(p);tell(p,'Card updated')
 }else if(!existing(r)){
 const nc={...data,id:++db.serial,due:now(),kind:'New'}
 db.cards.push(nc);db.queue.push(nc.id)
 db.later=db.later.filter(q=>!same(q,r))
 back(p)
 while(['pick','book'].includes(cur(p).key)&&cur(p).for==='card')back(p)
 tell(p,'Added to today’s queue','review','Review')
 }
 }
 else if(a==='detail')push(p,'detail',{id:i})
 else if(a==='edit'&&c)startCard(p,c.r,c)
 else if(a==='bury'||a==='pause'){
 if(c){pauseCard(c,a==='bury');dismiss(p);tell(p,a==='bury'?'Buried until tomorrow':c.paused?'Card paused':'Card resumed','undo','Undo')}
 }
 else if(a==='unbury'&&c){snapshot();c.buried=false;c.due=now();refresh()}
 else if(a==='delete')warned(p,'Delete card?','This will remove the card and its sample review history.','erase','Delete card')
 else if(a==='erase'&&c){
 if(c===active())db.answer=false
 db.cards=db.cards.filter(x=>x!==c);db.undo=null;refresh()
 dismiss(p);back(p);tell(p,'Card deleted')
 }
 else if(a==='review'){
 if(p.trail[0].key!=='memory')changeTab(p,'memory')
 if(cur(p).key!=='review')push(p,'review')
 db.started=true
 }
 else if(a==='show'&&active()){db.answer=true;db.started=true;s.scroll=0}
 else if(a==='rate'){rate(i);s.scroll=0}
 else if(a==='undo'&&db.undo){
 Object.assign(db,JSON.parse(db.undo));db.undo=null;refresh()
 s.scroll=0
 }
 else if(a==='advance')advance()
 else if(a==='guide')guide()
 else if(a==='reset')resetPrompt()
}


// A relief print of Psalm 23. Each field of ink is cut with finer lines of the page colour.
